<script lang="ts">
  import { onMount, tick } from "svelte";
  import { BookOpen, ChevronLeft, ChevronRight, FileText, RotateCcw } from "lucide-svelte";
  import { animatePage, defaultPageMotion } from "./advanced";
  import { captureLeaf } from "./pageCurl";
  import { preferences, effects } from "./pageMotion.svelte";
  import { rangeFill } from "./slider";

  let { format }: { format: "epub" | "pdf" } = $props();
  const name = $derived(format.toUpperCase());
  const settings = $derived(preferences[format]);
  const samples = [
    ["El horizonte", "Al amanecer, la primera luz dibujó una línea de oro sobre las montañas."],
    ["El sendero", "El camino bajaba entre los árboles hasta perderse en la niebla del valle."],
    ["El regreso", "Desde la última curva del río ya se veían las luces de la ciudad."],
  ];
  const media = matchMedia("(prefers-reduced-motion: reduce)");
  let reduced = $state(media.matches);
  let page = $state(0);
  let surface: HTMLDivElement;
  let active: { cancel: () => void } | undefined;
  let revision = 0;
  function stop() {
    revision++;
    active?.cancel();
    active = undefined;
  }
  onMount(() => {
    const update = () => { reduced = media.matches; stop(); };
    media.addEventListener("change", update);
    return () => { media.removeEventListener("change", update); stop(); };
  });
  async function turn(delta: number) {
    stop();
    const token = revision;
    const { effect, duration } = settings;
    const sheet = effect === "curl" ? captureLeaf(surface, delta) : undefined;
    active = sheet;
    page = (page + delta + samples.length) % samples.length;
    await tick();
    if (token !== revision || reduced) return;
    if (sheet) sheet.play(duration);
    else active = animatePage(surface, delta, effect, duration);
  }
  function reset() {
    stop();
    preferences[format] = defaultPageMotion(format);
    page = 0;
  }
</script>

<section class="box6 pageDemo" aria-label={"Paso de página " + name}>
  <h3>{#if format === "epub"}<BookOpen />{:else}<FileText />{/if}{name}
    <button aria-label={"Restablecer " + name} title="Restablecer" onclick={reset}><RotateCcw size={15} /></button>
  </h3>
  <div class="stage">
    <button aria-label={"Página anterior " + name} onclick={() => turn(-1)}><ChevronLeft size={17} /></button>
    <div class="frame" aria-hidden="true">
      <div class="samplePage" bind:this={surface}>
        <small>YACHAY · {name}</small>
        <strong>{samples[page][0]}</strong>
        {#if format === "epub"}
          <span>{samples[page][1]}</span>
        {:else}
          <svg viewBox="0 0 200 50" preserveAspectRatio="none">
            <circle cx={40 + page * 58} cy="17" r="13" fill="#d49655" />
            <path d="M0 43 50 10 90 36 125 15 200 45V50H0Z" fill="#90a4a1" />
            <path d="M0 48 72 25 116 40 167 14 200 39V50H0Z" fill="#34575b" />
          </svg>
          <i></i>
        {/if}
        <em>{page + 1}</em>
      </div>
    </div>
    <button aria-label={"Página siguiente " + name} onclick={() => turn(1)}><ChevronRight size={17} /></button>
  </div>
  <small class="count" aria-live="polite">Vista previa · {page + 1} de {samples.length}</small>
  <label>Efecto de página {name}
    <select bind:value={settings.effect} onchange={async () => { await tick(); void turn(1); }}>
      {#each effects as effect}<option value={effect.id}>{effect.label}</option>{/each}
    </select>
  </label>
  <label><span>Duración <b>{settings.effect === "none" ? "Sin efecto" : settings.duration + " ms"}</b></span>
    <input type="range" min="100" max="600" step="50" disabled={settings.effect === "none"}
      aria-label={"Duración de página " + name} aria-valuetext={settings.duration + " ms"}
      {@attach rangeFill(settings.duration)} bind:value={settings.duration} onchange={() => void turn(1)} />
  </label>
  <button class="primary" onclick={() => turn(1)}>Probar {name}<ChevronRight size={16} /></button>
</section>

<style>
  .pageDemo h3 { display: flex; align-items: center; }
  .pageDemo h3 button { margin-left: auto; }
  .pageDemo h3 button :global(svg) { padding: 0; width: 16px; height: 16px; background: none; }
  .pageDemo button { justify-content: center; }
  .pageDemo button:not(.primary) { width: 32px; height: 32px; padding: 0; flex: none; }
  .stage {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    padding: 14px 10px; border: 1px solid var(--hair); border-radius: 14px;
    background: radial-gradient(ellipse at top, var(--tint), var(--bg));
  }
  .frame {
    --bg: #f7efdf;
    position: relative; width: min(100%, 225px); height: 162px;
    overflow: hidden; border-radius: 3px 6px 6px 3px; background: #dfd3bf;
    box-shadow: 1px 2px #c5baa6, 0 7px 16px #0003;
  }
  .samplePage {
    position: absolute; inset: 0; padding: 13px 10%; display: flex; flex-direction: column;
    gap: 7px; font: 13px/1.34 Georgia, serif; color: #372c22;
    background: linear-gradient(90deg,#0001,transparent 5%), var(--bg);
  }
  .samplePage small, .samplePage em { font: 600 9px "Segoe UI"; letter-spacing: .12em; color: #76522f; }
  .samplePage strong { font: 19px Georgia, serif; }
  .samplePage em { margin-top: auto; text-align: center; }
  .samplePage svg { width: 100%; height: 48px; }
  .samplePage i { height: 14px; background: repeating-linear-gradient(#65584466 0 2px,transparent 2px 6px); }
  .count { display: block; text-align: center; margin-top: 9px; opacity: .8; font-size: 12px; }
  .pageDemo label { display: grid; margin: 14px 0; }
  .pageDemo label span { display: flex; justify-content: space-between; }
  .pageDemo b { color: var(--accent); font-variant-numeric: tabular-nums; }
  .pageDemo :is(select, input, .primary) { width: 100%; margin: 0; }
  @container (min-width: 500px) and (max-width: 805px) {
    .pageDemo {
      display: grid;
      grid-template-columns: minmax(0, 56%) minmax(0, 1fr);
      column-gap: 16px;
      align-items: center;
    }
    .pageDemo h3 { grid-column: 1/-1; margin-bottom: 9px; }
    .stage { grid-column: 1; grid-row: 2/5; gap: 4px; padding: 9px 6px; }
    .samplePage { padding: 12px 8%; font-size: 12px; }
    .samplePage strong { font-size: 17px; }
    .count { grid-column: 1; grid-row: 5; margin-top: 5px; }
    .pageDemo label, .pageDemo .primary { grid-column: 2; margin: 0; }
  }
</style>
