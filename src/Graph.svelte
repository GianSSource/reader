<script lang="ts">
  import { untrack } from "svelte";
  import {
    Minus,
    Plus,
    Maximize,
    RotateCcw,
    BookOpen,
    Hash,
    UserRound,
    Lightbulb,
    ArrowUpRight,
  } from "lucide-svelte";
  import { layout, type BookData, type Edge, type Point } from "./graphLayout";
  let {
    edges,
    titles: annotated,
    library,
    facets,
    explore,
    read,
    groups,
    show,
    openTag,
    openBook,
  }: {
    edges: Edge[];
    titles: Map<number, BookData>;
    library: import("./knowledge").Entry[];
    facets: Map<string, import("./knowledge").Facet>;
    explore: (key: string) => void;
    read: (id: number) => void;
    groups: Map<string, Set<number>>;
    show: (a: number, b: number) => void;
    openTag: (t: string) => void;
    openBook: (id: number) => void;
  } = $props();
  let authors = $state(false),
    concepts = $state(false);
  const titles = $derived(
    authors || concepts || !annotated.size
      ? new Map(
          library.map((b) => [
            b.id,
            { title: b.title, category: b.category || "Sin categoría" },
          ]),
        )
      : annotated,
  );
  const layers = $derived.by(() => {
    const visible = new Map<string, import("./knowledge").Facet>();
    const covered = new Set<number>();
    let count = 0;
    for (const [id, f] of [...facets].sort(
      (a, b) => b[1].ids.size - a[1].ids.size,
    )) {
      if (f.kind === "author") {
        if (authors) visible.set(id, f);
        continue;
      }
      if (
        !concepts ||
        count >= 60 ||
        (f.ids.size === 1 && covered.has([...f.ids][0]))
      )
        continue;
      visible.set(id, f);
      count++;
      for (const b of f.ids) covered.add(b);
    }
    return visible;
  });
  let stage = $state<HTMLDivElement>(),
    width = $state(0),
    height = $state(0),
    zoom = $state(1),
    x = $state(0),
    y = $state(0),
    manual = $state(true),
    auto = $state(true),
    selected = $state("");
  let model = $state.raw<ReturnType<typeof layout>>({ points: [], lines: [] });
  let offsets = $state<Record<string, { x: number; y: number }>>({});
  const spread = $derived(
    Math.min(1.5, Math.max(1, (width / Math.max(height, 1)) * 0.62)),
  );
  const X = (p: Point) => p.x * spread + (offsets[p.key]?.x ?? 0),
    Y = (p: Point) => p.y + (offsets[p.key]?.y ?? 0);
  const categories = $derived(
    [...new Set([...titles.values()].map((t) => t.category))].sort(),
  );
  const colors = [
    "#c37746",
    "#368e87",
    "#8c79c9",
    "#cf6779",
    "#5589bf",
    "#a39339",
  ];
  function color(category: string) {
    return category === "Sin categoría"
      ? "#788698"
      : colors[categories.indexOf(category) % colors.length];
  }
  let active = $derived(model.points.find((p) => p.key === selected)),
    links = $derived(
      model.lines.filter((l) => (l.b.facet ? true : l.auto ? auto : manual)),
    ),
    related = $derived(
      links.filter((l) => !active || l.a === active || l.b === active),
    ),
    near = $derived(new Set(related.flatMap((l) => [l.a.key, l.b.key]))),
    visibleFacets = $derived([
      ...new Set(related.filter((l) => l.b.facet).map((l) => l.b.key)),
    ]),
    pairs = $derived(related.filter((l) => !l.auto)),
    topics = $derived([
      ...new Set(related.filter((l) => l.b.tag).map((l) => l.b.tag!)),
    ]);
  function fit() {
    if (!width || !height || !model.points.length) return;
    let l = Infinity,
      r = -Infinity,
      t = Infinity,
      b = -Infinity;
    for (const p of model.points) {
      l = Math.min(l, X(p));
      r = Math.max(r, X(p));
      t = Math.min(t, Y(p));
      b = Math.max(b, Y(p));
    }
    zoom = Math.min(
      1.22,
      (width - 32) / (r - l + 174),
      (height - 22) / (b - t + 92),
    );
    x = width / 2 - ((l + r) * zoom) / 2;
    y = height / 2 - ((b + t) * zoom) / 2;
  }
  $effect(() => {
    model = layout(titles, edges, groups, layers);
    untrack(() => {
      offsets = {};
      fit();
    });
  });
  $effect(() => {
    if (width && height) untrack(fit);
  });
  function scale(k: number, cx = width / 2, cy = height / 2) {
    const next = Math.min(3, Math.max(0.025, zoom * k));
    x = cx - ((cx - x) * next) / zoom;
    y = cy - ((cy - y) * next) / zoom;
    zoom = next;
  }
  function wheel(e: WheelEvent) {
    e.preventDefault();
    const rect = stage!.getBoundingClientRect();
    scale(
      Math.exp(-Math.sign(e.deltaY) * 0.16),
      e.clientX - rect.left,
      e.clientY - rect.top,
    );
  }
  function focus(key: string, center = false) {
    selected = key;
    if (center) {
      const p = model.points.find((p) => p.key === key);
      if (!p) {
        fit();
        return;
      }
      zoom = Math.max(zoom, 1);
      x = width / 2 - X(p) * zoom;
      y = height / 2 - Y(p) * zoom;
    }
  }
  let drag: {
      id: number;
      key?: string;
      x: number;
      y: number;
      ox: number;
      oy: number;
    } | null = null,
    moved = false;
  function down(e: PointerEvent) {
    if (e.button !== 0 || drag) return;
    const target = (e.target as Element).closest<HTMLButtonElement>("button");
    const key = target?.dataset.id;
    moved = false;
    drag = {
      id: e.pointerId,
      key,
      x: e.clientX,
      y: e.clientY,
      ox: key ? (offsets[key]?.x ?? 0) : x,
      oy: key ? (offsets[key]?.y ?? 0) : y,
    };
    (target ?? stage!).setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent) {
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!moved && Math.hypot(dx, dy) < 4) return;
    moved = true;
    if (drag.key)
      offsets[drag.key] = { x: drag.ox + dx / zoom, y: drag.oy + dy / zoom };
    else {
      x = drag.ox + dx;
      y = drag.oy + dy;
    }
  }
  function up(e: PointerEvent) {
    if (drag?.id !== e.pointerId) return;
    if (!moved && !drag.key) selected = "";
    drag = null;
  }
  function toggleAuto() {
    auto = !auto;
    if (!auto && active?.tag) selected = "";
  }
