<script lang="ts">
  import { watchLoading } from "./loading.svelte";
  import IndexPanel from "./IndexPanel.svelte";
  import { scan, type Indexed } from "./fulltext";
  type ResultItem = Hit & { passage?: Indexed };
  import { onDestroy, untrack } from "svelte";
  import { Search, BookOpen, ArrowUpRight, Compass } from "lucide-svelte";
  import {
    rank,
    normalize,
    type Entry,
    type Hit,
    type knowledge,
  } from "./knowledge";
  let {
    library,
    index,
    open,
    busy,
    initial,
  }: {
    library: Entry[];
    index: ReturnType<typeof knowledge>;
    open: (id: number, uid?: string, passage?: Indexed) => void;
    busy: boolean;
    initial: string;
  } = $props();
  let q = $state(""),
    facet = $state(untrack(() => initial)),
    mode = $state<"topics" | "search" | "similar">("topics"),
    seed = $state<number | "notes" | null>(
      untrack(() => (index.items.some((t) => t.uid) ? "notes" : null)),
    ),
    results = $state.raw<ResultItem[]>([]),
    status = $state(""),
    error = $state(""),
    running = $state(false),
    limit = $state(16),
    caption = $state("");
  let indexing = $state(false),
    fullOnly = $state(false);
  let controller: AbortController | undefined;
  onDestroy(() => controller?.abort());
  let titles = $derived(new Map(library.map((b) => [b.id, b]))),
    selected = $derived(index.facets.get(facet)),
    topics = $derived(
      [...index.facets]
        .filter(([, f]) => f.kind === "concept")
        .sort((a, b) => b[1].ids.size - a[1].ids.size),
    ),
    items = $derived(
      mode === "topics"
        ? library
            .filter((b) => !selected || selected.ids.has(b.id))
            .map((b) => ({ id: b.id, text: b.summary }) as ResultItem)
        : results,
    );
  function filter(key: string) {
    facet = key;
    mode = "topics";
    error = status = caption = q = "";
    limit = 16;
  }
  async function analyze(recommend: boolean) {
    if (
      running ||
      indexing ||
      !library.length ||
      (!recommend && !q.trim()) ||
      (recommend && seed === null)
    )
      return;
    const run = new AbortController();
    controller = run;
    running = true;
    error = "";
    status = "Preparando el modelo local…";
    facet = "";
    limit = 16;
    mode = recommend ? "similar" : "search";
    results = [];
    const query = q.trim();
    caption = recommend
      ? seed === "notes"
        ? "A partir de tus anotaciones"
        : "Libros afines a «" + titles.get(seed!)!.title + "»"
      : "Resultados para «" + query + "»";
    if (recommend) q = "";
    try {
      const { vectors } = await import("./translate");
      const docs = fullOnly && !recommend ? [] : index.items;
      const texts = docs.map((d) => d.text);
      if (!recommend) texts.push(query);
      const data = await vectors(
        texts,
        run.signal,
        (n, total) =>
          (status = "Analizando " + n + " de " + total + " textos…"),
      );
      const encodedQuery = recommend ? undefined : data.pop();
      results = rank(docs, data, encodedQuery, recommend ? seed! : undefined);
      let warning = "";
      if (encodedQuery) {
        status = "Buscando fragmentos en el NAS…";
        try {
          const report = await scan("search", encodedQuery);
          run.signal.throwIfAborted();
          if (report) {
            const missing = report.rows.filter((r) => !r.ready).length;
            if (missing)
              warning = missing + " libros pendientes de indexar o sin acceso.";
            const hits = report.hits.map((p) => ({
              id: p.id,
              text: p.quote,
              score: p.score,
              passage: p,
            }));
            results = [...results, ...hits]
              .sort((a, b) => b.score - a.score)
              .slice(0, 40);
          } else if (fullOnly)
            warning = "Primero configura el índice de texto completo.";
        } catch (e) {
          run.signal.throwIfAborted();
          warning = "Índice no disponible. " + String(e);
        }
      }
      status =
        warning ||
        (!results.length
          ? "Sin coincidencias suficientes. Prueba con otra idea."
          : "");
    } catch (e) {
      if (run.signal.aborted) {
        filter("");
        status = "Análisis cancelado.";
      } else {
        status = "";
        error = "No se pudo realizar la búsqueda local. " + String(e);
      }
    } finally {
      running = false;
    }
  }
  watchLoading(() => running && "Analizando textos…");
