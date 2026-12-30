<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { BookOpen, Book, Play, RotateCcw } from "lucide-svelte";
  import { rangeFill } from "./slider";
  import { animateCover, defaults, effects, motionKey, readMotion } from "./bookMotion";

  let { returning }: { returning: boolean } = $props();
  const name = $derived(returning ? "Cierre" : "Apertura");
  let settings = $state(untrack(() => readMotion(returning)));
  const media = matchMedia("(prefers-reduced-motion: reduce)");
  let reduced = $state(media.matches);
  let failed = $state(false);
  const off = $derived(settings.effect === "none");
  let finished = $state(false);
  let stage: HTMLDivElement;
  let jacket: HTMLDivElement;
  let veil: HTMLDivElement;
  let stop: (() => void) | undefined;
  onMount(() => {
    const update = () => { reduced = media.matches; stop?.(); };
    media.addEventListener("change", update);
    return () => { media.removeEventListener("change", update); stop?.(); };
  });
  $effect(() => {
    finished = false;
    const json = JSON.stringify(settings);
    stop?.();
    try {
      localStorage.setItem(motionKey(returning), json);
      failed = false;
    } catch { failed = true; }
  });
  function preview() {
    stop?.();
    if (off || reduced) return;
    const cancel = () => {
      if (stop !== cancel) return;
      stop = undefined;
      for (const animation of stage.getAnimations({ subtree: true })) animation.cancel();
    };
    finished = false;
    stop = cancel;
    const start = `translateX(${-stage.clientWidth * .29}px) scale(.48)`;
    const animation = animateCover(jacket, veil, start, "translateX(0px)", jacket.offsetWidth,
      returning, settings, () => {
        if (stop === cancel) finished = true;
        cancel();
      });
    animation.reveal?.();
  }
</script>

<section class="box6 motionCard" aria-label={name}>
  <h3>{#if returning}<Book />{:else}<BookOpen />{/if}{name}
    <small>{off || reduced ? "Sin movimiento" : Math.round((returning ? 610 : 710) / settings.speed) + " ms"}</small>
  </h3>
  <div class="sample" bind:this={stage} aria-hidden="true">
    <div class="shade" bind:this={veil}></div>
    <div class="paper"><span>Yachay</span></div>
    <div class={{ mini: true, revealed: returning !== finished }} bind:this={jacket}><img src="/yachay.png" alt="" />Yachay</div>
  </div>
  <label>Efecto de {name.toLowerCase()}
    <select bind:value={settings.effect}>
      {#each Object.entries(effects) as [id, label]}
        <option value={id}>{label}</option>
      {/each}
    </select>
  </label>
  <label>
    <span>Velocidad <b>{Number(settings.speed.toFixed(2)).toLocaleString("es")}×</b></span>
    <input type="range" min="0.5" max="2" step="0.1" disabled={off}
      aria-label={"Velocidad de " + name.toLowerCase()} aria-valuetext={settings.speed + "×"}
      {@attach rangeFill(settings.speed)} bind:value={settings.speed} />
  </label>
  <label>
    <span>Intensidad <b>{settings.intensity} %</b></span>
    <input type="range" min="25" max="125" step="5" disabled={off}
      aria-label={"Intensidad de " + name.toLowerCase()} aria-valuetext={settings.intensity + " %"}
      {@attach rangeFill(settings.intensity)} bind:value={settings.intensity} />
  </label>
  <div class="commands">
    <button class="primary" disabled={off || reduced} onclick={preview}><Play size={15} />Probar {name.toLowerCase()}</button>
    <button aria-label={"Restablecer " + name.toLowerCase()} onclick={() => settings = { ...defaults }}>
      <RotateCcw size={15} />Restablecer
    </button>
  </div>
  {#if reduced}<p role="status">El sistema tiene activado el movimiento reducido. Los efectos están en pausa.</p>{/if}
  {#if failed}<p role="alert">No se pudieron guardar los ajustes en este dispositivo.</p>{/if}
</section>

<style>
  h3 small {
    margin-left: auto;
    color: var(--accent);
    font: 500 12px "Segoe UI", sans-serif;
    font-variant-numeric: tabular-nums;
  }
  .mini.revealed { opacity: 0; }
  .motionCard .sample {
    position: relative;
    display: grid;
    place-items: center;
    height: clamp(128px, 22vh, 210px);
    border-radius: 14px;
    background: radial-gradient(ellipse at top, var(--tint), var(--bg));
    border: 1px solid var(--hair);
    overflow: hidden;
    margin-bottom: 18px;
  }
  .shade { position: absolute; inset: 0; background: #10101499; opacity: 0; }
  .paper, .mini {
    position: absolute;
    height: 74%;
    aspect-ratio: 2/3;
    border-radius: 2px 6px 6px 2px;
    box-shadow: 2px 1px #c4b9a3, 0 7px 14px #0003;
    display: grid;
    justify-items: center;
    align-content: center;
    font: 13px Georgia, serif;
  }
  .paper { background: #f8efdd; color: #372d24; grid-template-rows: auto 48%; }
  .paper::after {
    content: ""; margin-top: 12%; width: 72%; height: 100%;
    background: repeating-linear-gradient(#78685166 0 1px, transparent 1px 6px);
  }
  .mini {
    background: linear-gradient(90deg, #0003, transparent 4%, #fff2 6%, transparent 9%), var(--brand, #26303b);
    color: var(--on-brand, #fff); gap: 7px; transform-origin: left center;
  }
  .mini img { width: 50%; border-radius: 22%; }
  .motionCard label { display: grid; gap: 9px; margin: 14px 0; }
  label span, .commands { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  label b { font-variant-numeric: tabular-nums; color: var(--accent); }
  .motionCard :is(input, select) { width: 100%; margin: 0; }
  .commands { margin-top: 18px; flex-wrap: wrap; }
  .commands button { display: inline-flex; align-items: center; gap: 7px; justify-content: center; flex: 1; }
</style>
