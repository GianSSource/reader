<script lang="ts">
  import { series, identity, type Tome } from "./manga";
  import { picture } from "./cache";
  import type { Info } from "./catalog";
  import {
    BookOpen,
    LayoutGrid,
    GalleryHorizontal,
    Rows3,
    ChevronRight,
    ChevronLeft,
  } from "lucide-svelte";
  import type { Snippet } from "svelte";
  let {
    books,
    info,
    read,
    details,
    actions,
  }: {
    books: Tome[];
    info: Record<number, Info>;
    read: (b: Tome) => void;
    details: (b: Tome) => void;
    actions: Snippet;
  } = $props();
  let layout = $state(localStorage.mangaShelf || "Editorial"),
    index = $state(0),
    selected = $state("");
  const groups = $derived(series(books, info)),
    active = $derived(groups[index % groups.length]),
    group = $derived(groups.find((g) => g.title === selected));
  const choices = [
    ["Editorial", GalleryHorizontal],
    ["Portadas", LayoutGrid],
    ["Series", Rows3],
  ] as const;
  function resume(items: Tome[]) {
    return (
      items.find((b) => b.total && b.pos + 1 < b.total) ||
      items.find((b) => !b.total) ||
      items[0]
    );
  }
  const hero = $derived(active && resume(active.items));
  const volume = (b: Tome) =>
    info[b.id]?.volume || identity(b.title).volume || "1";
  const pct = (b: Tome) =>
    b.total ? (b.pos + 1 >= b.total ? 100 : Math.min(99, Math.round((100 * (b.pos + 1)) / b.total))) : 0;
  const cards = $derived(
    groups.map((g) => ({
      g,
      b: resume(g.items),
      count: g.items.filter((t) => pct(t) === 100).length,
    })),
  );
</script>

