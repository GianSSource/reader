<script lang="ts">
  import { presets, sources, storeSources, safe } from "./opds";
  let feeds = $state(sources());
  function saveFeeds(list: string[]) {
    try {
      storeSources(list);
      feeds = list;
      s.hub.selected = s.hub.selected.filter(
        (x) => !x.startsWith("https:") || list.includes(x),
      );
      for (const f of [...s.hub.favorites])
        if (f.startsWith("https:") && !list.includes(f)) s.hub.star(f);
    } catch {
      s.error = "No se pudieron guardar las fuentes en el perfil.";
    }
  }
  import SearchHub from "./SearchHub.svelte";
  import DownloadPanel from "./DownloadPanel.svelte";
  import { downloads as q } from "./downloads.svelte";
  import { gutenbergSearch } from "./gutenberg";
  import type { Source } from "./discovery.svelte";
  import { tick } from "svelte";
  import {
    ArrowLeft,
    ArrowUpRight,
    BookOpen,
    Search,
    Link2,
    Download,
    ExternalLink,
    CheckCircle2,
    Feather,
    Orbit,
    Landmark,
    Mountain,
    Castle,
    ScanSearch,
    MoonStar,
    Compass,
    Leaf,
    Sun,
  } from "lucide-svelte";
  import Loader from "./Loader.svelte";
  import { catalog, type Discovery } from "./discovery.svelte";
  import { titleOf, type Item, type Details } from "./smart";
  let {
    session: s,
    books,
    info,
    read,
  }: {
    session: Discovery;
    books: Item[];
    info: Details;
    read: (book: Item) => void;
  } = $props();
  const genres = [
    ["Clásicos", "clasico", Feather],
    ["Aventuras", "aventuras", Mountain],
    ["Ciencia ficción", "ciencia-ficcion", Orbit],
    ["Historia", "historia", Landmark],
    ["Fantasía", "fantasia", Castle],
    ["Misterio", "misterio", ScanSearch],
    ["Poesía", "poesia", MoonStar],
    ["Viajes", "viajes", Compass],
  ] as const;
  const authors = [
    "Jane Austen",
    "Miguel de Cervantes",
    "Julio Verne",
    "Mary Shelley",
    "Rubén Darío",
  ];
  let field = $state<HTMLInputElement>();
  let root: HTMLDivElement;
  const page = $derived(s.page);
  const hits = $derived(page?.links.filter((l) => l.type === "Ficha") || []);
  const pages = $derived(page?.links.filter((l) => l.type === "Página") || []);
  const files = $derived(
    page?.links.filter((l) => l.type !== "Página" && l.type !== "Ficha") || [],
  );
  const key = (v: string) =>
    v
      .toLocaleLowerCase("es")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  const titles = $derived.by(() => {
    const map = new Map<string, Item>();
    if (page) for (const b of books) map.set(key(titleOf(b, info)), b);
    return map;
  });
  const local = $derived(page && titles.get(key(page.title)));
  const saved = $derived(books.find((b) => b.id === s.result?.id));
  function top() {
    root.closest(".shelf")?.scrollTo(0, 0);
  }
  function visit(url: string, label: string, fresh = false, format = "") {
    if (s.pending) return;
    top();
    void s.load(url, label, fresh, format);
  }
  function search(value: string) {
    const term = value.trim();
    if (!term || s.pending) return;
    s.query = term;
    if (s.source === "OPDS") {
      const href = safe(term);
      if (!href) {
        s.reset();
        s.error =
          "Introduce una URL HTTPS de un catálogo OPDS sin credenciales.";
        return;
      }
      visit(href, new URL(href).hostname, true);
      return;
    }
    if (s.direct) {
      try {
        const u = new URL(term);
        if (u.protocol !== "https:" || u.username || u.password || u.port)
          throw Error();
        visit(
          u.href,
          decodeURIComponent(u.pathname.split("/").pop() || u.hostname).replace(
            /\.(epub|pdf|cbz|cbr|cbt|cb7)$/i,
            "",
          ),
          true,
        );
      } catch {
        s.target = "";
        s.result = undefined;
        s.page = undefined;
        s.error = "Introduce una dirección HTTPS válida sin credenciales.";
      }
    } else {
      if (s.source === "Gutenberg") {
        visit(gutenbergSearch(term), term, true);
        return;
      }
      const url = new URL(catalog);
      url.searchParams.set("s", term);
      visit(url.href, term, true);
    }
  }
  async function reset(source: Source = "Lectulandia") {
    s.reset();
    s.source = source;
    s.hub.active = false;
    s.fromHub = false;
    s.manager = false;
    top();
    await tick();
    field?.focus();
  }