</script>

<section aria-label="Relaciones entre libros">
  <header>
    <div>
      <small>RED GLOBAL</small>
      <h2>
        {titles.size}
        {titles.size === 1 ? "libro" : "libros"} · {groups.size}
        {groups.size === 1 ? "etiqueta compartida" : "etiquetas compartidas"}
      </h2>
    </div>
    {#if titles.size}
      <select
        aria-label="Localizar en el gráfico"
        value={selected}
        onchange={(e) => focus(e.currentTarget.value, true)}
      >
        <option value="">Toda la red</option>
        {#each model.points as p}{#if !p.tag || auto}<option value={p.key}>
              {p.name}
            </option>{/if}{/each}
      </select>{/if}
  </header>
  {#if titles.size}
    <div class="frame">
      <div class="bar">
        <button aria-pressed={manual} onclick={() => (manual = !manual)}>
          <i></i>Vínculos
        </button>
        <button aria-pressed={auto} onclick={toggleAuto}>
          <i class="dash"></i>Etiquetas
        </button>
        <button
          aria-pressed={authors}
          onclick={() => {
            selected = "";
            authors = !authors;
          }}
        >
          <UserRound size={15} />Autores
        </button>
        <button
          aria-pressed={concepts}
          onclick={() => {
            selected = "";
            concepts = !concepts;
          }}
        >
          <Lightbulb size={15} />Conceptos
        </button>
        <div class="zoom">
          <button aria-label="Alejar" onclick={() => scale(0.8)}>
            <Minus size={15} />
          </button>
          <span class="graph-scale">{Math.round(zoom * 100)}%</span>
          <button aria-label="Acercar" onclick={() => scale(1.25)}>
            <Plus size={15} />
          </button>
          <button
            aria-label="Ajustar vista"
            title="Ajustar vista"
            onclick={fit}
          >
            <Maximize size={15} />
          </button>
          <button
            aria-label="Restablecer gráfico"
            title="Restablecer gráfico"
            onclick={() => {
              offsets = {};
              selected = "";
              manual = auto = true;
              authors = concepts = false;
              fit();
            }}
          >
            <RotateCcw size={15} />
          </button>
        </div>
      </div>
      <div
        class="stage"
        role="group"
        aria-label="Mapa interactivo"
        bind:this={stage}
        bind:clientWidth={width}
        bind:clientHeight={height}
        onpointerdown={down}
        onpointermove={move}
        onpointerup={up}
        onpointercancel={() => (drag = null)}
        onwheel={wheel}
      >
        <div
          class="world"
          style:transform={"translate(" +
            x +
            "px," +
            y +
            "px) scale(" +
            zoom +
            ")"}
        >
          <svg aria-hidden="true" width="1" height="1">
            {#each links as line}
              <line
                x1={X(line.a)}
                y1={Y(line.a)}
                x2={X(line.b)}
                y2={Y(line.b)}
                stroke={line.b.facet === "author"
                  ? "#328d89"
                  : line.b.facet
                    ? "#9971d4"
                    : line.auto
                      ? "#a57942"
                      : "currentColor"}
                stroke-dasharray={line.auto ? "5 5" : undefined}
                stroke-width={line.auto
                  ? 1.6
                  : Math.min(6, 1 + Math.sqrt(line.count))}
                opacity={active && active !== line.a && active !== line.b
                  ? 0.1
                  : 0.72}
              />
            {/each}
          </svg>
          {#each model.points as p (p.key)}
            {#if !p.tag || auto}
              <button
                class={{
                  node: true,
                  topic: !!p.tag || !!p.facet,
                  authorNode: p.facet === "author",
                  conceptNode: p.facet === "concept",
                  chosen: active === p,
                  dim: active && active !== p && !near.has(p.key),
                }}
                data-id={p.key}
                title={p.name}
                aria-pressed={active === p}
                style:left={X(p) + "px"}
                style:top={Y(p) + "px"}
                style:--tint={color(p.category)}
                style:--grow={Math.min(2, Math.max(1, 0.95 / zoom))}
                onclick={(e) => {
                  if (!moved || !e.detail) focus(active === p ? "" : p.key);
                }}
                onfocus={(e) => {
                  if (e.currentTarget.matches(":focus-visible") && !drag)
                    focus(p.key, true);
                }}
              >
                {#if p.facet}{#if p.facet === "author"}<UserRound
                      size={15}
                    />{:else}<Lightbulb size={15} />{/if}<span>
                    {p.name}
                  </span>{:else if p.tag}<Hash size={15} /><span>
                    {p.tag}
                  </span>{:else}<b>
                    <BookOpen size={17} />
                  </b><span>{p.name}</span>{/if}
              </button>
            {/if}
          {/each}
        </div>
      </div>
      <div class="legend">
        {#each categories as c}<span>
            <em style:background={color(c)}></em>{c}
          </span>{/each}
      </div>
    </div>
    {#if authors || concepts}<p>
        Se incluye toda la biblioteca. {#if concepts}Se priorizan los conceptos
          compartidos y se muestran hasta 60.{/if}
      </p>{/if}
    <p>
      Arrastra los libros o el fondo. Usa la rueda para acercar y selecciona un
      nodo para explorar sus conexiones.
    </p>
    <header>
      <h3>{active?.name ?? "Todas las conexiones"}</h3>
      {#if active?.book !== undefined}<button
          onclick={() =>
            annotated.has(active!.book!)
              ? openBook(active!.book!)
              : read(active!.book!)}
        >
          {annotated.has(active.book) ? "Ver anotaciones" : "Abrir libro"}
          <ArrowUpRight size={15} />
        </button>{/if}
    </header>
    <div class="relations">
      {#each pairs as pair}
        <button class="pair" onclick={() => show(pair.a.book!, pair.b.book!)}>
          <span>{pair.a.name} ↔ {pair.b.name}</span><strong>
            Ver pasajes ({pair.count}) →
          </strong>
        </button>
      {/each}
      {#each visibleFacets as k}
        <button class="facet" onclick={() => explore(k)}>
          <span>{layers.get(k)?.label}</span><strong>
            Ver libros ({layers.get(k)?.ids.size}) →
          </strong>
        </button>
      {/each}
      {#each topics as t}
        <button class="tag" onclick={() => openTag(t)}>
          <span>#{t} · {groups.get(t)!.size} libros</span><strong>
            Ver notas →
          </strong>
        </button>
      {/each}
    </div>
    {#if !related.length}<p>
        {manual || auto
          ? "Sin conexiones visibles. Vincula dos pasajes o añade la misma #etiqueta a notas de distintos libros."
          : "Activa Vínculos o Etiquetas para ver las conexiones."}
      </p>{/if}
  {:else}<p>
      Guarda una nota, un subrayado o un marcador para añadir un libro al
      gráfico.
    </p>{/if}
</section>

<style>
  section {
    margin: 16px 0;
    --border: color-mix(in srgb, var(--ink) 13%, transparent);
  }
  header,
  .bar,
  .zoom,
  .legend,
  button,
  .legend span {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  header,
  .bar,
  .legend {
    flex-wrap: wrap;
  }
  header {
    justify-content: space-between;
    margin: 12px 0;
  }
  small,
  p {
    font-size: 12px;
    opacity: 0.78;
  }
  small {
    letter-spacing: 1.8px;
    font-size: 10px;
  }
  h2,
  h3 {
    margin: 4px 0;
    font: 22px Georgia;
  }
  h3 {
    font-size: 19px;
  }
  select {
    max-width: 100%;
    width: 220px;
  }
  .frame {
    border-radius: 18px;
    background: var(--panel);
    border: 1px solid var(--border);
    overflow: hidden;
  }
  .bar,
  .legend {
    padding: 9px 14px;
  }
  .bar button {
    font-size: 12px;
    padding: 7px;
    border-radius: 8px;
    min-height: 30px;
  }
  .bar button:hover,
  .bar button[aria-pressed="true"] {
    background: color-mix(in srgb, var(--ink) 9%, transparent);
  }
  .bar button[aria-pressed="false"] {
    opacity: 0.55;
  }
  i {
    width: 20px;
    border-top: 2px solid currentColor;
  }
  .dash {
    border-top: 2px dashed #a57942;
  }
  .zoom {
    margin-left: auto;
    gap: 3px;
  }
  .graph-scale {
    font-size: 12px;
    width: 42px;
    text-align: center;
  }
  .stage {
    height: clamp(325px, 49vh, 675px);
    background: radial-gradient(var(--border) 1px, transparent 1px) center/17px
      17px;
    border-block: 1px solid var(--border);
    position: relative;
    overflow: hidden;
    touch-action: none;
    user-select: none;
    cursor: grab;
  }
  .stage:active,
  .node:active {
    cursor: grabbing;
  }
  .world,
  svg,
  .node {
    position: absolute;
    left: 0;
    top: 0;
  }
  .world {
    transform-origin: 0 0;
  }
  svg {
    overflow: visible;
    pointer-events: none;
  }
  .node {
    transform: translate(-50%, -50%);
    width: 146px;
    flex-direction: column;
    background: transparent;
    color: var(--ink);
    font-size: 13px;
    line-height: 1.2;
    text-align: center;
    padding: 0;
    cursor: grab;
    gap: 4px;
    overflow: visible;
  }
  .node b {
    display: grid;
    place-items: center;
    background: var(--tint);
    border: 3px solid var(--panel);
    color: white;
    width: 40px;
    height: 40px;
    box-shadow:
      0 0 0 1px var(--tint),
      0 4px 10px #0002;
    border-radius: 50%;
  }
  .node span {
    font-size: 14px;
    border-radius: 6px;
    padding: 3px 6px;
    display: -webkit-box;
    line-clamp: 2;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    background: var(--panel);
    white-space: normal;
    overflow-wrap: anywhere;
    overflow: hidden;
    font-weight: 600;
  }
  .node.topic {
    flex-direction: row;
    justify-content: center;
    width: max-content;
    max-width: 140px;
    background: var(--panel);
    border: 1.5px dashed #a57942;
    padding: 5px 9px;
    border-radius: 22px;
    gap: 1px;
  }
  .node.authorNode {
    border: 2px solid #328d89;
    border-radius: 9px;
  }
  .node.conceptNode {
    border: 2px solid #9971d4;
  }
  .topic span {
    padding: 0;
    background: transparent;
  }
  .node.chosen span,
  .node:hover span,
  .node.chosen.topic,
  .node.topic:hover {
    background: var(--ink);
    color: var(--panel);
  }
  .node:hover,
  .node.chosen {
    transform: translate(-50%, -50%) scale(var(--grow));
    z-index: 2;
  }
  .node.dim:not(:hover) {
    opacity: 0.43;
  }
  .legend {
    gap: 16px;
    font-size: 12px;
    max-height: 80px;
    overflow: auto;
  }
  em {
    width: 10px;
    height: 10px;
    border-radius: 50%;
  }
  .relations {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(320px, 100%), 1fr));
    gap: 8px;
    max-height: 340px;
    overflow: auto;
  }
  .relations button {
    justify-content: space-between;
    padding: 14px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--panel);
    white-space: normal;
    text-align: left;
  }
  .relations button:hover {
    border-color: var(--ink);
  }
  strong {
    font-size: 12px;
    white-space: nowrap;
  }
</style>
