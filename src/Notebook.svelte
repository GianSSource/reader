<script lang="ts">
  import { revealOnChange } from "./sectionMotion.svelte";
  import { watchLoading } from "./loading.svelte";
  import { invoke } from "@tauri-apps/api/core";
  import Explore from "./Explore.svelte";
  import { knowledge } from "./knowledge";
  import { Compass } from "lucide-svelte";
  import { sharedTags } from "./graphLayout";
  import type { Match } from "./similarity";
  import { onMount, untrack } from "svelte";
  import { colors, type Mark, type Hit } from "./reading";
  import Graph from "./Graph.svelte";
  import {
    Network,
    Sparkles,
    NotebookPen,
    Bookmark,
    Highlighter,
    Link2,
    Unlink,
    Download,
    ArrowUpRight,
    Pencil,
    Search,
  } from "lucide-svelte";
  type Book = { id: number; title: string; kind: string };
  let {
    books,
    info,
    busy,
    go,
  }: {
    books: Book[];
    info: Record<
      number,
      { title?: string; author?: string; category?: string; summary?: string }
    >;
    busy: boolean;
    go: (id: number, m?: Mark | Hit) => void;
  } = $props();
  type Row = Mark & { id: number; links?: string[] };
  let rows = $state<Row[]>([]);
  const key = (r: Row) => r.id + ":" + r.uid;
  let content = $state<HTMLDivElement>();
  let view = $state<"notes" | "graph" | "suggest" | "explore">("notes");
  let library = $derived(
    books.map((b) => ({
      id: b.id,
      kind: b.kind,
      title: info[b.id]?.title || b.title,
      author: info[b.id]?.author || "",
      category: info[b.id]?.category || "",
      summary: info[b.id]?.summary || "",
    })),
  );
  let index = $derived(knowledge(library, rows)),
    initial = $state("");
  function explore(key = "") {
    initial = key;
    view = "explore";
  }
  let matches = $state<Match[]>([]),
    processing = $state(false);
  $effect(() => {
    if (view !== "suggest" || loading) return;
    matches = [];
    processing = true;
    message = failure = "";
    let worker: Worker | undefined;
    try {
      worker = new Worker(new URL("./suggest.worker.ts", import.meta.url), {
        type: "module",
      });
      worker.onmessage = (e: MessageEvent<Match[]>) => {
        matches = e.data;
        processing = false;
        worker?.terminate();
      };
      worker.onerror = () => {
        failure = "No se pudo analizar el texto. Vuelve a abrir Sugerencias.";
        processing = false;
        worker?.terminate();
      };
      worker.postMessage(
        untrack(() =>
          rows.map((r) => ({
            id: r.id,
            key: key(r),
            text: r.note + " " + r.quote,
            links: Array.isArray(r.links) ? [...r.links] : [],
          })),
        ),
      );
    } catch (e) {
      failure = String(e);
      processing = false;
    }
    return () => worker?.terminate();
  });
  function openTag(t: string) {
    reset();
    tag = t;
    view = "notes";
  }
  function openBook(id: number) {
    reset();
    book = id;
    view = "notes";
  }
  let source = $state<Row | null>(null),
    dialog: HTMLDialogElement,
    search = $state(""),
    scope = $state<Set<string> | null>(null),
    scopeName = $state(""),
    failure = $state("");
  const summary = (r: Row) =>
    [
      catalog.get(r.id)?.title,
      catalog.get(r.id)?.unit + " " + (r.pos + 1),
      (r.quote || r.note || "Marcador").slice(0, 100),
    ].join(" · ");
  let network = $derived.by(() => {
    const byKey = new Map(rows.map((r) => [key(r), r]));
    const adj = new Map(rows.map((r) => [key(r), new Set<Row>()]));
    const pairs = new Map<
      string,
      { a: number; b: number; count: number; members: Set<string> }
    >();
    for (const r of rows) {
      for (const k of Array.isArray(r.links) ? r.links : []) {
        const dest = byKey.get(k);
        if (!dest || dest === r || adj.get(key(r))!.has(dest)) continue;
        adj.get(key(r))!.add(dest);
        adj.get(k)!.add(r);
        if (dest.id === r.id) continue;
        const a = Math.min(r.id, dest.id),
          b = Math.max(r.id, dest.id),
          id = a + ":" + b;
        const pair = pairs.get(id) ?? {
          a,
          b,
          count: 0,
          members: new Set<string>(),
        };
        pair.count++;
        pair.members.add(k);
        pair.members.add(key(r));
        pairs.set(id, pair);
      }
    }
    return { adj, pairs, byKey };
  });
  function show(a: number, b: number) {
    reset();
    view = "notes";
    scope = network.pairs.get(Math.min(a, b) + ":" + Math.max(a, b))!.members;
    scopeName = catalog.get(a)!.title + " ↔ " + catalog.get(b)!.title;
  }
  function visit(r: Row) {
    reset();
    scope = new Set([key(r)]);
    scopeName = "Anotación vinculada";
    content?.scrollTo(0, 0);
  }
  function pick(r: Row) {
    source = r;
    search = failure = "";
    dialog.showModal();
  }
  let candidates = $derived(
    source
      ? rows.filter(
          (r) =>
            r !== source &&
            !network.adj.get(key(source!))?.has(r) &&
            norm(
              [summary(r), catalog.get(r.id)?.author, r.note, r.quote].join(
                " ",
              ),
            ).includes(norm(search.trim())),
        )
      : [],
  );
  async function link(r: Row, t: Row, remove = false) {
    if (working) return;
    working = true;
    message = failure = "";
    const owner = remove && t.links?.includes(key(r)) ? t : r;
    const other = key(owner === r ? t : r);
    const links = (owner.links || []).filter(
      (k) => network.byKey.has(k) && k !== other,
    );
    if (!remove) links.push(other);
    try {
      const { id, ...m } = owner;
      await invoke("mark", {
        id,
        uid: owner.uid,
        body: JSON.stringify({ ...m, links }),
      });
      owner.links = links;
      if (remove) {
        if (scope) reset();
        message = "Vínculo eliminado.";
      } else {
        if (dialog.open) dialog.close();
        message = "Vínculo creado.";
      }
    } catch (e) {
      if (remove) message = String(e);
      else failure = String(e);
    } finally {
      working = false;
    }
  }
  let loading = $state(true),
    working = $state(false),
    message = $state(""),
    error = $state(""),
    q = $state(""),
    book = $state<number | null>(null),
    color = $state(-1),
    tag = $state(""),
    kind = $state(""),
    limit = $state(60),
    edit = $state<Row | null>(null),
    note = $state("");
  onMount(() => {
    invoke<[number, string][]>("notebook")
      .then((data) => {
        for (const [id, s] of data) {
          try {
            const m = JSON.parse(s);
            if (
              typeof m.uid !== "string" ||
              typeof m.note !== "string" ||
              typeof m.quote !== "string"
            )
              throw Error();
            rows.push({ ...m, id });
          } catch {
            error = "Hay anotaciones que no se pudieron cargar.";
          }
        }
      })
      .catch((e) => (error = String(e)))
      .finally(() => (loading = false));
  });
  const tags = (s: string) => [
    ...new Set(
      Array.from(
        s.matchAll(/(?:^|\s)#([\p{L}\p{N}_-]*[\p{L}_-][\p{L}\p{N}_-]*)/gu),
        (m) => m[1].toLowerCase(),
      ),
    ),
  ];
  const norm = (s: string) =>
    s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  let ids = $derived(new Set(rows.map((r) => r.id))),
    catalog = $derived(
      new Map(
        books
          .filter((b) => ids.has(b.id))
          .map((b) => [
            b.id,
            {
              title: info[b.id]?.title || b.title,
              author: info[b.id]?.author || "",
              category: info[b.id]?.category?.trim() || "Sin categoría",
              unit: b.kind === "pdf" ? "Página" : "Capítulo",
            },
          ]),
      ),
    ),
    allTags = $derived([...new Set(rows.flatMap((r) => tags(r.note)))].sort()),
    needle = $derived(norm(q.trim())),
    filtered = $derived(
      rows.filter((r) => {
        const b = catalog.get(r.id);
        return (
          b &&
          (!scope || scope.has(key(r))) &&
          (book === null || book === r.id) &&
          (!kind ||
            (kind === "nota"
              ? r.note.trim()
              : kind === "cita"
                ? r.quote
                : !r.quote)) &&
          (color < 0 || (r.quote && color === r.color)) &&
          (!tag || tags(r.note).includes(tag)) &&
          (!needle ||
            norm([b.title, b.author, r.quote, r.note].join(" ")).includes(
              needle,
            ))
        );
      }),
    );
  function reset() {
    scope = null;
    scopeName = message = "";
    book = null;
    color = -1;
    kind = q = tag = "";
    limit = 60;
  }
  async function save(r: Row) {
    working = true;
    message = "";
    try {
      const { id, ...m } = r;
      await invoke("mark", {
        id,
        uid: r.uid,
        body: JSON.stringify({ ...m, note }),
      });
      r.note = note;
      edit = null;
      if (!allTags.includes(tag)) tag = "";
    } catch (e) {
      message = String(e);
    } finally {
      working = false;
    }
  }
  function plain(s: string) {
    return s.replace(/[\r\n]+/g, " ").replace(/[\\*_`~#\[\]<>!|^$]/g, "\\$&");
  }
  async function download() {
    working = true;
    message = "";
    try {
      const numbers = new Map(filtered.map((r, i) => [key(r), i + 1]));
      const grouped = new Map<number, string[]>(),
        count = filtered.length;
      for (const r of filtered) {
        const b = catalog.get(r.id)!;
        if (!grouped.has(r.id))
          grouped.set(r.id, ["# " + plain(b.title), plain(b.author)]);
        const body = grouped.get(r.id)!;
        body.push(
          "## Nota " +
            numbers.get(key(r)) +
            "\n\n" +
            b.unit +
            " " +
            (r.pos + 1) +
            " · " +
            (r.quote ? colors[r.color] : "Marcador"),
        );
        if (r.quote) body.push("> [!quote] Fragmento\n> " + plain(r.quote));
        if (r.note)
          body.push(
            r.note
              .split(/\r?\n/)
              .map((s) => "› " + plain(s))
              .join("  \n"),
          );
        const refs = [...network.adj.get(key(r))!]
          .filter((t) => numbers.has(key(t)))
          .map(
            (t) =>
              "[[{{FOLIO_FOLDER}}/Libro-" +
              t.id +
              "#Nota " +
              numbers.get(key(t)) +
              "]]",
          );
        if (refs.length) body.push("Vínculos · " + refs.join(" · "));
        if (tags(r.note).length)
          body.push(
            tags(r.note)
              .map((t) => "#" + t)
              .join(" "),
          );
      }
      const files: [number, string][] = [];
      let index = "# Cuaderno de Yachay\n\n";
      for (const [id, body] of grouped) {
        index +=
          "- [[{{FOLIO_FOLDER}}/Libro-" +
          id +
          "]] · " +
          plain(catalog.get(id)!.title) +
          "\n";
        files.push([id, body.join("\n\n") + "\n"]);
      }
      files.push([0, index]);
      const path = await invoke<string | null>("export_obsidian", { files });
      message = path
        ? "Entradas exportadas (" + count + ") en " + path
        : "Exportación cancelada.";
    } catch (e) {
      message = String(e);
    } finally {
      working = false;
    }
  }
  watchLoading(() =>
    loading
      ? "Cargando anotaciones…"
      : working
        ? "Actualizando cuaderno…"
        : view === "suggest" && processing && "Comparando pasajes…",
  );
</script>

<div class="journal preferences" {@attach revealOnChange(() => view, ".journalContent")}>
  <div class="journalBar">
    <header class="prefHead">
      <h1>Cuaderno</h1>
      <div class="switches prefNav" role="group" aria-label="Secciones del cuaderno">
        <button
          aria-pressed={view === "notes"}
          disabled={working || !!edit}
          onclick={() => (view = "notes")}
        >
          <NotebookPen size={15} /> Anotaciones
        </button>
        <button
          aria-pressed={view === "graph"}
          disabled={working || !!edit || loading}
          onclick={() => (view = "graph")}
        >
          <Network size={15} /> Gráfico de libros
        </button>
        <button
          aria-pressed={view === "suggest"}
          disabled={working || !!edit || loading}
          onclick={() => (view = "suggest")}
        >
          <Sparkles size={15} /> Sugerencias
        </button>
        <button
          aria-pressed={view === "explore"}
          disabled={working || !!edit || loading}
          onclick={() => explore()}
        >
          <Compass size={15} /> Explorar
        </button>
      </div>
      <button
          class={{ export: true, reserved: view !== "notes" }}
          disabled={!filtered.length || working || !!edit}
          onclick={download}
        >
          <Download size={16} /> Exportar a Obsidian
        </button>
    </header>
    {#if view === "notes"}
      <fieldset class="tools" disabled={!!edit}>
        <label>
          <Search size={16} /><input
            type="search"
            aria-label="Buscar en el cuaderno"
            placeholder="Texto, título o autor…"
            bind:value={q}
          />
        </label>
        <select aria-label="Libro del cuaderno" bind:value={book}>
          <option value={null}>
            Todos los libros
          </option>{#each catalog as [id, b]}<option value={id}>
              {b.title}
            </option>{/each}
        </select>
        <select aria-label="Tipo de entrada" bind:value={kind}>
          <option value="">Todos los tipos</option><option value="nota">
            Con nota
          </option><option value="cita">Subrayados</option><option value="marca">
            Marcadores
          </option>
        </select>
        <select aria-label="Color del subrayado" bind:value={color}>
          <option value={-1}>Colores</option>{#each colors as c, i}<option
              value={i}
            >
              {c}
            </option>{/each}
        </select>
        <select aria-label="Etiqueta del cuaderno" bind:value={tag}>
          <option value="">Etiquetas</option>{#each allTags as t}<option
              value={t}
            >
              #{t}
            </option>{/each}
        </select>
      </fieldset>
    {/if}
  </div>
  {#key view}
    <div class="journalContent" bind:this={content} role="region" aria-label="Contenido del cuaderno" tabindex="-1">
      {#if view === "explore"}
        <Explore
          {library}
          {index}
          {initial}
          {busy}
          open={(id, uid, passage) =>
            go(
              id,
              passage
                ? { ...passage, context: passage.quote }
                : uid
                  ? network.byKey.get(id + ":" + uid)
                  : undefined,
            )}
        />
      {:else if view === "graph"}
        <Graph
          edges={[...network.pairs.values()]}
          titles={catalog}
          {library}
          facets={index.facets}
          {explore}
          read={(id) => go(id)}
          groups={sharedTags(rows, tags)}
          {openTag}
          {openBook}
          {show}
        />
      {:else if view === "suggest"}
        <section class="suggestions">
          <h2>Pasajes con vocabulario en común</h2>
          <p>
            Comparación local de citas y notas de distintos libros. El porcentaje
            mide la coincidencia de palabras. Solo se guardan los vínculos que
            aceptes.
          </p>
          <p role="status">
            {processing ? "Comparando pasajes…" : failure || message}
          </p>
          {#each matches as m (m.a + "|" + m.b)}
            <article>
              <header>
                <strong>{Math.round(m.score * 100)} % de similitud</strong><span>
                  {m.words.join(" · ")}
                </span>
              </header>
              <div class="comparison">
                {#each [network.byKey.get(m.a)!, network.byKey.get(m.b)!] as r}
                  <div>
                    <h3>{catalog.get(r.id)?.title}</h3>
                    <small>{catalog.get(r.id)?.unit} {r.pos + 1}</small>
                    <div class="excerpt">
                      {#if r.quote}<p>{r.quote}</p>{/if}{#if r.note}<p>
                          {r.note}
                        </p>{/if}
                    </div>
                    <button
                      disabled={working}
                      onclick={() => {
                        view = "notes";
                        visit(r);
                      }}
                    >
                      Ver anotación <ArrowUpRight size={14} />
                    </button>
                  </div>
                {/each}
              </div>
              <footer>
                <button
                  disabled={working}
                  onclick={() => (matches = matches.filter((x) => x !== m))}
                >
                  Ocultar
                </button>
                <button
                  class="export"
                  disabled={working}
                  onclick={async () => {
                    await link(network.byKey.get(m.a)!, network.byKey.get(m.b)!);
                    if (!failure) matches = matches.filter((x) => x !== m);
                  }}
                >
                  <Link2 size={15} /> Vincular
                </button>
              </footer>
            </article>
          {:else}
            {#if !processing && !failure}<p>
                No quedan sugerencias. Prueba con citas o notas de otros libros que
                compartan al menos dos palabras relevantes.
              </p>{/if}
          {/each}
        </section>
      {:else}
        {#if scope}<h3>{scopeName}</h3>{/if}

        {#if error || message}<p role="status">{error} {message}</p>{/if}
        <div class="summary">
          <span>{loading
            ? "Cargando…"
            : (filtered.length === rows.length ? "" : filtered.length + " de ") +
              rows.length + (rows.length === 1 ? " entrada" : " entradas")} · {catalog.size} {catalog.size === 1 ? "libro" : "libros"}</span>{#if scope || q || book !== null || kind || tag || color >= 0}<button
              disabled={!!edit}
              onclick={reset}
            >
              Limpiar filtros
            </button>{/if}
        </div>
        <div class="cards">
          {#each filtered.slice(0, limit) as r (r.id + ":" + r.uid)}
            <article
              style:--tone={r.quote
                ? ["#efb947", "#63be98", "#ed859e", "#6ca9ea"][r.color]
                : "#a198c5"}
            >
              <div class="noteMeta">
                {#if r.quote}<Highlighter size={15} />{:else}<Bookmark size={15} />{/if}
                {catalog.get(r.id)!.unit}
                {r.pos + 1}
                <span>{r.quote ? colors[r.color] : "Marcador"}</span>
              </div>
              <h3>{catalog.get(r.id)!.title}</h3>
              {#if catalog.get(r.id)!.author}<small>
                  {catalog.get(r.id)!.author}
                </small>{/if}
              {#if r.quote}<blockquote>{r.quote}</blockquote>{/if}
              {#if edit === r}
                <textarea
                  aria-label="Nota del cuaderno"
                  placeholder="Añade una nota o #etiquetas"
                  maxlength="5000"
                  bind:value={note}></textarea>
                <footer>
                  <button disabled={working} onclick={() => (edit = null)}>
                    Cancelar
                  </button><button disabled={working} onclick={() => save(r)}>
                    Guardar nota
                  </button>
                </footer>
              {:else}
                {#if r.note}<p>{r.note}</p>{/if}
                {#each network.adj.get(key(r)) ?? [] as t}
                  <div class="relation">
                    <button disabled={working || !!edit} onclick={() => visit(t)}>
                      <Link2 size={14} />{summary(t)}
                    </button>
                    <button
                      title="Quitar vínculo"
                      aria-label="Quitar vínculo"
                      disabled={working || !!edit}
                      onclick={() => link(r, t, true)}
                    >
                      <Unlink size={15} />
                    </button>
                  </div>
                {/each}
                <footer>
                  <button
                    disabled={working || !!edit}
                    onclick={() => {
                      edit = r;
                      note = r.note;
                    }}
                  >
                    <Pencil size={14} />Editar
                  </button><button
                    disabled={working || !!edit}
                    onclick={() => pick(r)}
                  >
                    <Link2 size={14} />Vincular
                  </button><button
                    disabled={busy || working || !!edit}
                    onclick={() => go(r.id, r)}
                  >
                    Abrir <ArrowUpRight size={16} />
                  </button>
                </footer>
              {/if}
            </article>
          {:else}
            {#if !loading}<p class="emptyNotes"><NotebookPen size={28} />
                {rows.length
                  ? "No hay coincidencias."
                  : "Subraya un fragmento o guarda un marcador en el lector para verlo aquí."}
              </p>{/if}
          {/each}
        </div>
        {#if filtered.length > limit}<button onclick={() => (limit += 60)}>
            Mostrar más
          </button>{/if}
      {/if}
    </div>
  {/key}
  <dialog
    aria-labelledby="link-note"
    bind:this={dialog}
    onclose={() => (source = null)}
    oncancel={(e) => {
      if (working) e.preventDefault();
    }}
  >
    <header>
      <h3 id="link-note">Vincular anotación</h3>
      <button disabled={working} onclick={() => dialog.close()}>Cerrar</button>
    </header>
    {#if source}<p>{summary(source)}</p>{/if}
    <label>
      <Search size={16} /><input
        type="search"
        aria-label="Buscar anotación"
        placeholder="Texto, libro o autor…"
        bind:value={search}
      />
    </label>
    <p role="alert">{failure}</p>
    {#each candidates.slice(0, 80) as t}
      <button
        class="candidate"
        disabled={working}
        onclick={() => link(source!, t)}
      >
        {summary(t)}
      </button>
    {:else}<p>No hay otras anotaciones disponibles para vincular.</p>{/each}
    {#if candidates.length > 80}<small>
        Se muestran 80 resultados. Afina tu búsqueda.
      </small>{/if}
  </dialog>
</div>

<style>
  dialog {
    width: min(520px, 88vw);
    max-height: 75vh;
    overflow: auto;
    background: var(--panel);
    color: var(--ink);
    padding: 22px;
    border-radius: 18px;
    border: 0;
  }
  dialog::backdrop {
    background: #0007;
  }
  .candidate,
  .relation button:first-child {
    white-space: normal;
    text-align: left;
    line-height: 1.5;
    overflow-wrap: anywhere;
    display: block;
  }
  .candidate {
    width: 100%;
    padding: 12px;
    border-bottom: 1px solid color-mix(in srgb, currentColor 12%, transparent);
  }
  .relation {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin: 6px 0 12px;
    background: color-mix(in srgb, currentColor 6%, transparent);
    border-radius: 10px;
  }
  .suggestions {
    margin-top: 24px;
  }
  .suggestions > p {
    white-space: normal;
  }
  .suggestions header strong {
    margin: 0;
    text-align: left;
    flex: 0 1 auto;
  }
  .suggestions h2 {
    font: 23px Georgia;
  }
  .suggestions article {
    margin-top: 16px;
  }
  .suggestions header span {
    font-size: 13px;
  }
  .comparison {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr));
    gap: 18px;
    margin: 6px 0 16px;
  }
  .comparison > div {
    min-width: 0;
    padding: 12px;
    border-radius: 12px;
    background: color-mix(in srgb, var(--ink) 5%, transparent);
  }
  .excerpt {
    max-height: 185px;
    overflow: auto;
  }
  footer button {
    padding: 6px;
  }

  .journal {
    width: 100%;
    margin-inline: auto;
    height: 100%;
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    container-type: inline-size;
    overflow-wrap: anywhere;
  }
  header,
  .summary,
  footer,
  label,
  button {
    display: flex;
    align-items: center;
    gap: 8px;
    justify-content: space-between;
    flex-wrap: wrap;
  }
  h3 {
    margin: 5px 0;
    font-family: Georgia, serif;
  }
  small,
  .summary {
    font-size: 12px;
    opacity: 0.78;
  }
  .export {
    background: var(--ink);
    color: var(--panel);
    padding: 12px 16px;
    border-radius: 13px;
    font-size: 13px;
  }
  .tools,
  .cards {
    display: grid;
    gap: 12px;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 310px), 1fr));
  }
  .tools {
    border: 0;
    padding: 0;
    min-width: 0;
    margin: 0;
    grid-template-columns: 2fr 1.3fr repeat(3, 1fr);
    gap: 9px;
  }
  article,
  label,
  select,
  textarea {
    border: 1px solid color-mix(in srgb, var(--ink) 15%, transparent);
    background: var(--panel);
    border-radius: 10px;
    padding: 10px;
    min-width: 0;
    color: inherit;
  }
  label {
    flex-wrap: nowrap;
  }
  input {
    flex: 1;
    min-width: 0;
    border: none;
    background: none;
    color: inherit;
    padding: 0;
  }
  article {
    display: flex;
    flex-direction: column;
    padding: clamp(16px, 2cqi, 23px);
    border-radius: 20px;
    background: var(--surface);
    border-color: var(--hair);
    box-shadow: inset 0 1px #ffffff0a, 0 5px 18px #140f0910;
  }
  .noteMeta {
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: 12px;
    margin-bottom: 12px;
  }
  .noteMeta span {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-left: auto;
    padding: 5px 9px;
    background: color-mix(in srgb, var(--tone) 15%, transparent);
    border-radius: 20px;
  }
  .noteMeta span::before {
    content: "";
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--tone);
  }
  .cards {
    align-items: start;
  }
  .cards h3 {
    font: 400 23px/1.16 Georgia, serif;
    letter-spacing: -0.03em;
    margin: 0 0 5px;
  }
  .cards article > small {
    margin-bottom: 12px;
    font-size: 13px;
  }
  .cards footer {
    background: transparent;
    padding: 12px 0 0;
    gap: 4px;
    justify-content: flex-start;
  }
  .cards footer button {
    font-size: 13px;
    gap: 5px;
    padding: 8px;
    border-radius: 10px;
  }
  .cards footer button:last-child {
    margin-left: auto;
    background: var(--tint);
  }
  .cards footer button:hover:not(:disabled) {
    background: var(--ink);
    color: var(--bg);
  }
  .emptyNotes {
    grid-column: 1/-1;
    display: grid;
    justify-items: center;
    gap: 14px;
    padding: 36px;
    text-align: center;
    background: var(--surface);
    border: 1px dashed var(--hair);
    border-radius: 20px;
  }
  blockquote {
    border-left: 3px solid var(--tone);
    padding: 12px 14px;
    background: color-mix(in srgb, var(--tone) 9%, transparent);
    border-radius: 0 12px 12px 0;
    font: 18px/1.5 Georgia;
    margin: 16px 0;
    max-height: 230px;
    overflow: auto;
  }
  p {
    white-space: pre-wrap;
    line-height: 1.5;
  }
  textarea {
    margin: 12px 0;
    min-height: 90px;
  }
  footer {
    margin-top: auto;
    padding-top: 14px;
    border-top: 1px solid color-mix(in srgb, var(--ink) 10%, transparent);
  }
  .summary {
    margin: 15px 0;
  }
  :global(main > section.shelf:has(> .journal.preferences)) {
    padding-block: 0;
    flex: 1;
    min-height: 0;
    overflow: clip;
  }
  .journalContent {
    min-width: 0;
    overflow: auto;
    overscroll-behavior: contain;
    scrollbar-width: thin;
    scrollbar-color: color-mix(in srgb, var(--ink) 30%, transparent) transparent;
    padding: 0 6px 24px;
    margin-inline: -6px;
  }
  .journalContent:focus-visible {
    outline-offset: -3px;
  }
  .journalBar .reserved {
    visibility: hidden;
  }
  .journalBar {
    background: var(--bg);
    border-bottom: 1px solid var(--hair);
    padding-bottom: 14px;
  }
  .journalBar .prefHead {
    position: static;
    flex-direction: row;
    align-items: center;
    padding: 20px 0 14px;
    gap: 10px;
    margin: 0;
  }
  .journalBar button { flex-wrap: nowrap; }
  .switches button { padding: 10px; white-space: nowrap; }
  @container (max-width: 960px) {
    .journalBar .prefHead { padding: 10px 0; }
    .switches { order: 3; width: 100%; }
    .switches button { flex: 1; justify-content: center; padding: 7px 3px; gap: 4px; }
    .journalBar .export { padding: 9px 12px; }
    .journalBar { padding-bottom: 10px; }
    .tools { grid-template-columns: 1.5fr repeat(4, 1fr); }
  }
  @container (max-width: 740px) {
    .switches button { font-size: 12px; }
    .switches button :global(svg) { display: none; }
    .tools { grid-template-columns: repeat(6, minmax(0, 1fr)); }
    .tools > * { grid-column: span 2; }
    .tools > :nth-child(-n+2) { grid-column: span 3; }
  }
</style>
