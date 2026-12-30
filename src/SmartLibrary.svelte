<script lang="ts">
  import { revealOnChange } from "./sectionMotion.svelte";
  import { invoke } from "@tauri-apps/api/core";
  import { untrack } from "svelte";
  import {
    ArrowLeft,
    ArrowUpRight,
    Heart,
    Bookmark,
    BookCheck,
    NotebookPen,
    Star,
    BookOpen,
    Plus,
    Pencil,
    Search,
    Trash2,
    Library,
    Users,
    Layers,
    Copy,
    ListChecks,
    X,
  } from "lucide-svelte";
  import { picture } from "./cache";
  import { config } from "./workspace";
  import {
    norm,
    titleOf,
    families,
    duplicates,
    matches,
    fields,
    fieldKeys,
    type Rule,
    type Group,
    type Item,
    type Details,
    type Scan,
  } from "./smart";
  import BulkPanel from "./BulkPanel.svelte";
  import "./smart.css";

  let {
    books,
    info,
    busy,
    indexing,
    read,
    edit,
    update,
  }: {
    books: Item[];
    info: Details;
    busy: boolean;
    indexing: boolean;
    read: (b: Item) => void;
    edit: (b: Item) => void;
    update: (ids: number[], changes: Record<string, string>) => Promise<void>;
  } = $props();
  const tabs = [
    { id: "rules", label: "Automáticas", icon: Library },
    { id: "series", label: "Sagas", icon: Layers },
    { id: "authors", label: "Autores", icon: Users },
    { id: "copies", label: "Duplicados", icon: Copy },
    { id: "batch", label: "Edición múltiple", icon: ListChecks },
  ];
  const states: Record<string, string> = {
    fav: "Favoritos",
    reading: "En lectura",
    new: "Sin abrir",
    end: "Última página o capítulo",
    notes: "Con anotaciones",
    rated: "Mejor valorados",
  };
  const badges = new Map([
    [states.fav, Heart],
    [states.reading, BookOpen],
    [states.new, Bookmark],
    [states.end, BookCheck],
    [states.notes, NotebookPen],
    [states.rated, Star],
  ]);
  const descriptions: Record<string, string> = {
    fav: "Marcados con un corazón",
    reading: "Lecturas por continuar",
    new: "Pendientes de empezar",
    end: "Al final del libro",
    notes: "Libros de tu cuaderno",
    rated: "Cuatro o cinco estrellas",
  };
  const blank = (): Rule => ({
    name: "",
    field: "author",
    term: "",
    kind: "",
    state: "",
  });
  const defaults = Object.entries(states).map(([state, name]) => ({
    ...blank(),
    state,
    name,
  }));
  const storage = () => "folio.rules." + $config.name;
  function load(): Rule[] {
    try {
      return JSON.parse(localStorage.getItem(storage()) || "[]");
    } catch {
      return [];
    }
  }
  let tab = $state("rules"),
    key = $state(""),
    search = $state(""),
    error = $state("");
  let custom = $state<Rule[]>(untrack(load)),
    draft = $state(blank()),
    previous = $state("");
  let dialog = $state<HTMLDialogElement>(null!);
  let scan = $state<Scan | null>(null),
    comparing = $state(false);
  const title = (b: Item) => titleOf(b, info);
  const paths = $derived(
    new Map(scan?.groups.flat().map((row) => [row.id, row.path])),
  );
  const rules = $derived([...custom, ...defaults]);
  const groups = $derived.by((): Group[] => {
    if (tab === "batch") return [];
    if (tab === "copies") return duplicates(books, info, scan);
    if (tab === "rules")
      return rules.map((r) => ({
        key: r.name,
        name: r.name,
        hint: [
          r.kind.toUpperCase(),
          r.name === states[r.state] ? descriptions[r.state] : states[r.state],
          r.term &&
            (r.field === "title"
              ? "Título"
              : r.field === "collection"
                ? "Colección"
                : fields[r.field as keyof typeof fields]) +
              " · " +
              r.term,
        ]
          .filter(Boolean)
          .join(" / "),
        items: books.filter((b) => matches(b, info, r)),
      }));
    return families(books, info, tab === "authors");
  });
  const active = $derived(groups.find((g) => g.key === key));
  const filtered = $derived(
    groups.filter((g) => norm(g.name + " " + g.hint).includes(norm(search))),
  );
  const rows = $derived(
    (active?.items || books).filter((b) =>
      norm(
        [
          title(b),
          info[b.id]?.author,
          info[b.id]?.series,
          info[b.id]?.category,
          b.kind,
          info[b.id]?.isbn,
        ].join(" "),
      ).includes(norm(search)),
    ),
  );
  const rule = $derived(
    tab === "rules" ? custom.find((r) => r.name === key) : undefined,
  );
  const count = (n: number) => n + " " + (n === 1 ? "libro" : "libros");
  const previewCount = $derived.by(() => {
    const term = draft.term.trim();
    if (!draft.kind && !draft.state && !term) return null;
    const rule = {
      kind: draft.kind,
      state: draft.state,
      field: draft.field,
      term,
      name: "",
    };
    return books.reduce((n, book) => n + Number(matches(book, info, rule)), 0);
  });
  export function snapshot() {
    return { tab, key, search };
  }
  export function restore(state: ReturnType<typeof snapshot>) {
    ({ tab, key, search } = state);
  }
  let catalog: HTMLDivElement;
  let headHeight = $state(0);
  function navigate(next: string, selection = "") {
    catalog.parentElement?.scrollTo(0, 0);
    tab = next;
    key = selection;
    search = "";
    error = "";
  }
  function configure(r?: Rule) {
    previous = r?.name || "";
    draft = r ? { ...r } : blank();
    error = "";
    dialog.showModal();
    dialog.querySelector(".formBody")?.scrollTo(0, 0);
  }
  function persist(next: Rule[]) {
    try {
      localStorage.setItem(storage(), JSON.stringify(next));
      custom = next;
      return true;
    } catch {
      error = "No se pudo guardar la regla.";
      return false;
    }
  }
  function submit() {
    const r = { ...draft, name: draft.name.trim(), term: draft.term.trim() };
    if (!r.name || !(r.state || r.kind || r.term)) {
      error = "Escribe un nombre y al menos una condición.";
      return;
    }
    if (
      rules.some((x) => norm(x.name) === norm(r.name) && x.name !== previous)
    ) {
      error = "Ya existe esta colección.";
      return;
    }
    if (persist([r, ...custom.filter((x) => x.name !== previous)])) {
      dialog.close();
      navigate("rules", r.name);
    }
  }
  async function compare() {
    comparing = true;
    error = "";
    try {
      scan = await invoke<Scan>("compare_books");
    } catch (e) {
      error = String(e);
    } finally {
      comparing = false;
    }
  }
  const time = (seconds: number) =>
    seconds < 60 ? seconds + " s" : Math.floor(seconds / 60) + " min";