</script>

{#snippet cover(url?: string)}
  <span class="jacket">
    <BookOpen aria-hidden="true" />
    {#if url}{#key url}<img
          alt=""
          loading="lazy"
          decoding="async"
          referrerpolicy="no-referrer"
          src={url}
          onerror={(e) => e.currentTarget.setAttribute("hidden", "")}
        />{/key}{/if}
  </span>
{/snippet}

<div class="discover" bind:this={root}>
  <div class="mast">
    <h1>Descubre</h1>
    <div class="sources">
      <button
        disabled={s.pending}
        aria-pressed={(s.hub.active || s.fromHub) && !s.manager}
        onclick={() => {
          s.reset();
          s.hub.active = true;
          s.fromHub = false;
          s.manager = false;
          top();
        }}
      >
        <Search size={16} />Conjunta
      </button>
      <button
        disabled={s.pending}
        aria-pressed={s.source === "Lectulandia" &&
          !s.manager &&
          !s.hub.active &&
          !s.fromHub}
        onclick={() => reset()}
      >
        <Compass size={16} />Lectulandia
      </button>
      <button
        disabled={s.pending}
        aria-pressed={s.source === "Gutenberg" &&
          !s.manager &&
          !s.hub.active &&
          !s.fromHub}
        onclick={() => reset("Gutenberg")}
      >
        <BookOpen size={16} />Gutenberg
      </button>
      <button
        disabled={s.pending}
        aria-pressed={s.source === "OPDS" &&
          !s.manager &&
          !s.hub.active &&
          !s.fromHub}
        onclick={() => reset("OPDS")}
      >
        <Orbit size={16} />OPDS
      </button>
      <button
        disabled={s.pending}
        aria-pressed={s.direct && !s.manager && !s.hub.active && !s.fromHub}
        onclick={() => reset("HTTPS")}
      >
        <Link2 size={16} />Enlace HTTPS
      </button>
    </div>
    <button
      class="deskButton"
      aria-label="Descargas"
      aria-pressed={s.manager}
      onclick={() => {
        s.manager = !s.manager;
        top();
      }}
    >
      <Download size={16} />Descargas {q.count || ""}
    </button>
  </div>
  {#if s.manager}
    <DownloadPanel {books} {read} />
  {:else if s.hub.active}
    <SearchHub
      hub={s.hub}
      {books}
      {info}
      {read}
      {feeds}
      open={(m) => {
        s.openMatch(m);
        top();
      }}
    />
  {:else}
    {#if s.fromHub}<button
        class="external"
        disabled={s.pending}
        onclick={() => {
          s.reset();
          s.hub.active = true;
          s.fromHub = false;
          top();
        }}
      >
        <ArrowLeft size={16} />Volver a resultados
      </button>{/if}
    {#if !s.fromHub}<div
        class={{
          hero: true,
          compact: !!page || s.pending || !!s.result || s.direct,
        }}
      >
        <div class="inner">
          {#if !page && !s.pending && !s.result && !s.direct}
            <div class="eyebrow">Catálogo en línea</div>
            <h2>
              {s.source === "OPDS" ? "Tus catálogos" : "Tu próxima lectura"}
            </h2>
            <div class="art" aria-hidden="true">
              {#each [Sun, Leaf, MoonStar] as Icon}<div>
                  <Icon strokeWidth={1.1} />
                </div>{/each}
            </div>
          {/if}
          {#if !s.fromHub}<form
              onsubmit={(e) => {
                e.preventDefault();
                search(s.query);
              }}
            >
              <input
                bind:this={field}
                disabled={s.pending}
                aria-label={s.source === "OPDS"
                  ? "Catálogo OPDS"
                  : s.direct
                    ? "Enlace HTTPS"
                    : "Buscar en " + s.source}
                bind:value={s.query}
                maxlength={s.source === "OPDS" || s.direct ? 8192 : 180}
                autocomplete="off"
                placeholder={s.source === "OPDS"
                  ? "URL HTTPS de un catálogo OPDS…"
                  : s.direct
                    ? "https://…"
                    : "Título o autor…"}
              />
              <button class="solid" disabled={s.pending || !s.query.trim()}>
                {#if s.source === "OPDS"}<Orbit size={17} />Abrir catálogo{:else if s.direct}<Download
                    size={17}
                  />Abrir enlace{:else}<Search size={17} />Buscar{/if}
              </button>
            </form>{/if}
        </div>
      </div>
    {/if}
    {#if q.count}
      <div class="queueStrip">
        <button
          onclick={() => {
            s.manager = true;
            top();
          }}
        >
          <Download size={16} />{q.current
            ? q.current.label +
              " · " +
              (q.current.bytes / 1048576).toFixed(2) +
              " MiB"
            : "Cola"} · {q.count} pendientes
        </button>
        {#if q.current}<button
            disabled={q.current.stopping}
            onclick={() => q.current && q.cancel(q.current.id)}
          >
            Cancelar
          </button>{/if}
      </div>
    {/if}
    {#if s.pending}
      <div class="feedback" role="status">
        <Loader />
        <div>
          <strong>{s.label}</strong><small>
            {s.bytes
              ? (s.bytes / 1048576).toFixed(2) + " MiB recibidos"
              : "Conectando…"}
          </small>
        </div>
        <button disabled={s.cancelled} onclick={() => s.cancel()}>
          Cancelar
        </button>
      </div>
    {:else}
      {#if s.error}<div class="feedback" role="alert">
          <div>{s.error}</div>
          {#if s.target}<button
              onclick={() => visit(s.target, s.label, false, s.lastFormat)}
            >
              Reintentar
            </button>{/if}
        </div>{/if}
      {#if s.result}
        <div class="feedback" role="status">
          <CheckCircle2 />
          <div>
            <strong>
              {s.result.duplicate
                ? "Ya estaba en tu biblioteca"
                : "Añadido a tu biblioteca"}
            </strong><small>
              {saved ? titleOf(saved, info) : s.label} · {s.result.kind.toUpperCase()}
            </small>
          </div>
          {#if saved}<button class="solid" onclick={() => saved && read(saved)}>
              <BookOpen size={16} />Leer ahora
            </button>{/if}
        </div>
      {/if}
      {#if page}
        {#if !s.fromHub || s.history.length}<div class="catalogRow">
            <button
              onclick={() => {
                s.back();
                top();
              }}
            >
              <ArrowLeft size={16} />{s.history.length ? "Volver" : "Explorar"}
            </button>
            {#if s.source === "OPDS" && page.address === safe(s.query) && !new URL(page.address).search && !feeds.includes(page.address) && feeds.length < 20}
              <button
                onclick={() => page && saveFeeds([...feeds, page.address])}
              >
                Guardar fuente
              </button>
            {/if}
            {#if hits.length}<h2>{page.label}</h2>{/if}
            <button class="muted" onclick={() => reset(s.source)}>
              Nueva búsqueda
            </button>
          </div>
        {/if}
        {#if hits.length}
          <div class="catalogGrid">
            {#each hits as link (link.href)}
              <button
                class="hit"
                onclick={() => {
                  if (s.openFile(link)) top();
                  else visit(link.href, link.title);
                }}
              >
                {@render cover(link.cover)}
                <span>
                  <strong>{link.title}</strong><small>
                    {[link.author || link.host, link.language, link.edition]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                  {#if titles.has(key(link.title))}<em>
                      Título en tu biblioteca
                    </em>{/if}
                </span>
              </button>
            {/each}
          </div>
          {#if pages.length}<div class="pages">
              {#each pages as p}<button
                  onclick={() => visit(p.href, page?.label || p.title)}
                >
                  {p.title}
                </button>{/each}
            </div>{/if}
        {:else if files.length || page.description || page.cover}
          <div class="detail">
            {@render cover(page.cover)}
            <div>
              <small>{new URL(page.address).hostname}</small>
              <h2>{page.title}</h2>
              {#if page.author}<strong>{page.author}</strong>{/if}
              {#if page.language || page.edition}<small>
                  {[page.language, page.edition].filter(Boolean).join(" · ")}
                </small>{/if}
              <button
                class="local"
                aria-pressed={s.hub.has(page)}
                onclick={() => page && s.hub.wish(page)}
              >
                {s.hub.has(page) ? "Quitar de deseos" : "Añadir a deseos"}
              </button>
              {#if s.hub.error}<small role="alert">{s.hub.error}</small>{/if}
              {#if page.description}<p>{page.description}</p>{/if}

              {#if local && !s.result}<button
                  class="local"
                  onclick={() => local && read(local)}
                >
                  <BookOpen size={16} />Abrir título coincidente · {local.kind.toUpperCase()}
                </button>{/if}
              <div class="files">
                {#each files as file}
                  <button
                    class="solid"
                    title={file.href}
                    onclick={() =>
                      visit(file.href, file.title, false, file.type)}
                  >
                    <Download size={16} />{file.type === "Descarga"
                      ? file.title
                      : file.type}{#if s.direct || file.host !== new URL(page.address).hostname}
                      · {file.host}{/if}
                  </button>
                {:else}<p>Sin formatos disponibles en esta ficha.</p>{/each}
              </div>
            </div>
          </div>
        {:else}
          <p>
            {s.direct
              ? "No se encontraron enlaces compatibles."
              : "No encontramos libros. Prueba con otro título o autor."}
          </p>
        {/if}
      {:else if s.source === "OPDS"}
        <h2>Catálogos disponibles</h2>
        <div class="authors">
          {#each presets as feed}<button onclick={() => search(feed.url)}>
              <BookOpen size={16} />{feed.name}
            </button>{/each}
        </div>
        {#each feeds as feed}
          <div class="queueStrip">
            <button onclick={() => search(feed)}>{feed.slice(8)}</button><button
              onclick={() => saveFeeds(feeds.filter((f) => f !== feed))}
            >
              Quitar fuente
            </button>
          </div>
        {/each}
        <p>
          Abre una fuente pública OPDS 1.x (Atom) o 2.0 (JSON). Puedes guardar
          hasta 20 direcciones sin parámetros en tu perfil.
        </p>
      {:else if s.source === "Gutenberg"}
        <div class="catalogRow">
          <h2>Project Gutenberg</h2>
          <button onclick={() => search("l.es")}>
            En español <ArrowUpRight size={16} />
          </button>
        </div>
        <div class="authors">
          {#each ["Cervantes", "Jane Austen", "Charles Dickens", "Frankenstein", "Edgar Allan Poe", "Dante Alighieri"] as term}<button
              onclick={() => search(term)}
            >
              {term}
            </button>{/each}
        </div>
      {:else if !s.direct}
        <div class="catalogRow">
          <h2>Explora por género</h2>
          <button
            onclick={() => {
              s.query = "";
              visit(catalog, "Novedades", true);
            }}
          >
            Novedades <ArrowUpRight size={16} />
          </button>
        </div>
        <div class="genres">
          {#each genres as [label, slug, Icon]}
            <button
              onclick={() => {
                s.query = "";
                visit(catalog + "genero/" + slug + "/", label, true);
              }}
            >
              <Icon size={22} strokeWidth={1.5} />{label}
            </button>
          {/each}
        </div>
        <h2>Autores para empezar</h2>
        <div class="authors">
          {#each authors as author}<button onclick={() => search(author)}>
              {author}
            </button>{/each}
        </div>
      {:else if !s.result}
        <p>
          Pega el enlace público de una ficha o un archivo EPUB, PDF, CBZ, CBR,
          CB7 o CBT. Si es un archivo, se descargará al abrirlo.
        </p>
      {/if}
      {#if s.target && !s.result}<button
          class="external"
          onclick={() => s.browser()}
        >
          <ExternalLink size={15} />Abrir en el navegador
        </button>{/if}
    {/if}
    <small class="foot">
      {s.direct
        ? "Se consultará el sitio del enlace."
        : s.source === "OPDS"
          ? "Cada consulta se envía al catálogo elegido."
          : "Las consultas se envían a " + s.source + "."} Descarga solo obras autorizadas.
      Máximo 256 MiB por archivo.
    </small>
  {/if}
</div>

<style>
  .mast,
  .sources,
  .catalogRow,
  .queueStrip {
    flex-wrap: wrap;
  }
  .mast h1 {
    margin-right: auto;
  }
  .queueStrip {
    display: flex;
    align-items: center;
    justify-content: space-between;
    background: var(--tint);
    border-radius: 16px;
  }
  .queueStrip button:first-child {
    flex: 1;
    justify-content: flex-start;
    overflow-wrap: anywhere;
  }
  .deskButton {
    border: 1px solid var(--hair);
  }
  @container (max-width:950px) {
    .sources {
      order: 3;
      width: 100%;
      justify-content: space-around;
    }
    .sources button {
      padding: 9px 7px;
    }
  }

  .discover {
    max-width: 1400px;
    margin: auto;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 20px;
    padding: 10px 0 24px;
    container-type: inline-size;
    overflow-wrap: anywhere;
  }
  .mast,
  .sources,
  .catalogRow,
  .feedback,
  .authors,
  .files,
  .pages,
  form,
  button {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .mast,
  .catalogRow,
  .feedback {
    justify-content: space-between;
  }
  .discover h1,
  .discover h2,
  p {
    margin: 0;
  }
  .discover h1 {
    font: normal 32px/1.15 Georgia;
    letter-spacing: -0.04em;
  }
  .discover h2 {
    font: normal 23px/1.2 Georgia;
    letter-spacing: -0.025em;
  }
  button {
    border-radius: 12px;
    padding: 10px 13px;
    font-size: 13px;
    font-weight: 550;
    background: transparent;
    color: inherit;
    justify-content: center;
    min-width: 0;
  }
  button:hover {
    background: var(--tint);
  }
  .sources,
  .feedback,
  .hit,
  .genres button,
  .detail,
  .pages button,
  .authors button {
    border: 1px solid var(--hair);
    background: var(--surface);
  }
  .sources {
    border-radius: 16px;
    padding: 4px;
    gap: 3px;
  }
  button[aria-pressed="true"],
  button.solid {
    background: var(--ink);
    color: var(--bg);
  }
  .solid:hover {
    background: color-mix(in srgb, var(--ink) 85%, var(--bg));
  }
  .hero {
    position: relative;
    overflow: hidden;
    padding: 32px;
    border-radius: 24px;
    background:
      radial-gradient(
        circle at 84% 60%,
        color-mix(in srgb, var(--accent) 23%, transparent),
        transparent 40%
      ),
      var(--surface);
    border: 1px solid var(--hair);
  }
  .inner {
    width: 62%;
  }
  .compact {
    padding: 13px;
    border-radius: 18px;
  }
  .compact .inner {
    width: 100%;
  }
  .eyebrow {
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.16em;
    color: var(--accent);
  }
  .hero h2 {
    font-size: clamp(31px, 5cqw, 54px);
    margin: 8px 0 24px;
    letter-spacing: -0.045em;
  }
  form {
    background: var(--bg);
    border: 1px solid var(--hair);
    border-radius: 16px;
    padding: 5px;
  }
  form:focus-within {
    border-color: var(--accent);
  }
  .discover form input {
    border: none;
    outline: none;
    box-shadow: none;
    min-width: 0;
    width: 0;
    height: 44px;
    flex: 1;
    background: transparent;
    color: inherit;
    margin: 0;
    padding: 9px 12px;
    font-size: 15px;
  }
  form button {
    padding: 13px 22px;
  }
  .art {
    position: absolute;
    right: 1%;
    bottom: -16%;
    width: 28%;
    height: 105%;
    display: flex;
    align-items: flex-end;
    justify-content: center;
    transform: rotate(-10deg);
    pointer-events: none;
  }
  .art div {
    width: 44%;
    height: 90%;
    margin-left: -17%;
    background: #314c49;
    box-shadow:
      -8px 10px 24px #140f0945,
      inset 4px 0 3px #ffffff22;
    position: relative;
    border-radius: 5px 11px 7px 4px;
    color: #f5d5a1;
    outline: 1px solid #f5d5a177;
    outline-offset: -10px;
    display: grid;
    place-items: center;
  }
  .art div:first-child {
    transform: rotate(-9deg) translateY(13%);
    background: #854a35;
  }
  .art div:last-child {
    transform: rotate(18deg) translateY(9%);
    background: #39354d;
  }
  .art div:before {
    content: "";
    position: absolute;
    inset: 0 auto 0 6px;
    width: 1px;
    background: #0003;
  }
  .art :global(svg) {
    width: 46%;
    height: auto;
  }
  .genres,
  .catalogGrid {
    display: grid;
    gap: 12px;
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
  .genres button {
    border-radius: 16px;
    justify-content: flex-start;
    gap: 14px;
    min-height: 72px;
    font-size: 14px;
    padding: 16px;
    text-align: left;
  }
  .genres :global(svg) {
    color: var(--accent);
    flex: none;
  }
  .genres button:hover,
  .authors button:hover,
  .hit:hover,
  .pages button:hover {
    border-color: var(--accent);
    background: var(--tint);
  }
  .authors,
  .files,
  .pages {
    flex-wrap: wrap;
  }
  .authors button {
    border-radius: 30px;
    padding-inline: 16px;
  }
  small {
    display: block;
    font-size: 13px;
    line-height: 1.5;
    color: color-mix(in srgb, var(--ink) 73%, var(--bg));
  }
  .foot {
    border-top: 1px solid var(--hair);
    padding-top: 16px;
    font-size: 12px;
  }
  .catalogRow {
    flex-wrap: wrap;
  }
  .catalogRow h2 {
    min-width: 0;
  }
  .catalogGrid {
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 255px), 1fr));
  }
  .hit {
    justify-content: start;
    padding: 14px;
    text-align: left;
    gap: 16px;
    border-radius: 16px;
  }
  .hit strong {
    font: normal 18px/1.15 Georgia;
    display: -webkit-box;
    line-clamp: 3;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
    margin-bottom: 6px;
  }
  em {
    font-style: normal;
    font-size: 11px;
    display: block;
    margin-top: 6px;
    color: var(--accent);
  }
  .jacket {
    display: grid;
    place-items: center;
    position: relative;
    width: 76px;
    flex: none;
    aspect-ratio: 2/3;
    background: var(--tint);
    color: var(--accent);
    box-shadow: 0 5px 10px #0002;
    border-radius: 4px 9px 9px 4px;
    overflow: hidden;
  }
  .jacket img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .detail {
    display: grid;
    grid-template-columns: clamp(115px, 21%, 240px) minmax(0, 1fr);
    gap: clamp(16px, 3cqw, 38px);
    padding: clamp(16px, 3cqw, 36px);
    border-radius: 22px;
  }
  .detail .jacket {
    width: 100%;
  }
  .detail h2 {
    font-size: clamp(25px, 3.4cqw, 38px);
    margin: 8px 0 12px;
  }
  .detail p,
  p {
    line-height: 1.65;
    font-size: 15px;
  }
  .detail p,
  .files,
  .local {
    margin-top: 18px;
  }
  .local,
  .feedback button:not(.solid) {
    background: var(--tint);
  }
  .external {
    justify-self: start;
    color: var(--accent);
  }
  .feedback {
    padding: 20px;
    border-radius: 17px;
    gap: 16px;
    flex-wrap: wrap;
  }
  .feedback div {
    flex: 1;
    min-width: 120px;
  }
  .pages {
    justify-content: center;
  }
  @container (max-width:720px) {
    .genres {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .hero:not(.compact) {
      padding: 21px;
    }
    .art {
      height: 87%;
    }
    .inner {
      width: 63%;
    }
    .sources button,
    form button {
      padding: 10px;
    }
    .catalogGrid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .hit {
      padding: 10px;
      gap: 10px;
    }
    .hit .jacket {
      width: 56px;
    }
    .hit strong {
      font-size: 16px;
    }
  }
  @container (max-width:495px) {
    .mast,
    .catalogRow {
      flex-wrap: wrap;
    }
    .art {
      display: none;
    }
    .inner {
      width: 100%;
    }
    .catalogGrid {
      grid-template-columns: 1fr;
    }
    .genres button {
      gap: 8px;
      font-size: 13px;
      padding: 10px;
    }
    .detail {
      grid-template-columns: 1fr;
    }
    .detail .jacket {
      width: 110px;
    }
    .sources {
      max-width: 100%;
    }
  }
</style>