</script>

<section aria-label="Explorar biblioteca">
  <IndexPanel
    {library}
    disabled={running || busy}
    bind:active={indexing}
    updated={() => filter("")}
  />
  <div class="discovery">
    <div class="panel">
      <h2>Buscar por significado</h2>
      <p>Busca en fichas, notas y libros indexados.</p>
      <label>
        <Search size={16} /><input
          disabled={running}
          type="search"
          onkeydown={(e) => {
            if (e.key === "Enter" && !e.isComposing) {
              e.preventDefault();
              void analyze(false);
            }
          }}
          maxlength="300"
          aria-label="Idea para buscar"
          placeholder="Ej. cómo se forman las estrellas"
          bind:value={q}
        />
      </label>
      <button
        class="action"
        onclick={() => analyze(false)}
        disabled={indexing || running || !q.trim() || !library.length}
      >
        Buscar idea <ArrowUpRight size={15} />
      </button>
      <button
        class="scope"
        aria-pressed={fullOnly}
        disabled={running || indexing}
        onclick={() => (fullOnly = !fullOnly)}
      >
        {fullOnly ? "☑" : "☐"} Solo texto completo
      </button>
    </div>
    <div class="panel">
      <h2>Tu próxima lectura</h2>
      <p>Usa tus anotaciones o elige un libro de referencia.</p>
      <select
        aria-label="Libro de referencia"
        disabled={running}
        bind:value={seed}
      >
        <option value={null}>Selecciona un libro</option>
        {#if index.items.some((t) => t.uid)}<option value="notes">
            Mis anotaciones
          </option>{/if}
        {#each library as b}<option value={b.id}>
            {b.title}{b.author ? " · " + b.author : ""}
          </option>{/each}
      </select>
      <button
        class="action"
        disabled={running || indexing || seed === null}
        onclick={() => analyze(true)}
      >
        <Compass size={15} /> Recomendar libros
      </button>
    </div>
  </div>
  <div class="feedback" role="status">
    {status || error}{#if running}<button onclick={() => controller?.abort()}>
        Cancelar
      </button>{/if}
  </div>
  <div class="heading">
    <h2>{caption || selected?.label || "Temas de tu biblioteca"}</h2>
    {#if !running && (mode !== "topics" || selected)}<button
        onclick={() => filter("")}
      >
        Ver todos los temas
      </button>{/if}
  </div>
  {#if !running && mode === "topics"}
    <div class="chips">
      {#each topics.slice(0, 10) as [k, f]}<button
          aria-pressed={k === facet}
          onclick={() => filter(k === facet ? "" : k)}
        >
          {f.label} · {f.ids.size}
        </button>{/each}
      {#if topics.length > 10}<select
          aria-label="Más conceptos"
          value={facet}
          onchange={(e) => filter(e.currentTarget.value)}
        >
          <option value="">Más conceptos</option>{#each topics as [k, f]}<option
              value={k}
            >
              {f.label} ({f.ids.size})
            </option>{/each}
        </select>{/if}
    </div>
  {:else if !running && results.length}<p>
      Orden por afinidad semántica. La puntuación indica cercanía entre textos.
    </p>{/if}
  <div class="matches">
    {#each items.slice(0, limit) as item}
      <article data-book={item.id}>
        <div class="meta">
          <small>
            {mode === "topics"
              ? titles.get(item.id)?.category || "Biblioteca"
              : item.passage
                ? (titles.get(item.id)?.kind === "pdf"
                    ? "Página "
                    : "Capítulo ") +
                  (item.passage.pos + 1) +
                  (item.passage.ocr ? " · OCR" : "")
                : item.uid
                  ? "Anotación"
                  : "Ficha"}
          </small>
          {#if mode !== "topics"}<strong>
              {Math.round(item.score * 100)} % de afinidad
            </strong>{/if}
        </div>
        <h3>{titles.get(item.id)?.title}</h3>
        {#if titles.get(item.id)?.author}<small>
            {titles.get(item.id)?.author}
          </small>{/if}
        {#if item.text}<p>
            {item.text.slice(0, 320)}{item.text.length > 320 ? "…" : ""}
          </p>{/if}
        <div class="chips">
          {#each index.topics.get(item.id) ?? [] as t}
            <button onclick={() => filter("concept:" + normalize(t))}>
              {t}
            </button>
          {/each}
        </div>
        <footer>
          <button
            disabled={busy || indexing}
            onclick={() => open(item.id, item.uid, item.passage)}
          >
            <BookOpen size={15} />{item.uid || item.passage
              ? "Abrir pasaje"
              : "Abrir libro"}
          </button>
          <button
            onclick={() => {
              if (indexing) return;
              seed = item.id;
              void analyze(true);
              document.querySelector(".discovery")?.scrollIntoView();
            }}
          >
            Similares →
          </button>
        </footer>
      </article>
    {:else}{#if !library.length}<p>
          Importa libros para explorar sus temas.
        </p>{/if}{/each}
  </div>
  {#if items.length > limit}<button onclick={() => (limit += 16)}>
      Mostrar más
    </button>{/if}
</section>

<style>
  section {
    margin: 18px 0;
    --line92: color-mix(in srgb, var(--ink) 14%, transparent);
  }
  .discovery,
  .matches {
    display: grid;
    gap: 12px;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 305px), 1fr));
  }
  .discovery {
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 250px), 1fr));
  }
  .panel,
  article {
    min-width: 0;
    display: flex;
    flex-direction: column;
    padding: 18px;
    background: var(--panel);
    border: 1px solid var(--line92);
    border-radius: 16px;
  }
  h2,
  h3 {
    font: 22px Georgia;
    margin: 4px 0;
  }
  h3 {
    font-size: 20px;
    margin-top: 12px;
  }
  p {
    font-size: 13px;
    line-height: 1.55;
    margin: 8px 0 14px;
  }
  small {
    opacity: 0.8;
  }
  strong {
    font-size: 12px;
  }
  .meta,
  footer,
  .heading,
  .feedback,
  .chips,
  label,
  button {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  .heading,
  .feedback,
  footer,
  .meta {
    justify-content: space-between;
  }
  label,
  select {
    background: transparent;
    color: inherit;
    border: 1px solid var(--line92);
    min-width: 0;
    min-height: 40px;
    padding: 6px 10px;
    border-radius: 10px;
    margin-top: auto;
  }
  .panel label {
    width: 100%;
    height: 40px;
    padding: 0 10px;
    flex-wrap: nowrap;
  }
  .panel label input {
    width: 100%;
    height: 100%;
    padding: 0;
    min-height: 0;
  }
  label {
    flex-wrap: nowrap;
  }
  input {
    background: transparent;
    border: none;
    color: inherit;
    min-width: 0;
    flex: 1;
    padding: 0;
  }
  .scope {
    font-size: 12px;
    padding: 6px 0;
    margin-top: 5px;
  }
  .scope[aria-pressed="true"] {
    font-weight: 700;
  }
  .action {
    align-self: flex-start;
    background: var(--ink);
    color: var(--panel);
    padding: 10px 14px;
    border-radius: 10px;
    margin-top: 12px;
  }
  .chips {
    gap: 6px;
    margin: 12px 0 18px;
  }
  .chips button,
  .chips select {
    font-size: 12px;
    border-radius: 20px;
    border: 1px solid var(--line92);
    padding: 6px 10px;
    min-height: 28px;
    max-width: 100%;
    white-space: normal;
  }
  .chips button:hover,
  .chips button[aria-pressed="true"] {
    background: var(--ink);
    color: var(--panel);
  }
  footer {
    margin-top: auto;
    border-top: 1px solid var(--line92);
    padding-top: 8px;
  }
  footer button {
    padding: 7px;
    font-size: 13px;
  }
  .feedback {
    margin: 16px 0;
  }
</style>
