<script lang="ts">
  import { bookWheel } from "./bookWheel";
  import { picture, resolveCover } from "./cache";
  import {
    Info as InfoIcon,
    ArrowLeft,
    ArrowRight,
    Heart,
    Pencil,
    Trash2,
    BookOpen,
    ChevronLeft,
    ChevronRight,
  } from "lucide-svelte";
  import type { Info } from "./catalog";
  type Book = {
    id: number;
    title: string;
    kind: string;
    pos: number;
    total: number;
    fav: boolean;
    seconds?: number;
    notes?: number;
  };
  type Details = Info & { category?: string; collections?: string[] };
  let {
    books,
    info,
    busy,
    cinema,
    show,
    flow3d,
    read,
    edit,
    remove,
    favorite,
  }: {
    books: Book[];
    info: Record<number, Details>;
    busy: boolean;
    cinema: boolean;
    show: (b: Book) => void;
    flow3d: boolean;
    read: (b: Book) => void;
    edit: (b: Book) => void;
    remove: (b: Book) => void;
    favorite: (b: Book) => void;
  } = $props();
  let selected = $state(Number(sessionStorage.folioSelection || -1)),
    width = $state(900);
  const title = (b: Book) => info[b.id]?.title || b.title;
  let index = $derived(
    Math.max(
      0,
      books.findIndex((b) => b.id === selected),
    ),
  );
  let current = $derived(books[index]),
    details = $derived(info[current.id]);
  const pct = $derived(
    current.total ? Math.round((100 * (current.pos + 1)) / current.total) : 0,
  );
  const palette = [
    "#314957",
    "#81473d",
    "#5e4937",
    "#385c51",
    "#423c54",
    "#7d6340",
    "#30313b",
    "#31507b",
    "#762e2e",
  ];
  let direction = $state(0);
  const exhibitWheel = bookWheel(() => !busy && books.length > 1, turn);
  export function currentId() { return current.id; }
  export function restoreSelection(id: number) { selected = id; }
  function choose(b: Book, delta: number) {
    direction = Math.sign(delta);
    selected = b.id;
    sessionStorage.folioSelection = String(b.id);
  }
  function turn(delta: number) {
    choose(books[(index + delta + books.length) % books.length], delta);
  }
  function keys(e: KeyboardEvent) {
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLSelectElement ||
      e.target instanceof HTMLTextAreaElement ||
      document.querySelector("dialog[open]") ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey
    )
      return;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      turn(e.key === "ArrowLeft" ? -1 : 1);
    }
  }
  const count = $derived(
    Math.min(8, Math.max(2, Math.floor((width - 265) / 86))),
  );
  let neighbors = $derived.by(() => {
    const half = Math.min(count, Math.floor(books.length / 2));
    const end = Math.min(count, books.length - 1 - half);
    return Array.from({ length: half + end + 1 }, (_, i) => ({
      book: books[(index + i - half + books.length) % books.length],
      offset: i - half,
    }));
  });
  let startX = 0;
  let tone = $state("#768ba5");
  $effect(() => {
    const cover = details?.cover;
    tone = palette[current.id % palette.length];
    if (!cover) return;
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = c.height = 24;
      const ctx = c.getContext("2d")!;
      ctx.drawImage(img, 0, 0, 24, 24);
      const px = ctx.getImageData(0, 0, 24, 24).data;
      let r = 0,
        g = 0,
        b = 0,
        total = 0;
      for (let i = 0; i < px.length; i += 4) {
        const a = px[i],
          d = px[i + 1],
          e = px[i + 2],
          sat = Math.max(a, d, e) - Math.min(a, d, e);
        if (sat < 22 || px[i + 3] < 180) continue;
        const w = sat * sat;
        r += a * w;
        g += d * w;
        b += e * w;
        total += w;
      }
      if (total)
        tone =
          "rgb(" + [r, g, b].map((x) => Math.round(x / total)).join(" ") + ")";
    };
    void resolveCover(cover)
      .then((src) => {
        if (img.onload && src?.startsWith("data:image/")) img.src = src;
      })
      .catch(() => {});
    return () => {
      img.onload = null;
    };
  });
</script>

