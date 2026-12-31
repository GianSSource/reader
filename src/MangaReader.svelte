<script lang="ts">
  import { backgrounded } from "./visibility";
  import { constrained } from "./performance";
  import { tick, onMount, onDestroy, untrack } from "svelte";
  import { invoke } from "@tauri-apps/api/core";
  import {
    ArrowLeft,
    ChevronLeft,
    ChevronRight,
    Maximize,
    Minimize,
    ZoomIn,
    ZoomOut,
    Settings2,
  } from "lucide-svelte";
  import { bounds, image, pages, type Page, type Tome } from "./manga";
  import { captureLeaf } from "./pageCurl";
  import { pagePreferences } from "./advanced";
  let {
    book,
    close,
    full,
    fullscreen,
    next,
    advance,
    move,
  }: {
    book: Tome;
    close: () => void;
    full: boolean;
    fullscreen: () => void;
    next?: Tome;
    advance: (b: Tome) => void;
    move: (pos: number, total: number) => void;
  } = $props();
  type Pic = { url: string; w: number; h: number; cost: number; index: number };
  const cache = new Map<number, Promise<Pic>>(),
    loaded = new Map<number, Pic>();
  let layout = $state(localStorage.mangaMode || "Doble"),
    rtl = $state(localStorage.mangaRTL !== "false"),
    trim = $state(localStorage.mangaTrim === "true"),
    curl = $state(localStorage.mangaCurl !== "false");
  let menu = $state(false),
    show = $state(true),
    waiting = $state(false),
    error = $state(""),
    zoom = $state(1),
    stage = $state<HTMLDivElement>()!,
    screen: HTMLDivElement;
  let list = $state.raw<Page[]>([]),
    shown = $state.raw<Pic[]>([]),
    pos = $state(untrack(() => book.pos)),
    alive = true,
    version = 0,
    timer = 0,
    prefetch = 0;
  let animation: ReturnType<typeof captureLeaf>,
    observer: IntersectionObserver | undefined;
  const vertical = $derived(layout === "Vertical"),
    pair = $derived(layout === "Doble");
  const last = $derived(
    list.length > 0 && pos + (vertical ? 1 : shown.length) >= list.length,
  );
  let settingsButton: HTMLButtonElement, backButton: HTMLButtonElement;
  let failedTurn: [number, number] | undefined;
  let saveError = $state(""),
    saveVersion = 0;
  const budget = () => (constrained ? 12 : 32) * 1024 * 1024;
  function release(i: number) {
    cache.delete(i);
    const pic = loaded.get(i);
    if (pic) URL.revokeObjectURL(pic.url);
    loaded.delete(i);
  }
  function prune() {
    if (vertical) return;
    let cost = 0;
    for (const item of loaded.values()) cost += item.cost;
    for (const [i, item] of loaded) {
      if (shown.includes(item)) continue;
      if (
        backgrounded() ||
        cost > budget() ||
        loaded.size > 4 ||
        Math.abs(i - pos) > 3
      ) {
        release(i);
        cost -= item.cost;
      }
    }
  }
  function load(i: number): Promise<Pic> {
    const hit = cache.get(i);
    if (hit) return hit;
    const crop = trim;
    function currentJob(): Promise<Pic> {
      return job;
    }
    const job: Promise<Pic> = (async (): Promise<Pic> => {
      const { bitmap, blob } = await image(book.id, list[i].index);
      try {
        if (!alive || cache.get(i) !== currentJob())
          throw Error("Lectura interrumpida");
        let w = bitmap.width,
          h = bitmap.height,
          source = blob;
        if (crop) {
          const [x, y, r, b] = bounds(bitmap);
          if (x + y + r + b > 0) {
            const c = document.createElement("canvas");
            c.width = w = Math.round(w * (1 - x - r));
            c.height = h = Math.round(h * (1 - y - b));
            c.getContext("2d")!.drawImage(
              bitmap,
              -Math.round(x * bitmap.width),
              -Math.round(y * bitmap.height),
            );
            try {
              source = await new Promise<Blob>((resolve, reject) =>
                c.toBlob(
                  (b) =>
                    b ? resolve(b) : reject(Error("Recorte no disponible")),
                  "image/webp",
                  0.96,
                ),
              );
            } finally {
              c.width = 0;
            }
          }
        }
        if (!alive || crop !== trim || cache.get(i) !== currentJob())
          throw Error("Lectura interrumpida");
        const pic = {
          url: URL.createObjectURL(source),
          w,
          h,
          index: i,
          cost: source.size + w * h * 4,
        };
        loaded.set(i, pic);
        return pic;
      } finally {
        bitmap.close();
      }
    })();
    cache.set(i, job);
    job.catch(() => {
      if (cache.get(i) === job) cache.delete(i);
    });
    return job;
  }
  function save(i: number) {
    pos = i;
    const saved =
      !vertical && i + shown.length === list.length ? list.length - 1 : i;
    move(saved, list.length);
    void persist(saved);
  }
  async function persist(saved: number) {
    const revision = ++saveVersion;
    try {
      await invoke("update", { ...book, pos: saved, total: list.length });
      if (alive && revision === saveVersion) saveError = "";
    } catch (e) {
      if (alive && revision === saveVersion) saveError = String(e);
    }
  }
  function wake() {
    show = true;
    clearTimeout(timer);
    timer = window.setTimeout(() => (show = false), 2100);
  }
  // One local bookmark per volume. Each profile has its own WebView storage.
  const spotKey = untrack(() => "mangaSpot:" + book.id);
  type Spot = { page: number; total: number; fraction: number; end: boolean };
  let spot: Spot | undefined;
  let writeTimer = 0;
  let resize: ResizeObserver | undefined;
  function restoreSpot(page: number): Spot {
    try {
      const saved = JSON.parse(localStorage.getItem(spotKey) || "null");
      if (
        saved?.page === page &&
        saved.total === list.length &&
        Number.isFinite(saved.fraction) &&
        saved.fraction >= 0 &&
        saved.fraction < 1 &&
        typeof saved.end === "boolean" &&
        (!saved.end || page === list.length - 1)
      )
        return saved;
    } catch {
      /* A damaged bookmark should not block reading. */
    }
    return { page, total: list.length, fraction: 0, end: false };
  }
  function flushSpot() {
    clearTimeout(writeTimer);
    writeTimer = 0;
    if (!spot) return;
    try {
      localStorage.setItem(spotKey, JSON.stringify(spot));
    } catch {
      /* The page number is still saved in SQLite. */
    }
  }
  function stopFlow() {
    version++;
    observer?.disconnect();
    observer = undefined;
    resize?.disconnect();
    resize = undefined;
    resumePaint = undefined;
    clearTimeout(prefetch);
    flushSpot();
    spot = undefined;
  }
  function align() {
    if (!spot) return;
    const slot = stage.children[spot.page] as HTMLElement;
    if (slot)
      stage.scrollTop = spot.end
        ? stage.scrollHeight
        : slot.offsetTop + spot.fraction * slot.offsetHeight;
  }
  async function flow(start: number, token: number) {
    shown = [];
    await tick();
    if (!alive || token !== version) return;
    const first = await load(start);
    if (!alive || token !== version) return;
    const slots = list.map((_, i) => {
      const slot = document.createElement("div");
      // A panorama is not representative of the height of a whole volume.
      slot.style.aspectRatio = i === start ? first.w + "/" + first.h : "2/3";
      slot.dataset.page = String(i);
      return slot;
    });
    stage.replaceChildren(...slots);
    spot = restoreSpot(start);
    align();
    flowWidth = stage.clientWidth;
    resize = new ResizeObserver(() => {
      if (!alive || version !== token) return;
      flowWidth = stage.clientWidth;
      align();
    });
    resize.observe(stage);
    const visible = new Set<HTMLElement>();
    let running = false;
    async function paint() {
      if (running || backgrounded() || error) return;
      running = true;
      try {
        while (alive && version === token && !backgrounded()) {
          const slot = [...visible]
            .filter((s) => !s.firstChild)
            .sort(
              (a, b) =>
                Math.abs(Number(a.dataset.page) - pos) -
                Math.abs(Number(b.dataset.page) - pos),
            )[0];
          if (!slot) break;
          const n = Number(slot.dataset.page);
          const pic = await load(n);
          if (!alive || token !== version) break;
          if (!visible.has(slot) || backgrounded()) {
            release(n);
            continue;
          }
          const img = new Image();
          img.src = pic.url;
          img.alt = "Página " + (n + 1);
          img.style.cssText = "display:block;width:100%;height:100%";
          slot.style.aspectRatio = pic.w + "/" + pic.h;
          slot.append(img);
          // Correct estimates above the viewport without moving the reading point.
          if (spot && (spot.end || n <= spot.page)) align();
        }
      } catch (e) {
        if (alive && token === version) error = String(e);
      } finally {
        running = false;
      }
    }
    resumePaint = paint;
    observer = new IntersectionObserver(
      (entries) => {
        if (version !== token || !observer) return;
        for (const entry of entries) {
          const slot = entry.target as HTMLElement;
          if (entry.isIntersecting) visible.add(slot);
          else {
            visible.delete(slot);
            slot.replaceChildren();
            release(Number(slot.dataset.page));
          }
        }
        void paint();
      },
      { root: stage, rootMargin: "360px 0px" },
    );
    for (const slot of slots) observer.observe(slot);
    save(start);
  }
  let resumePaint: (() => Promise<void>) | undefined;
  let flowWidth = 0;
  function track() {
    if (
      !vertical ||
      waiting ||
      !spot ||
      !stage?.children.length ||
      stage.clientWidth !== flowWidth
    )
      return;
    const y = stage.scrollTop;
    let lo = 0,
      hi = stage.children.length - 1;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if ((stage.children[mid] as HTMLElement).offsetTop <= y) lo = mid;
      else hi = mid - 1;
    }
    const end =
      stage.scrollHeight > stage.clientHeight &&
      stage.scrollHeight - y - stage.clientHeight < 2;
    if (end) lo = list.length - 1;
    const slot = stage.children[lo] as HTMLElement;
    const fraction = Math.max(
      0,
      Math.min(0.999999, (y - slot.offsetTop) / Math.max(1, slot.offsetHeight)),
    );
    spot = { page: lo, total: list.length, fraction, end };
    if (!writeTimer) writeTimer = window.setTimeout(flushSpot, 350);
    if (pos !== lo) save(lo);
  }
  async function go(i: number, dir = 0) {
    if (!list.length || waiting || error) return;
    if (i >= list.length) {
      if (next) advance(next);
      else wake();
      return;
    }
    if (i < 0) return;
    clearTimeout(prefetch);
    animation?.cancel();
    waiting = true;
    error = "";
    // An in-place jump must keep the current observer and its token alive.
    if (vertical && dir && observer && stage.children[i]) {
      stage.scrollTop = (stage.children[i] as HTMLElement).offsetTop;
      waiting = false;
      track();
      return;
    }
    const token = ++version;
    try {
      if (vertical) {
        await flow(i, token);
        return;
      }
      const first = await load(i);
      if (!alive || token !== version) return;
      let group = [first];
      if (pair && i > 0 && first.w <= first.h) {
        const neighbor = dir < 0 ? i - 1 : i + 1;
        if (neighbor > 0 && neighbor < list.length) {
          const second = await load(neighbor);
          if (second.w <= second.h)
            group = dir < 0 ? [second, first] : [first, second];
        }
      }
      if (!alive || token !== version) return;
      const effect = pagePreferences("pdf");
      if (!localStorage.pdfPageDuration) effect.duration = 420;
      if (
        dir &&
        curl &&
        !matchMedia("(prefers-reduced-motion: reduce)").matches &&
        zoom === 1 &&
        shown.length
      )
        animation = captureLeaf(
          stage,
          rtl ? -dir : dir,
          pair && shown.length === 2 && group.length === 2,
        );
      shown = group;
      save(group[0].index);
      zoom = 1;
      await tick();
      await Promise.all(
        [...stage.querySelectorAll("img")].map((im) =>
          im.decode().catch(() => {}),
        ),
      );
      if (!alive || token !== version) return;
      screen.scrollTo(0, 0);
      animation?.play(effect.duration, effect.intensity);
      prune();
      const n = dir < 0 ? pos - 1 : pos + shown.length;
      if (
        n >= 0 &&
        n < list.length &&
        !backgrounded() &&
        !cache.has(n) &&
        [...loaded.values()].reduce((sum, p) => sum + p.cost, 0) + first.cost <=
          budget()
      )
        prefetch = window.setTimeout(() => {
          if (alive && token === version && !backgrounded())
            void load(n)
              .then(prune)
              .catch(() => {});
        }, 120);
    } catch (e) {
      if (alive && token === version) {
        failedTurn = [i, dir];
        error = String(e);
      }
    } finally {
      waiting = false;
    }
  }
  function step(delta: number) {
    if (waiting || menu || error) return;
    show = false;
    void go(pos + (delta > 0 && !vertical ? shown.length : delta), delta);
  }
  function change(mode: string) {
    if (waiting || mode === layout || error) return;
    stopFlow();
    if (vertical || mode === "Vertical") {
      for (const i of loaded.keys()) release(i);
      cache.clear();
    }
    layout = localStorage.mangaMode = mode;
    zoom = 1;
    void tick().then(() => go(pos));
  }
  function crop() {
    if (waiting) return;
    trim = !trim;
    localStorage.mangaTrim = String(trim);
    stopFlow();
    for (const i of loaded.keys()) release(i);
    cache.clear();
    void go(pos);
  }
  function key(e: KeyboardEvent) {
    if (e.key === "F6" && !e.altKey && !e.ctrlKey) {
      e.preventDefault();
      wake();
      backButton.focus();
      return;
    }
    if (e.key === "Escape") {
      if (menu) {
        menu = false;
        settingsButton.focus();
      } else if (full) fullscreen();
      else close();
      return;
    }
    if (
      e.target instanceof HTMLInputElement ||
      e.ctrlKey ||
      e.altKey ||
      menu ||
      e.defaultPrevented
    )
      return;
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      step((e.key === "ArrowRight" ? 1 : -1) * (rtl ? -1 : 1));
    }
    if (e.key === "PageDown" || e.key === "PageUp") {
      e.preventDefault();
      step(e.key === "PageDown" ? 1 : -1);
    }
  }
  let wheelAt = -Infinity;
  function wheel(node: HTMLElement) {
    function turn(e: WheelEvent) {
      if (zoom !== 1 || menu || e.ctrlKey || !e.deltaY) return;
      if (vertical) {
        if (
          next &&
          stage.scrollHeight > 0 &&
          e.deltaY > 0 &&
          stage.scrollTop + stage.clientHeight >= stage.scrollHeight - 1 &&
          !waiting &&
          performance.now() - wheelAt > 600
        )
          advance(next);
        wheelAt = performance.now();
        return;
      }
      e.preventDefault();
      if (performance.now() - wheelAt < 300 || waiting) return;
      wheelAt = performance.now();
      step(Math.sign(e.deltaY));
    }
    node.addEventListener("wheel", turn, { passive: false });
    return () => node.removeEventListener("wheel", turn);
  }
  async function start() {
    try {
      list = await pages(book.id);
      if (!alive) return;
      if (!list.length) throw Error("El tomo no contiene páginas compatibles.");
      await go(Math.max(0, Math.min(pos, list.length - 1)));
    } catch (e) {
      error = String(e);
    }
  }
  onMount(() => {
    function background() {
      if (!backgrounded()) {
        void resumePaint?.();
        return;
      }
      flushSpot();
      if (vertical && observer) {
        // Keep slot dimensions but release decoded pages while minimized.
        for (const i of loaded.keys()) {
          stage.children[i]?.replaceChildren();
          release(i);
        }
      }
      clearTimeout(prefetch);
      animation?.cancel();
      if (!vertical && !waiting)
        for (const [n, p] of loaded) if (!shown.includes(p)) release(n);
    }
    window.addEventListener("yachay-budget", prune);
    document.addEventListener("yachay-visibility", background);
    window.addEventListener("pagehide", flushSpot);
    wake();
    void start();
    return () => {
      window.removeEventListener("yachay-budget", prune);
      document.removeEventListener("yachay-visibility", background);
      window.removeEventListener("pagehide", flushSpot);
    };
  });
  onDestroy(() => {
    alive = false;
    stopFlow();
    animation?.cancel();
    clearTimeout(timer);
    for (const i of loaded.keys()) release(i);
  });
