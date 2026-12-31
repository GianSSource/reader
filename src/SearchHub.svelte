<script lang="ts">
  import { Star, Heart, Search, BookOpen, X } from "lucide-svelte";
  import { primary, type Hub, type Match } from "./hub.svelte";
  import { norm, titleOf, type Item, type Details } from "./smart";
  let {
    books,
    info,
    read,
    hub,
    feeds,
    open,
  }: {
    books: Item[];
    info: Details;
    read: (b: Item) => void;
    hub: Hub;
    feeds: string[];
    open: (m: Match) => void;
  } = $props();
  const suggestions = $derived.by(() => {
    if (hub.batches.length || hub.showList) return [];
    const liked = new Set<string>();
    for (const b of books) {
      const d = info[b.id];
      if (!d || !(b.fav || Number(d.rating) >= 4)) continue;
      if (d.author) liked.add("a" + norm(d.author));
      if (d.category) liked.add("c" + norm(d.category));
    }
    if (!liked.size) return [];
    return books
      .flatMap((b) => {
        const d = info[b.id];
        if (!d || b.pos || b.fav || Number(d.rating) > 0 || b.seconds)
          return [];
        const author = d.author && liked.has("a" + norm(d.author));
        const category = d.category && liked.has("c" + norm(d.category));
        return author || category
          ? [
              {
                book: b,
                reason: author ? d.author : d.category,
                score: (author ? 2 : 0) + (category ? 1 : 0),
              },
            ]
          : [];
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 4);
  });
  const names = $derived(
    [...primary, ...feeds].sort(
      (a, b) =>
        Number(hub.favorites.includes(b)) - Number(hub.favorites.includes(a)),
    ),
  );
  const short = (f: string) => f.replace(/^https:\/\//, "");
  function select(f: string) {
    hub.selected = hub.selected.includes(f)
      ? hub.selected.filter((x) => x !== f)
      : [...hub.selected, f];
  }
</script>

<section aria-label="Búsqueda conjunta">
  <div class="heading">
    <h2>{hub.showList ? "Lista de deseos" : "Búsqueda conjunta"}</h2>
    <button
      aria-pressed={hub.showList}
      onclick={() => (hub.showList = !hub.showList)}
    >
      <Heart size={16} />{hub.showList ? "Volver a buscar" : "Mis deseos"} · {hub
        .wishes.length}
    </button>
  </div>
  {#if hub.error}<p role="alert">{hub.error}</p>{/if}
  {#if hub.showList}
    {#each hub.wishes as w}
      <article>
        <div>
          <strong>{w.title}</strong><small>
            {[w.author, w.language, w.edition].filter(Boolean).join(" · ")}
          </small>
        </div>
        <button
          onclick={() => {
            hub.term = w.title;
            hub.showList = false;
          }}
        >
          <Search size={16} />Buscar título
        </button>
        <button
          aria-label={"Quitar de deseos " + w.title}
          onclick={() => hub.wish(w)}
        >
          <X size={16} />
        </button>
      </article>
    {:else}<p>Guarda una obra desde su ficha para encontrarla aquí.</p>{/each}
  {:else}
    <form
      onsubmit={(e) => {
        e.preventDefault();
        void hub.run(hub.term);
      }}
    >
      <input
        aria-label="Buscar en varias fuentes"
        placeholder="Título o autor…"
        maxlength="180"
        bind:value={hub.term}
        disabled={hub.busy}
      />
      <button
        class="go"
        disabled={hub.busy || !hub.selected.length || !hub.term.trim()}
      >
        <Search size={16} />Buscar
      </button>
    </form>
    <p>
      Se consultarán solo las fuentes seleccionadas · {hub.selected.length} de 4.
      La estrella fija tus favoritas al principio.
    </p>
    <div class="hubOptions">
      {#each names as name (name)}
        <div>
          <button
            disabled={hub.busy ||
              (!hub.selected.includes(name) && hub.selected.length >= 4)}
            aria-pressed={hub.selected.includes(name)}
            onclick={() => select(name)}
          >
            {short(name)}
          </button>
          <button
            aria-label={"Favorita " + short(name)}
            aria-pressed={hub.favorites.includes(name)}
            onclick={() => hub.star(name)}
          >
            <Star
              size={16}
              fill={hub.favorites.includes(name) ? "currentColor" : "none"}
            />
          </button>
        </div>
      {/each}
    </div>
    <div class="statuses" role="status">
      {#each hub.batches as b}<small>
          {short(b.source)} · {b.status}
          {#if b.running}<button
              aria-label={"Cancelar " + short(b.source)}
              onclick={() => hub.cancel(b)}
            >
              <X size={15} />
            </button>{/if}
        </small>{/each}
    </div>
    {#if suggestions.length}
      <h2>Para ti · En tu biblioteca</h2>
      <p>
        Sin empezar, de autores o categorías de tus favoritos y libros con
        cuatro o cinco estrellas.
      </p>
      <div class="hubOptions">
        {#each suggestions as rec}
          <button onclick={() => read(rec.book)}>
            <BookOpen size={16} />{titleOf(rec.book, info)} · {rec.reason}
          </button>
        {/each}
      </div>
    {/if}
    {#each hub.groups as group}
      <article>
        {#if group[0].hit.cover}<img
            loading="lazy"
            decoding="async"
            referrerpolicy="no-referrer"
            alt=""
            src={group[0].hit.cover}
            onerror={(e) => ((e.currentTarget as HTMLImageElement).hidden = true)}
          />{:else}<BookOpen size={20} />{/if}
        <div>
          <strong>{group[0].hit.title}</strong><small>
            {group[0].hit.author || group[0].hit.host}
          </small>
        </div>
        <div class="hubOptions editions">
          {#each group as m, i}
            <button class="edition" onclick={() => open(m)}>
              {[
                short(m.source),
                m.hit.language,
                m.hit.edition,
                m.files?.map((f) => f.type).join(" / "),
              ]
                .filter(Boolean)
                .join(" · ")}{group.length > 1 ? " · " + (i + 1) : ""}
            </button>
          {/each}
        </div>
      </article>
    {:else}{#if hub.batches.length && !hub.busy}<p>
          Sin coincidencias. Prueba otro título o cambia de fuentes.
        </p>{/if}{/each}
  {/if}
</section>

<style>
  section {
    display: grid;
    gap: 14px;
    min-width: 0;
    overflow-wrap: anywhere;
    grid-template-columns: minmax(0, 1fr);
  }
  .heading,
  article,
  form,
  .hubOptions,
  .hubOptions div,
  .statuses,
  button,
  small {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }
  .heading {
    justify-content: space-between;
  }
  h2 {
    font: normal 26px Georgia;
    letter-spacing: -0.03em;
    margin: 0;
  }
  article,
  form,
  .hubOptions div {
    background: var(--surface);
    border: 1px solid var(--hair);
    border-radius: 18px;
    padding: 18px;
  }
  form,
  .hubOptions div {
    padding: 5px;
    gap: 4px;
  }
  article > div,
  input {
    flex: 1;
    min-width: 0;
  }
  input {
    background: transparent;
    padding: 12px;
    color: inherit;
    border: none;
    font: inherit;
  }
  button {
    font-size: 13px;
    font-weight: 550;
    padding: 10px 13px;
    border-radius: 13px;
    color: inherit;
    background: var(--tint);
    max-width: 100%;
    justify-content: center;
  }
  button:hover {
    box-shadow: inset 0 0 0 1px var(--ink);
  }
  button[aria-pressed="true"],
  .go {
    background: var(--ink);
    color: var(--bg);
  }
  button:disabled {
    opacity: 0.55;
  }
  p,
  small {
    font-size: 13px;
    margin: 0;
    line-height: 1.6;
    color: color-mix(in srgb, var(--ink) 78%, var(--bg));
  }
  strong {
    font: normal 20px Georgia;
  }
  article {
    padding: 12px 16px;
    gap: 15px;
  }
  article img {
    width: 40px;
    height: 56px;
    object-fit: cover;
    border-radius: 5px;
  }
  article > div.editions {
    flex: 0 1 auto;
    max-width: 45%;
    justify-content: flex-end;
  }
  .hubOptions div {
    max-width: 100%;
  }
  .hubOptions button[aria-pressed="true"] :global(svg) {
    color: var(--bg);
  }
  @container (max-width:560px) {
    article > div.editions {
      flex-basis: 100%;
      max-width: 100%;
      justify-content: flex-start;
    }
  }
  .edition {
    text-align: left;
  }
</style>