</script>

{#snippet badge(Badge: typeof ListChecks)}
  <span class="ruleBadge"><Badge size={20} /></span>
{/snippet}

{#snippet jacket(b: Item)}
  <span class="miniBook">
    {#if info[b.id]?.cover}<img {@attach picture(info[b.id].cover)} alt="" />
    {:else}<BookOpen size={20} /><small>{b.kind.toUpperCase()}</small>{/if}
  </span>
{/snippet}

<div
  class="smart preferences"
  bind:this={catalog}
  {@attach revealOnChange(() => [tab, key])}
  style:--catalog-top={headHeight + "px"}
>
  <div class="catalogHead" bind:offsetHeight={headHeight}>
    <div class="prefHead smartTools">
      <h1>Biblioteca inteligente</h1>
      <label>
        <Search size={16} /><input
          type="search"
          aria-label="Buscar en catálogo"
          placeholder={active || tab === "batch"
            ? "Filtrar libros…"
            : "Filtrar grupos…"}
          bind:value={search}
        />
      </label>
    </div>
    <div class="catalogBar">
      <div
        class="prefNav smartTabs"
        role="group"
        aria-label="Secciones de biblioteca inteligente"
      >
        {#each tabs as t}
          <button aria-pressed={tab === t.id} onclick={() => navigate(t.id)}>
            <t.icon size={16} />{t.label}
          </button>
        {/each}
      </div>
      <div class="catalogAction">
        {#if active}
          <button onclick={() => navigate(tab)}>
            <ArrowLeft size={16} /> Volver
          </button>
        {:else if tab === "rules"}
          <button class="solid" onclick={() => configure()}>
            <Plus size={16} /> Crear regla
          </button>
        {:else if tab === "copies"}
          <button class="solid" disabled={comparing} onclick={compare}>
            <Copy size={16} />{comparing ? "Comparando…" : "Comparar archivos"}
          </button>
        {:else}
          <b>
            {tab === "batch"
              ? count(rows.length)
              : filtered.length +
                " " +
                (tab === "series" ? "sagas" : "autores")}
          </b>
        {/if}
      </div>
    </div>
  </div>
  {#if error && !dialog?.open}<p role="alert">{error}</p>{/if}
  {#if tab === "batch"}
    <BulkPanel {rows} {books} {info} {busy} {indexing} {update} />
  {:else if active}
    <div class="groupHero">
      {#if tab === "authors"}<span class="monogram">
          {active.name
            .split(" ")
            .map((x) => x[0])
            .slice(0, 2)
            .join("")}
        </span>{/if}
      <div>
        <small class="eyebrow">
          {tab === "authors"
            ? "Ficha de autor"
            : tab === "series"
              ? "Saga"
              : tab === "rules"
                ? "Colección automática"
                : "Revisión"}
        </small>
        <h2>{active.name}</h2>
        <span>{active.hint}</span>
        <p>
          {count(active.items.length)} · {active.items.filter((b) => b.total)
            .length} abiertos · {time(
            active.items.reduce((n, b) => n + (b.seconds || 0), 0),
          )} de lectura · {active.items.reduce((n, b) => n + (b.notes || 0), 0)} notas
        </p>
      </div>
      {#if rule}
        <button aria-label="Editar regla" onclick={() => configure(rule)}>
          <Pencil size={16} />
        </button>
        <button
          aria-label="Eliminar regla"
          title="Eliminar solo la regla"
          onclick={() => {
            if (persist(custom.filter((r) => r.name !== key)))
              navigate("rules");
          }}
        >
          <Trash2 size={16} />
        </button>
      {/if}
    </div>
    {#each rows as b (b.id)}
      <div class="smartRow" data-book={b.id}>
        <button disabled={busy} onclick={() => read(b)}>
          {@render jacket(b)}
          <span>
            <strong>{title(b)}</strong><small>
              {[
                info[b.id]?.author,
                Number(info[b.id]?.rating) > 0 ? info[b.id].rating + " ★" : "",
                info[b.id]?.year,
                info[b.id]?.series,
                info[b.id]?.volume && "Vol. " + info[b.id].volume,
                b.kind.toUpperCase(),
              ]
                .filter(Boolean)
                .join(" · ")}
            </small>
            {#if tab === "copies"}<small>
                {paths.get(b.id) || b.title}
              </small>{/if}
          </span>
        </button>
        <small>
          {b.total
            ? Math.round((100 * (b.pos + 1)) / b.total) + " %"
            : "Sin abrir"}
        </small>
        <button
          aria-label={"Editar " + title(b)}
          disabled={busy}
          onclick={() => edit(b)}
        >
          <Pencil size={16} />
        </button>
      </div>
    {:else}<p>Sin libros para estos filtros.</p>{/each}
  {:else}
    {#if tab === "copies"}
      <p>
        El ISBN o el título y autor sugieren coincidencias. Compara el contenido
        para verificar copias idénticas sin modificar archivos.
      </p>
      {#if scan}<p role="status">
          {scan.groups.length} grupos idénticos · {scan.unavailable} archivos sin
          verificar
        </p>{/if}
    {:else if tab === "rules"}<p>
        Se actualizan al importar libros, editar sus fichas o avanzar en la
        lectura.
      </p>{/if}
    <div class={{ smartGrid: true, collections: tab === "rules" }}>
      {#each filtered as group (group.key)}
        <button class="smartCard" onclick={() => navigate(tab, group.key)}>
          {#if tab === "rules"}
            {@render badge(badges.get(group.name) || ListChecks)}
          {/if}
          <span class="stack">
            {#if tab === "authors"}
              <span class="monogram">
                {group.name
                  .split(" ")
                  .map((x) => x[0])
                  .slice(0, 2)
                  .join("")}
              </span>
            {:else}
              {#each group.items.slice(0, 3) as b (b.id)}{@render jacket(
                  b,
                )}{:else}<Library />{/each}
            {/if}
          </span>
          <span class="groupName">{group.name}</span>
          <small>{group.hint}</small>
          <b>{count(group.items.length)}<ArrowUpRight size={16} /></b>
        </button>
      {:else}<p class="catalogEmpty">
          {search
            ? "Sin resultados."
            : tab === "copies"
              ? "Sin coincidencias por ahora."
              : tab === "series"
                ? "Añade una saga y el volumen en Editar ficha."
                : "Añade autores en las fichas de tus libros."}
        </p>{/each}
    </div>
  {/if}
</div>
<dialog
  class="smartDialog folioForm"
  aria-labelledby="ruleHeading"
  bind:this={dialog}
  onclose={() => (error = "")}
>
  <form
    onsubmit={(e) => {
      e.preventDefault();
      submit();
    }}
  >
    <header class="formHead">
      <ListChecks size={21} />
      <h2 id="ruleHeading">{previous ? "Editar regla" : "Crear regla"}</h2>
      <button
        type="button"
        aria-label="Cerrar regla"
        onclick={() => dialog.close()}
      >
        <X size={18} />
      </button>
    </header>
    <section class="formBody">
      <p class="ruleHelp">
        La colección se actualiza con los libros que cumplen todas las
        condiciones.
      </p>
      <label>
        Nombre de la colección<input
          required
          maxlength="60"
          bind:value={draft.name}
          placeholder="Ej. Novelas pendientes"
        />
      </label>
      <section class="ruleGrid">
        <label>
          Formato<select bind:value={draft.kind}>
            <option value="">Todos</option><option value="epub">
              EPUB
            </option><option value="pdf"> PDF </option>
          </select>
        </label>
        <label>
          Estado o actividad<select bind:value={draft.state}>
            <option value="">
              Cualquiera
            </option>{#each Object.entries(states) as [id, name]}<option
                value={id}
              >
                {name}
              </option>{/each}
          </select>
        </label>
        <label>
          Campo<select bind:value={draft.field}>
            <option value="title">Título</option>{#each fieldKeys as k}<option
                value={k}
              >
                {fields[k]}
              </option>{/each}<option value="collection">
              Colección manual
            </option>
          </select>
        </label>
        <label>
          Contiene<input
            maxlength="120"
            bind:value={draft.term}
            placeholder="Texto opcional"
          />
        </label>
      </section>
      <span class="ruleCount" role="status">
        <Library size={17} />
        {previewCount === null
          ? "Elige al menos una condición"
          : count(previewCount) + " en esta colección"}
      </span>
      {#if error}<p role="alert">{error}</p>{/if}
    </section>
    <section class="formActions">
      <button type="button" onclick={() => dialog.close()}>
        Cancelar
      </button><button type="submit" class="solid">Guardar regla</button>
    </section>
  </form>
</dialog>