</script>

<svelte:window
  onkeydown={key}
  onpointermove={(e) => {
    if (e.clientY < 35 || e.clientY > innerHeight - 35) wake();
  }}
/>
<div class={{ mReader: true, revealed: show || menu || !!error }}>
  <div class="screen" bind:this={screen} {@attach wheel}>
    {#if vertical}
      <div
        class="panels vertical"
        bind:this={stage}
        style="width:min(100%,940px);height:100%"
        onscroll={track}
      ></div>
    {:else}
      <div
        class={{ panels: true, reverse: rtl }}
        bind:this={stage}
        style:width={zoom * 100 + "%"}
        style:height={zoom * 100 + "%"}
      >
        {#each shown as pic (pic.url)}<img
            src={pic.url}
            alt={"Página " + (pic.index + 1)}
            class={{ half: shown.length === 2 }}
          />{/each}
      </div>
      <button
        class="tap"
        aria-label="Ampliar o reducir"
        ondblclick={async (e) => {
          const x =
              e.clientX -
              screen.getBoundingClientRect().left +
              screen.scrollLeft,
            y =
              e.clientY - screen.getBoundingClientRect().top + screen.scrollTop;
          zoom = zoom === 1 ? 2 : 1;
          await tick();
          if (zoom === 2)
            screen.scrollTo(
              x * 2 - screen.clientWidth / 2,
              y * 2 - screen.clientHeight / 2,
            );
        }}
        onclick={wake}
      ></button>
    {/if}
  </div>
  <div class="bar top">
    <button bind:this={backButton} aria-label="Volver a Manga" onclick={close}>
      <ArrowLeft />
    </button>
    <strong>{book.title}</strong>
    {#each ["Una página", "Doble", "Vertical"] as mode}
      <button
        disabled={waiting}
        aria-pressed={layout === mode}
        onclick={() => change(mode)}
      >
        {mode}
      </button>
    {/each}
    <button
      bind:this={settingsButton}
      aria-expanded={menu}
      aria-label="Ajustes de manga"
      onclick={() => (menu = !menu)}
    >
      <Settings2 />
    </button>
    <button
      aria-pressed={full}
      aria-label="Pantalla completa"
      onclick={fullscreen}
    >
      {#if full}<Minimize />{:else}<Maximize />{/if}
    </button>
  </div>
  {#if menu}<div class="opts" role="group" aria-label="Opciones de manga">
      <label>
        <input
          type="checkbox"
          bind:checked={rtl}
          onchange={(e) =>
            (localStorage.mangaRTL = String(e.currentTarget.checked))}
        />Lectura de derecha a izquierda
      </label>
      <label>
        <input
          type="checkbox"
          checked={trim}
          disabled={waiting}
          onchange={crop}
        />Recortar márgenes blancos
      </label>
      <label>
        <input
          type="checkbox"
          bind:checked={curl}
          onchange={(e) =>
            (localStorage.mangaCurl = String(e.currentTarget.checked))}
        />Hoja 3D
      </label>
      <small>
        La portada y las panorámicas se muestran solas en modo doble.
      </small>
    </div>{/if}
  {#if saveError && !error}
    <div class="problem saveWarning" role="status">
      <span>No se guardó el progreso. {saveError}</span>
      <button onclick={() => save(pos)}>Reintentar guardado</button>
    </div>
  {/if}
  {#if error}<div class="problem" role="alert">
      {error}<button
        onclick={() => {
          error = "";
          if (failedTurn) {
            const turn = failedTurn;
            failedTurn = undefined;
            void go(...turn);
            return;
          }
          if (vertical && resumePaint) {
            void resumePaint();
            return;
          }
          stopFlow();
          for (const i of loaded.keys()) release(i);
          cache.clear();
          void start();
        }}
      >
        Reintentar
      </button>
    </div>{/if}
  <div class="bar bottom">
    <button
      disabled={waiting || (rtl ? last && !next : pos === 0)}
      aria-label={rtl ? "Avanzar" : "Retroceder"}
      onclick={() => step(rtl ? 1 : -1)}
    >
      <ChevronLeft />
    </button>
    <span>
      {pos + 1}{shown.length === 2 && !vertical ? "–" + (pos + 2) : ""} / {list.length}
    </span>
    <input
      aria-label="Página"
      type="range"
      dir={rtl ? "rtl" : "ltr"}
      min="1"
      max={list.length || 1}
      value={pos + 1}
      disabled={waiting}
      onchange={(e) => go(+e.currentTarget.value - 1, vertical ? 1 : 0)}
    />
    <button
      disabled={waiting || (rtl ? pos === 0 : last && !next)}
      aria-label={rtl ? "Retroceder" : "Avanzar"}
      onclick={() => step(rtl ? -1 : 1)}
    >
      <ChevronRight />
    </button>
    {#if !vertical}<button
        aria-label="Zoom"
        onclick={() => (zoom = zoom === 1 ? 2 : 1)}
      >
        {#if zoom === 1}<ZoomIn />{:else}<ZoomOut />{/if}
      </button>{/if}
  </div>
  {#if last && next}<button class="following" onclick={() => advance(next!)}>
      Siguiente tomo →
    </button>{/if}
</div>

<style>
  .mReader {
    position: relative;
    flex: 1;
    min-height: 0;
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: #111;
    --bg: #111;
    --ink: #fff;
  }
  .screen,
  .panels,
  .tap {
    position: absolute;
    inset: 0;
    overflow: auto;
  }
  .panels {
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    margin: auto;
  }
  .panels.reverse {
    flex-direction: row-reverse;
  }
  .panels.vertical {
    display: block;
    overflow: auto;
    overflow-anchor: none;
    scrollbar-width: thin;
  }
  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
    user-select: none;
  }
  img.half {
    width: 50%;
    object-position: right center;
  }
  .reverse img.half,
  .panels:not(.reverse) img.half + img {
    object-position: left center;
  }
  .reverse img.half + img {
    object-position: right center;
  }
  .screen .tap {
    width: 100%;
    height: 100%;
    background: transparent;
    border: 0;
    cursor: zoom-in;
  }
  .bar,
  .opts,
  .problem,
  .following {
    position: absolute;
    z-index: 15;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 9px;
    border: 1px solid #fff2;
    border-radius: 17px;
    background: #1a1714ee;
    color: #fff9ee;
    box-shadow: 0 12px 35px #0004;
    backdrop-filter: blur(14px);
  }
  .bar,
  .following {
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.2s;
  }
  .revealed .bar,
  .bar:hover,
  .bar:focus-within,
  .revealed .following,
  .following:focus-visible {
    opacity: 1;
    pointer-events: auto;
  }
  .top {
    top: 12px;
    left: 3%;
    right: 3%;
  }
  strong {
    flex: 1;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    font: 18px Georgia;
  }
  .bottom {
    bottom: 14px;
    left: 50%;
    transform: translateX(-50%);
    width: min(620px, 90%);
  }
  .bottom input {
    flex: 1;
    min-width: 0;
    accent-color: #efc997;
  }
  .bar button,
  .problem button {
    border-radius: 11px;
    padding: 9px 12px;
    background: transparent;
    color: inherit;
    font-size: 13px;
  }
  .bar button:hover,
  .bar button[aria-pressed="true"] {
    background: #efdbbd;
    color: #191510;
  }
  .bar :global(svg) {
    width: 18px;
    height: 18px;
  }
  .opts {
    top: 77px;
    right: 4%;
    width: 270px;
    display: grid;
    gap: 14px;
    padding: 18px;
    font-size: 14px;
  }
  .opts label {
    display: flex;
    align-items: center;
    gap: 9px;
  }
  .opts small {
    opacity: 0.75;
  }
  .problem {
    left: 10%;
    right: 10%;
    top: 30%;
    padding: 24px;
    justify-content: center;
  }
  .following {
    bottom: 84px;
    right: 5%;
    padding: 12px 16px;
  }
  .problem.saveWarning {
    top: auto;
    bottom: 84px;
    padding: 10px;
    overflow-wrap: anywhere;
  }
  .mReader :is(button, input):focus-visible {
    outline: 2px solid #ffe3a4;
    outline-offset: 3px;
  }
  @media (prefers-reduced-motion: reduce) {
    .bar,
    .following {
      transition: none;
    }
  }
</style>