<svelte:window onkeydown={keys} />
{#snippet actions()}
  <div class="operations">
    <button disabled={busy} title="Ver ficha" aria-label="Ver ficha" onclick={()=>show(current)}><InfoIcon/></button>
    <button
      disabled={busy}
      title="Favorito"
      aria-label="Favorito"
      aria-pressed={current.fav}
      onclick={() => favorite(current)}
    >
      <Heart fill={current.fav ? "currentColor" : "none"} />
    </button>
    <button
      disabled={busy}
      title="Editar ficha"
      aria-label="Editar ficha"
      onclick={() => edit(current)}
    >
      <Pencil />
    </button>
    <button
      disabled={busy}
      title="Quitar de la biblioteca"
      aria-label="Quitar de la biblioteca"
      onclick={() => remove(current)}
    >
      <Trash2 />
    </button>
  </div>
{/snippet}
{#snippet shelfHeader()}
  <div class="film-top">
    <span>{current.kind.toUpperCase()} · {details?.category || "Biblioteca"}</span>
    {#if Number(details?.rating) > 0}<span>★ {details?.rating} / 5</span>{/if}
    {#if flow3d}<span>{index + 1} / {books.length}</span>{/if}
  </div>
{/snippet}
{#snippet cover()}
  <button
    class="volume"
    style:--base={palette[current.id % palette.length]}
    aria-label={"Abrir " + title(current)}
    disabled={busy}
    onclick={() => read(current)}
  >
    {#if details?.cover}<img
        alt={title(current)}
        {@attach picture(details.cover)}
      />
    {:else}<span class="placeholder">
        <small>F O L I O</small><b>{title(current)}</b><BookOpen />
      </span>{/if}
  </button>
{/snippet}
{#snippet arrows()}
  <button
    disabled={books.length < 2}
    aria-label="Libro anterior"
    onclick={() => turn(-1)}
  >
    {#if cinema}<ArrowLeft />{:else}<ChevronLeft />{/if}
  </button>
  <button
    disabled={books.length < 2}
    aria-label="Libro siguiente"
    onclick={() => turn(1)}
  >
    {#if cinema}<ArrowRight />{:else}<ChevronRight />{/if}
  </button>
{/snippet}
<div
  data-book={current.id}
  role="group"
  aria-label={flow3d ? "Cover Flow 3D" : cinema ? "Estantería" : "Galería de libros"}
  class={{ exhibit: true, cinema, flow3d }}
  style:--tone={tone}
  style:--direction={direction}
  {@attach exhibitWheel}
  bind:clientWidth={width}
  ontouchstart={(e) => (startX = e.touches[0].clientX)}
  ontouchend={(e) => {
    const dx = startX - e.changedTouches[0].clientX;
    if (Math.abs(dx) > 70) turn(dx > 0 ? 1 : -1);
  }}
>
  {#if flow3d}
    {@render shelfHeader()}
    <div class="flowTrack">
      {#each neighbors.filter(item => Math.abs(item.offset) <= 5) as item (item.book.id)}
        <button data-book={item.book.id} class={{ flowCover: true, front: item.offset === 0 }}
          aria-label={(item.offset ? "Seleccionar " : "Abrir ") + title(item.book)}
          title={title(item.book)} disabled={busy}
          style:--step={item.offset} style:--side={Math.sign(item.offset)}
          style:--depth={Math.abs(item.offset)}
          style:--base={palette[item.book.id % palette.length]}
          onclick={() => item.offset ? choose(item.book, item.offset) : read(item.book)}>
          {#if info[item.book.id]?.cover}
            <img {@attach picture(info[item.book.id].cover)} alt="" />
          {:else}
            <span><BookOpen size={28}/>{title(item.book)}</span>
          {/if}
        </button>
      {/each}
    </div>
    <div class="film-caption">
      <div class="arrows">{@render arrows()}</div>
      {#key current.id}
        <button class="film-title" disabled={busy} onclick={() => read(current)}>{title(current)}</button>
        <div class="director">{details?.author || current.kind}</div>
      {/key}
      <button class="play" disabled={busy} onclick={() => read(current)}>
        {current.total ? "Continuar · " + pct + " %" : "Empezar a leer"}
      </button>
    </div>
    <div class="film-bottom"><span>{[details?.series,details?.volume].filter(Boolean).join(" · ")}</span>{@render actions()}</div>
  {:else if cinema}
    {@render shelfHeader()}
    <div class="rack" style:--count={count}>
      {#each neighbors as item (item.book.id)}
        {#if item.offset === 0}
          <div class="projector">{@render cover()}</div>
        {:else}
          <button
            class="spine" data-book={item.book.id}
            title={title(item.book)}
            aria-label={"Seleccionar " + title(item.book)}
            style:--offset={item.offset}
            style:--sign={Math.sign(item.offset)}
            style:--base={palette[item.book.id % palette.length]}
            onclick={() => choose(item.book, item.offset)}
          >
            {#if info[item.book.id]?.cover}<img
                {@attach picture(info[item.book.id].cover)}
                alt=""
              />{/if}
            <span>{title(item.book)}</span><small>
              {item.book.kind.toUpperCase()}
            </small>
          </button>
        {/if}
      {/each}
    </div>
    <div class="film-caption">
      <div class="arrows">{@render arrows()}</div>
      {#key current.id}
        <button
          class="film-title"
          disabled={busy}
          title={title(current)}
          onclick={() => read(current)}
        >
          {title(current)}
        </button>
        <div class="director">
          {details?.author || details?.category || current.kind}
        </div>
      {/key}
      <button class="play" disabled={busy} onclick={() => read(current)}>
        {current.total ? "Continuar · " + pct + " %" : "Empezar a leer"}
      </button>
    </div>
    <div class="film-bottom">
      <span>{[details?.series, details?.volume].filter(Boolean).join(" · ")}</span>{@render actions()}
    </div>
  {:else}
    <div class="stage">
      <div class="folio-index">
        <span>{current.total ? "En lectura" : "Por descubrir"}</span>
        {#if Number(details?.rating) > 0}<span>★ {details?.rating} / 5</span>{/if}
        <div class="arrows">{@render arrows()}</div>
      </div>
      {#key current.id}
        <div class="legend">
          <div class="kicker">
            {details?.series
              ? [details.series, details.volume].filter(Boolean).join(" · ")
              : details?.category || current.kind.toUpperCase()}
          </div>
          <h2 title={title(current)} class={{ long: title(current).length > 25 }}>
            {title(current)}
          </h2>
          {#if details?.author}<p>{details.author}</p>{/if}
          {#if details?.summary}<div class="synopsis" title={details.summary}>
              {details.summary}
            </div>{/if}
          <button class="read-link" disabled={busy} onclick={() => read(current)}>
            {current.total ? "Continuar leyendo" : "Empezar a leer"}
          </button>
        </div>
      {/key}
      <div class="plinth">
        {#key current.id}{@render cover()}{/key}
      </div>
      <div class="steps">
        {#each books.slice(Math.floor(index / 5) * 5, Math.floor(index / 5) * 5 + 5) as b}
          <button
            data-book={b.id} aria-label={"Seleccionar " + title(b)}
            class={{ chosen: current.id === b.id }}
            onclick={() => choose(b, books.indexOf(b) - index)}
          ></button>
        {/each}
      </div>
    </div>
    <div class="facts">
      <div class="plate"><BookOpen /> Ficha del libro</div>
      <dl>
        {#if details?.publisher || details?.year}<dt>Edición</dt>
          <dd title={details.publisher}>
            {[details.publisher, details.year].filter(Boolean).join(" · ")}
          </dd>{/if}
        <dt>Colección</dt>
        <dd>{details?.collections?.join(" · ") || "Mi biblioteca"}</dd>
        <dt>Formato</dt>
        <dd>
          {current.kind.toUpperCase()}{current.total
            ? " · " +
              current.total +
              (current.kind === "epub" ? " capítulos" : " páginas")
            : ""}
        </dd>
        <dt>Progreso</dt>
        <dd>
          {current.total ? pct + " %" : "Sin abrir"}<progress
            aria-label="Progreso de lectura"
            value={pct}
            max="100"
          ></progress>
        </dd>
        <dt>Anotaciones</dt>
        <dd>{current.notes || 0}</dd>
      </dl>
      {@render actions()}
    </div>
  {/if}
</div>

<style>
  .exhibit {
    container-type: inline-size;
    position: relative;
    isolation: isolate;
    color: #fff;
    display: flex;
    flex: 1 0 auto;
    min-height: 400px;
    overflow: hidden;
    background: linear-gradient(142deg, var(--brand-glow, #cda78a) 0%, var(--brand-hover, #78513b) 40%, var(--brand, #492d22) 85%);
    box-shadow: 0 18px 45px -20px #18212b7a;
  }
  .exhibit button {
    padding: 0;
    border-radius: 0;
    justify-content: center;
    background: transparent;
    color: inherit;
  }
  .exhibit button:hover {
    color: var(--brand-highlight, #ffdfbe);
  }
  .exhibit button:focus-visible {
    outline: 2px solid #f4bd81;
    outline-offset: 3px;
  }
  .stage {
    position: relative;
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    padding: clamp(60px, 9vh, 92px) 0 clamp(50px, 8vh, 80px) 4%;
    background: linear-gradient(90deg, #38271e48, transparent 75%);
  }
  .folio-index,
  .steps {
    position: absolute;
    left: 5.3%;
    display: flex;
    align-items: center;
  }
  .folio-index {
    right: 5%;
    top: 4%;
    gap: 16px;
    font-size: 13px;
    font-weight: 600;
  }
  .arrows,
  .operations {
    display: flex;
    align-items: center;
    gap: 9px;
  }
  .arrows {
    margin-left: auto;
  }
  .stage .arrows button,
  .operations button {
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background: #ffffff14;
  }
  .stage .arrows button:hover,
  .operations button:hover {
    background: #ffffff2b;
  }
  .legend {
    position: relative;
    z-index: 1;
    width: 52%;
    overflow-wrap: anywhere;
  }
  .kicker,
  .director,
  .film-top,
  .film-bottom,
  .play {
    font-size: 11px;
    letter-spacing: 0.16em;
    text-transform: uppercase;
    font-weight: 600;
  }
  .kicker {
    margin-bottom: 17px;
    opacity: 0.84;
  }
  .legend h2 {
    font: 400 clamp(32px, 5.1cqi, 82px)/1.06 Georgia, serif;
    letter-spacing: -.045em;
    color: #fff;
    text-wrap: balance;
    margin: 0;
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 5;
    line-clamp: 5;
    overflow: hidden;
  }
  .legend h2.long {
    font-size: clamp(26px, 3.9cqi, 65px);
  }
  .legend p {
    font: 500 clamp(14px, 1.5cqi, 23px)/1.35 "Segoe UI";
    margin: 18px 0;
    max-width: 94%;
  }
  .exhibit .read-link {
    margin-top: clamp(12px, 3vh, 42px);
  }
  .plinth {
    position: absolute;
    inset: max(62px, 11%) 2% 7% 52%;
    display: grid;
    place-items: center;
    perspective: 1300px;
    z-index: 1;
  }
  .plinth:before {
    content: "";
    position: absolute;
    bottom: -2%;
    left: -12%;
    width: 120%;
    height: 9%;
    background: radial-gradient(ellipse, #18202999, transparent 69%);
    filter: blur(7px);
  }
  .exhibit .volume {
    position: relative;
    height: 100%;
    width: 100%;
    display: grid;
    place-items: center;
    min-height: 0;
    grid-template: minmax(0, 1fr) / minmax(0, 1fr);
    filter: drop-shadow(7px 18px 13px #151b254f);
    transition: transform calc(280ms * var(--micro-time));
  }
  .volume img {
    display: block;
    width: auto;
    height: auto;
    max-height: 100%;
    max-width: 100%;
    object-fit: contain;
    box-shadow:
      -4px 1px 0 #ffffff42,
      -7px 2px 0 #28303a55;
  }
  .placeholder {
    background:
      linear-gradient(90deg, #0002, transparent 7%, #fff1), var(--base);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    width: 90%;
    height: 90%;
    padding: 12% 8%;
    border: 1px solid #fff3;
    box-shadow:
      -6px 2px #12121670,
      inset 0 0 0 7px #fff1;
  }
  .placeholder b {
    font: normal clamp(16px, 2.4cqi, 38px)/1.13 Georgia;
    overflow: hidden;
    overflow-wrap: anywhere;
  }
  .steps {
    bottom: 5%;
  }
  .steps button {
    width: 22px;
    height: 26px;
  }
  .steps button:before {
    content: "";
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background: #ffffff85;
  }
  .steps button.chosen:before {
    background: white;
    width: 8px;
    height: 8px;
  }
  .facts {
    min-width: 0;
    width: 25%;
    background: #24191555;
    border-left: 1px solid #ffffff26;
    display: flex;
    flex-direction: column;
  }
  .plate {
    display: flex;
    align-items: center;
    gap: 12px;
    background: #ffffff13;
    font-weight: 500;
    padding: 0 14%;
    height: 17%;
    font-size: 14px;
  }
  .plate :global(svg) {
    width: 38px;
    height: 38px;
    border-radius: 50%;
    background: #24191544;
    padding: 9px;
    flex-shrink: 0;
  }
  dl {
    min-width: 0;
    margin: auto 16%;
    font-size: clamp(13px, 1.2cqi, 17px);
  }
  dt {
    color: #dde5ee;
    font-size: 0.86em;
    margin-bottom: 6px;
  }
  dd {
    margin: 0;
    font-weight: 600;
    overflow-wrap: anywhere;
  }
  dd + dt {
    margin-top: clamp(16px, 4vh, 45px);
  }
  dd progress {
    display: block;
    margin-top: 10px;
    height: 3px;
  }
  dd progress::-webkit-progress-value {
    background: var(--brand-highlight, #f4cd94);
  }
  .facts .operations {
    margin: 0 13% 11%;
    justify-content: space-between;
  }
  .cinema {
    background: radial-gradient(ellipse at 50% 45%, #302e2e, #1d1d1e 76%);
    flex-direction: column;
    justify-content: space-between;
  }
  .film-top,
  .film-bottom {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 14px 3%;
    font-size: 10px;
    color: #e6e2de;
  }
  .film-bottom {
    padding-block: 6px 10px;
  }
  .rack {
    position: relative;
    flex: 1;
    min-height: 185px;
    margin-block: 14px 8px;
    container-type: size;
    perspective: 1150px;
    --stride: calc((49cqi - var(--book) * 0.57) / (var(--count) + 0.4));
    --book: clamp(135px, 67cqh, 30cqi);
  }
  .projector,
  .exhibit .spine {
    position: absolute;
    top: 0;
    left: 50%;
    height: 100%;
    transition: transform 0.4s ease;
  }
  .projector {
    width: var(--book);
    transform: translateX(-50%);
    z-index: 2;
  }
  .projector .volume {
    transform: rotate(-5deg);
  }
  .projector .volume:hover {
    transform: rotate(calc(-5deg + 5deg * var(--micro-amount))) scale(calc(1 + .04 * var(--micro-amount)));
  }
  .exhibit .spine {
    width: calc(var(--stride) * 0.72);
    background: var(--base);
    overflow: hidden;
    box-shadow: 0 3px 9px #0007;
    transform: translateX(
      calc(
        -50% + var(--offset) * var(--stride) + var(--sign) * var(--book) * 0.57
      )
    );
    border-radius: 3px;
  }
  .spine img,
  .spine:after {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    opacity: 0.85;
  }
  .spine:after {
    content: "";
    opacity: 1;
    background:
      linear-gradient(
        90deg,
        #0005,
        #ffffff26 9%,
        transparent 23%,
        #0003 94%,
        #fff3
      ),
      linear-gradient(0deg, #0003, #0008 20% 80%, transparent);
  }
  .spine span,
  .spine small {
    position: absolute;
    z-index: 1;
    writing-mode: vertical-rl;
    white-space: nowrap;
    text-shadow: 0 1px 4px black;
  }
  .spine span {
    max-height: 72%;
    overflow: hidden;
    text-overflow: ellipsis;
    font: clamp(13px, 1.55cqi, 24px) Georgia;
    letter-spacing: 0.045em;
    top: 8%;
  }
  .spine small {
    bottom: 4%;
    font-size: 8px;
    letter-spacing: 0.12em;
  }
  .spine:hover {
    translate: 0 -8px;
    filter: brightness(1.26);
  }
  .film-caption {
    position: relative;
    text-align: center;
    display: grid;
    justify-items: center;
    gap: 7px;
    padding: 16px 12% 4px;
  }
  .film-caption .arrows {
    position: absolute;
    inset: 0 4%;
    justify-content: space-between;
    pointer-events: none;
  }
  .film-caption .arrows button {
    pointer-events: auto;
    width: 38px;
    height: 38px;
  }
  .exhibit .film-title {
    font: clamp(22px, 3cqi, 44px)/1.12 Georgia;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    overflow-wrap: anywhere;
  }
  .director {
    color: var(--brand-highlight, #f3cc93);
  }
  .exhibit .play, .exhibit .read-link {
    margin-block-end: 4px;
    background: var(--on-brand, #fff1d9);
    color: var(--brand-base, #38271e);
    padding: 11px 19px;
    border-radius: 24px;
    font: 600 13px "Segoe UI";
    letter-spacing: normal;
    text-transform: none;
  }
  .exhibit .play {margin-top: 5px}
  .exhibit :is(.play, .read-link):hover {background: white; color: var(--brand-base, #321f18)}
  .film-caption .arrows button, .operations button, .stage .arrows button {
    border-radius: 50%;
    background: #ffffff12;
    border: 1px solid #ffffff29;
  }
  .film-caption .arrows button:hover, .operations button[aria-pressed="true"] {
    color: var(--brand-highlight, #ffdbab);
    background: #ffffff23;
  }
  .film-top span, .film-bottom span, .director, .legend p {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .film-top span:first-child {margin-right:auto}
  .film-top span+span, .operations {flex:none}
  .film-top, .film-bottom {gap:12px}
  .film-top span:first-child, .kicker {color:var(--brand-highlight, #f4cd94)}
  .folio-index > span:first-child {
    font-size: 12px;
    padding: 6px 11px;
    background: #ffffff12;
    border-radius: 20px;
  }
  @container (max-width:710px) {
    .facts {
      width: 24%;
    }
    .plate {
      padding: 0 10%;
      font-size: 12px;
    }
    .plate :global(svg) {
      display: none;
    }
    .facts .operations {
      margin: 0 auto 15px;
      gap: 3px;
    }
    dl {
      margin: auto 10%;
    }
    .legend h2 {
      font-size: 30px;
    }
    .legend h2.long {
      font-size: 23px;
    }
    .folio-index {
      gap: 8px;
    }
    .film-caption {
      padding-inline: 15%;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .exhibit * {
      animation: none !important;
      transition: none !important;
    }
  }
  .spine img {
    mask-image: linear-gradient(
      #000 0%,
      #0003 9%,
      #0001 47%,
      #000b 75%,
      #000 100%
    );
    object-position: 22% center;
  }
  .exhibit .spine {
    clip-path: inset(0 round 3px);
  }
  .exhibit .volume img {
    height: 100%;
    width: auto;
    box-shadow: none;
    filter: drop-shadow(-3px 0 0 #ddd7c6) drop-shadow(-2px 1px 0 #14171b99);
  }
  @container (max-width:600px) {
    .facts {
      width: 26%;
    }
    .stage {
      padding-left: 4%;
    }
    .legend h2.long {
      font-size: 21px;
    }
    .legend h2 {
      font-size: 25px;
    }
    .legend p {
      font-size: 13px;
    }
    .exhibit .read-link {
      font-size: 12px;
    }
    .plinth {
      right: 0;
    }
    .stage .arrows {
      gap: 2px;
    }
    .folio-index {
      font-size: 11px;
      gap: 5px;
    }
    .operations button {
      width: 26px;
      height: 28px;
    }
    .film-title {
      max-width: 100%;
    }
  }

  .exhibit {
    border-radius: 20px;
    background: var(--brand-base, #321f18);
    box-shadow:
      0 24px 48px -22px #101827ab,
      inset 0 0 0 1px #ffffff29;
  }
  .exhibit::before {
    content: "";
    position: absolute;
    inset: 0;
    z-index: -1;
    background:
      radial-gradient(ellipse at 55% 40%,color-mix(in srgb,var(--tone) 63%,var(--gold, #e7cb9d)),transparent 59%),
      linear-gradient(120deg,var(--brand, #623d2c),var(--brand-base, #241915));
  }
  .exhibit.cinema::before {
    background: radial-gradient(ellipse at 50% 35%,color-mix(in srgb,var(--tone) 46%,#524a36),var(--brand-base, #241915) 73%,var(--brand-base, #241915));
  }
  .stage {
    background: linear-gradient(90deg, var(--brand-mid, #241915ef), var(--brand-soft, #241915c2) 32%,transparent 70%);
  }
  .facts {
    background: var(--brand-soft, #241915a3);
  }
  .plate :global(svg) {background:#ffffff17;color:var(--brand-highlight, #ffdbab)}
  .facts dd,
  .legend .kicker {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .synopsis {
    display: -webkit-box;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
    font: 14px/1.6 Georgia;
    color: #ffffffdf;
    margin-top: 20px;
    max-width: 32ch;
  }
  .plinth {
    perspective: 1100px;
  }
  .plinth:before {
    content: "";
    position: absolute;
    bottom: -5%;
    left: 7%;
    width: 90%;
    height: 9%;
    background: #090d1990;
    border-radius: 50%;
    filter: blur(12px);
  }
  .plinth .volume {
    transform: rotateY(-14deg) rotateZ(1deg);
  }
  .plinth .volume:hover {
    transform: rotateY(calc(-14deg + 11deg * var(--micro-amount))) rotateZ(calc(1deg - 1deg * var(--micro-amount))) translateY(calc(-6px * var(--micro-amount)));
  }
  .exhibit .volume img {
    filter: drop-shadow(2px 0 0 #f7eacd) drop-shadow(3px 1px 0 #c3b49c)
      drop-shadow(2px 1px 0 #151822);
    border-radius: 3px;
  }
  .rack {
    perspective: 1150px;
  }
  .rack .spine {
    border-radius: 4px;
    box-shadow: 0 9px 14px #0008;
    transition:
      translate calc(300ms * var(--micro-time)),
      transform 340ms cubic-bezier(.2,.75,.2,1),
      filter 0.3s;
  }
  .rack .spine:hover {
    translate: 0 calc(-13px * var(--micro-amount)) calc(20px * var(--micro-amount));
  }
  @container (max-width:650px) {
    .synopsis {
      display: none;
    }
  }
  @media (max-height: 690px) {
    .synopsis {
      display: none;
    }
  }
  .exhibit.flow3d {
    flex-direction:column;
    background:var(--brand-base, #241915);
  }
  .exhibit.flow3d::before {
    background:radial-gradient(ellipse at 50% 40%,color-mix(in srgb,var(--tone) 60%,var(--brand-hover, #78513b)),transparent 70%),
      linear-gradient(155deg,var(--brand, #492d22),var(--brand-base, #241915) 78%);
  }
  .flowTrack {
    flex:1;
    min-height:185px;
    display:grid;
    place-items:center;
    container-type:size;
    perspective:1100px;
    position:relative;
    isolation:isolate;
  }
  .flowTrack::before {
    content:"";
    position:absolute;
    inset:70% 4% 0;
    background:radial-gradient(ellipse,#05080d99,transparent 68%);
  }
  .exhibit .flowCover {
    --w:min(32cqi,58cqh);
    position:absolute;
    width:var(--w);
    aspect-ratio:2/3;
    display:grid;
    grid-template:minmax(0,1fr)/minmax(0,1fr);
    overflow:hidden;
    border-radius:4px 9px 9px 4px;
    background:linear-gradient(125deg,#ffffff13,#0003),var(--base);
    box-shadow:2px 0 #c4baaa, 4px 1px #514c44,0 18px 32px #0008;
    z-index:calc(8 - var(--depth));
    transform:translate3d(calc(var(--side)*var(--w)*.60 + var(--step)*9cqi),0,calc(var(--depth)*-62px))
      rotateY(calc(var(--side)*-54deg)) scale(.86);
    transition:transform 360ms cubic-bezier(.2,.75,.2,1),filter .3s;
    filter:brightness(calc(1 - var(--depth)*.115));
    -webkit-box-reflect:below 7px linear-gradient(transparent 85%,#0002);
  }
  .exhibit .flowCover.front {transform:translateZ(0);filter:none;}
  .flowCover img {width:100%;height:100%;object-fit:cover;min-height:0}
  .flowCover span {display:grid;gap:16px;justify-items:center;padding:9%;font:clamp(15px,2.5cqi,34px)/1.18 Georgia;overflow-wrap:anywhere}
  .flowCover::after {content:"";position:absolute;inset:0;background:linear-gradient(90deg,#0003,transparent 1%,#ffffff29 2%,#0002 4%,transparent 6%,transparent 97%,#fff2)}
  .flowCover:not(.front):hover {filter:brightness(1.07)}
  @media(max-height:620px) {
    .film-caption {gap:4px;padding-block:10px 2px}
    .exhibit .play {padding:8px 15px}
    .film-bottom {padding-block:2px 7px}
    .film-top {padding-block:10px 4px}
    .rack {margin-block:8px 4px}
    .legend h2 {line-clamp:3;-webkit-line-clamp:3}
    dd + dt {margin-top:12px}
  }
</style>