{#snippet jacket(b: Tome)}
  {#if info[b.id]?.cover}<img
      {@attach picture(info[b.id].cover)}
      alt=""
    />{:else}<span class="missing"><BookOpen />{b.title}</span>{/if}
{/snippet}
<div class="mangaShelf">
  <div class="mHead">
    <h1>Manga</h1>
    <div class="switches">
      {#each choices as [label, Icon]}<button
          aria-pressed={layout === label && !group}
          onclick={() => {
            layout = localStorage.mangaShelf = label;
            selected = "";
          }}
        >
          <Icon size={15} />{label}
        </button>{/each}
    </div>
    {@render actions()}
  </div>
  {#if !groups.length}<div class="empty">
      <BookOpen size={36} />
      <h2>Tu colección de manga</h2>
      <p>Usa + para importar CBZ, CBR, CB7, CBT o una carpeta de imágenes.</p>
    </div>
  {:else if group}
    <button class="back" onclick={() => (selected = "")}>
      <ChevronLeft size={17} />Todas las series
    </button>
    <h2>{group.title}</h2>
    <div class="tiles">
      {#each group.items as b (b.id)}
        <div data-book={b.id}>
          <button class="coverArt" onclick={() => read(b)}>
            {@render jacket(b)}
          </button>
          <button class="name" onclick={() => details(b)}>
            Tomo {volume(b)}
          </button><small>
            {b.kind.toUpperCase()} · {pct(b) === 100
              ? "Leído"
              : pct(b)
                ? pct(b) + " %"
                : "Sin leer"}
          </small>
        </div>
      {/each}
    </div>
  {:else}
    {#if layout === "Editorial" && hero}
      <div class="hero" data-book={hero.id}>
        <div class="wash">{@render jacket(hero)}</div>
        <div class="copy">
          <small>
            {pct(hero) > 0 && pct(hero) < 100
              ? "Continuar leyendo"
              : "Selección de tu biblioteca"}
          </small>
          <h2>{active.title}</h2>
          <p>
            Tomo {volume(hero)} &nbsp; · &nbsp; {hero.kind.toUpperCase()}{hero.total
              ? "　 /　 Página " + (hero.pos + 1) + " de " + hero.total
              : ""}
          </p>
          <div class="action">
            <button onclick={() => read(hero)}>
              <BookOpen size={16} />{pct(hero) ? "Retomar" : "Leer ahora"}
            </button>
            <button onclick={() => (selected = active.title)}>Ver tomos</button>
          </div>
        </div>
        <button
          class="poster"
          aria-label="Abrir portada"
          onclick={() => read(hero)}
        >
          {@render jacket(hero)}
        </button>
        <div class="cycle">
          <button
            aria-label="Serie anterior"
            onclick={() =>
              (index = (index + groups.length - 1) % groups.length)}
          >
            <ChevronLeft />
          </button><button
            aria-label="Serie siguiente"
            onclick={() => (index = (index + 1) % groups.length)}
          >
            <ChevronRight />
          </button>
        </div>
      </div>
    {/if}
    <div class="sub">
      <h2>{layout === "Series" ? "Seguimiento" : "Mis series"}</h2>
      <small>{groups.length} series</small>
    </div>
    <div
      class={{
        rowsM: layout === "Series",
        tiles: layout !== "Series",
        wall: layout === "Portadas",
      }}
    >
      {#each cards as { g, b, count } (g.title)}
        <div class="entry" data-book={b.id}>
          <button
            class="coverArt"
            aria-label={"Tomos de " + g.title}
            onclick={() => (selected = g.title)}
          >
            {@render jacket(b)}<em>{b.kind.toUpperCase()}</em>
          </button>
          <div>
            <button class="name" onclick={() => (selected = g.title)}>
              {g.title}
            </button>
            <small>
              {g.items.length === 1
                ? "Tomo " + volume(b)
                : g.items.length + " tomos"}{info[b.id]?.author
                ? " · " + info[b.id].author
                : ""}
            </small>
          </div>
          {#if layout === "Series"}<div class="meter">
              <small>{count} de {g.items.length} leídos</small><progress
                value={count}
                max={g.items.length}
              ></progress>
            </div>
            <button class="go" onclick={() => read(b)}>
              Leer tomo {volume(b)}<ChevronRight size={16} />
            </button>{/if}
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .mangaShelf {
    max-width: 1500px;
    margin: auto;
    padding: 6px 0 36px;
    color: var(--ink);
  }
  .mHead,
  .sub,
  .action,
  .switches,
  .cycle,
  .go,
  .back {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .mHead,
  .sub {
    justify-content: space-between;
    margin-bottom: 20px;
  }
  h1,
  h2 {
    font: normal 31px Georgia;
    margin: 0;
    letter-spacing: -0.03em;
  }
  h2 {
    font-size: 25px;
  }
  button {
    background: transparent;
    color: inherit;
    border: 0;
    padding: 0;
  }
  .switches,
  .go,
  .back {
    border: 1px solid var(--line);
    padding: 4px;
    border-radius: 14px;
    gap: 2px;
    background: var(--panel);
  }
  .switches button,
  .go,
  .back,
  .action button {
    border-radius: 10px;
    padding: 10px 14px;
    gap: 8px;
    font-size: 13px;
  }
  .switches button[aria-pressed="true"],
  .go:hover,
  .back:hover {
    background: var(--ink);
    color: var(--bg);
  }
  .hero {
    isolation: isolate;
    display: flex;
    position: relative;
    align-items: center;
    overflow: hidden;
    background: #171412;
    color: #fff6ec;
    border-radius: 22px;
    height: clamp(245px, 32vh, 385px);
    margin-bottom: 26px;
  }
  .wash,
  .wash:after {
    position: absolute;
    inset: 0;
    z-index: -1;
  }
  .wash:after {
    content: "";
    background:
      linear-gradient(90deg, #110f0dfc 4%, #180e0abf 38%, #190b0440 85%),
      linear-gradient(0deg, #160b0677, transparent);
    z-index: 1;
  }
  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .wash img {
    object-position: center 33%;
    filter: blur(3px);
    transform: scale(1.05);
  }
  .copy {
    width: 54%;
    padding-left: 5%;
    z-index: 1;
  }
  .copy h2 {
    font-size: clamp(35px, 4.5vw, 76px);
    line-height: 1;
    margin-top: 12px;
    text-wrap: balance;
    display: -webkit-box;
    line-clamp: 2;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .copy small,
  .sub small,
  em {
    letter-spacing: 0.14em;
    font: 600 11px system-ui;
    text-transform: uppercase;
  }
  .copy small {
    color: #f3c290;
  }
  .copy p {
    font-size: 14px;
    margin: 13px 0 22px;
  }
  .action button {
    background: #ffffff20;
    color: #fff;
    border: 1px solid #ffffff35;
  }
  .action button:first-child {
    background: #faebda;
    color: #201813;
    font-weight: 600;
  }
  .poster {
    height: 81%;
    width: 29%;
    display: block;
    transform: rotate(5deg);
    position: absolute;
    right: 12%;
  }
  .poster img {
    object-fit: contain;
    filter: drop-shadow(0 12px 14px #13060588);
  }
  .cycle {
    position: absolute;
    right: 16px;
    bottom: 16px;
    gap: 5px;
  }
  .cycle button {
    background: #130b07aa;
    color: white;
    padding: 7px;
    border-radius: 50%;
  }
  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(210px, 100%), 1fr));
    gap: 24px 18px;
  }
  .tiles.wall {
    grid-template-columns: repeat(auto-fill, minmax(min(255px, 100%), 1fr));
  }
  .tiles > div {
    min-width: 0;
  }
  .coverArt {
    display: block;
    aspect-ratio: 0.82;
    width: 100%;
    position: relative;
    overflow: hidden;
    border-radius: 12px;
    background: var(--panel);
    box-shadow: 0 6px 16px #14090418;
  }
  .coverArt img {
    object-fit: cover;
    background: #171310;
  }
  .coverArt em {
    position: absolute;
    left: 10px;
    bottom: 10px;
    background: #100c09d9;
    color: white;
    font-size: 10px;
    padding: 5px 8px;
    border-radius: 6px;
  }
  .missing {
    display: grid;
    place-content: center;
    gap: 10px;
    height: 100%;
    padding: 12px;
  }
  .name {
    font: normal 21px Georgia;
    margin: 12px 0 5px;
    display: block;
    max-width: 100%;
    text-align: left;
    white-space: nowrap;
    text-overflow: ellipsis;
    overflow: hidden;
  }
  .name:hover {
    color: var(--accent);
  }
  .entry small,
  .tiles small,
  .sub small {
    opacity: 0.72;
  }
  .entry small,
  .tiles small {
    font-size: 13px;
  }
  .entry {
    content-visibility: auto;
    contain-intrinsic-size: auto 310px;
  }
  .rowsM .entry {
    contain-intrinsic-size: auto 130px;
  }
  .rowsM {
    display: grid;
    gap: 12px;
  }
  .rowsM .entry {
    display: grid;
    grid-template-columns: 86px minmax(0, 1fr) 21% auto;
    align-items: center;
    gap: 22px;
    border-radius: 18px;
    padding: 12px 20px 12px 12px;
    background: var(--panel);
    border: 1px solid var(--line);
  }
  .rowsM .name {
    margin: 0 0 6px;
    font-size: 24px;
  }
  .rowsM em {
    display: none;
  }
  .meter progress {
    display: block;
    width: 100%;
    height: 5px;
    margin-top: 8px;
    accent-color: var(--accent);
  }
  .back,
  h2 + .tiles {
    margin: 18px 0;
  }
  @media (max-width: 900px) {
    .switches button,
    .go,
    .action button {
      padding: 8px;
    }
    .rowsM .entry {
      gap: 10px;
      grid-template-columns: 65px minmax(0, 1fr) auto;
    }
    .meter {
      display: none;
    }
    .poster {
      right: 7%;
    }
    .tiles {
      grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .coverArt img {
      transition: transform 0.28s;
    }
    .coverArt:hover img {
      transform: scale(1.04);
    }
  }
</style>
