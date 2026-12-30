<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { BookOpen, Play, RotateCcw, Heart } from "lucide-svelte";
  import { groups, defaults, uiMotion, saveMotion, sectionFrames, themeEasing, easing, type Group } from "./uiMotion";
  import { rangeFill } from "./slider";

  let { group }: { group: Group } = $props();
  const title = $derived(groups[group].name);
  const label = $derived(title.toLowerCase());
  let settings = $state(untrack(() => ({ ...uiMotion[group] })));
  let failed = $state(false);
  const off = $derived(settings.effect === "none");
  const media = matchMedia("(prefers-reduced-motion: reduce)");
  let reduced = $state(media.matches);
  let scene: HTMLDivElement;
  let animations: Animation[] = [];
  function stop() {
    for (const animation of animations) animation.cancel();
    animations = [];
  }
  onMount(() => {
    const update = () => { reduced = media.matches; stop(); };
    media.addEventListener("change", update);
    return () => { media.removeEventListener("change", update); stop(); };
  });
  $effect(() => {
    stop();
    failed = !saveMotion(group, settings);
  });

  function preview() {
    stop();
    if (reduced || off) return;
    const duration = 220 / settings.speed;
    const strength = settings.intensity / 100;
    if (group === "sections") {
      animations.push(scene.animate(sectionFrames(settings), { duration, easing }));
    } else if (group === "themes") {
      const previous = scene.querySelector(".previous")!;
      const sweep = settings.effect === "sweep";
      const frames = sweep
        ? [{ opacity: 1, clipPath: "inset(0)" }, { opacity: 0, clipPath: `inset(0 0 0 ${80 * strength}%)` }]
        : [{ opacity: Math.min(1, strength) }, { opacity: 0 }];
      animations.push(previous.animate(frames, { duration, easing: themeEasing(settings) }));
    } else {
      const card = scene.querySelector(".demoBook")!;
      animations.push(card.animate([
        { transform: "none" },
        { transform: `translateY(${-5 * strength}px) scale(${1 + .04 * strength})`, offset: .4 },
        { transform: `scale(${1 - .04 * strength})`, offset: .8 },
        { transform: "none" }
      ], { duration: 640 / settings.speed, easing: "ease-in-out" }));
      if (settings.effect === "full") {
        animations.push(card.querySelector("i")!.animate({ translate: ["-100% 0", "100% 0"] },
          { duration: 540 / settings.speed, easing: "ease-out" }));
      }
    }
  }
</script>

{#snippet example()}
  <div class="demoBook">
    <img src="/yachay.png" alt="" />
    <div><b>Mi biblioteca</b><span></span><span></span></div>
    <Heart size={18} /><i></i>
  </div>
{/snippet}
<div class="prefs6 settings">
  <section class="box6 uiCard">
    <h3><BookOpen />{title}</h3>
    <div class="scene" bind:this={scene} aria-hidden="true">
      {@render example()}
      {#if group === "themes"}<div class="previous">{@render example()}</div>{/if}
    </div>
    <p>{group === "sections" ? "Al cambiar de sección, pestaña o vista de la biblioteca."
      : group === "themes" ? "Al cambiar la paleta o alternar entre claro y oscuro."
      : "Al pasar el cursor o pulsar botones, tarjetas y portadas. También se aplica a menús y controles."}</p>
    <button class="primary" disabled={reduced || off} onclick={preview}><Play size={15} />Probar {label}</button>
    {#if reduced}<p role="status">El sistema tiene activado el movimiento reducido. Los efectos están en pausa.</p>{/if}
  </section>
  <section class="box6 uiCard controls">
    <h3>Personalización</h3>
    <label>Efecto de {label}
      <select bind:value={settings.effect}>
        {#each Object.entries(groups[group].effects) as [value, name]}
          <option {value}>{name}</option>
        {/each}
        <option value="none">Sin animación</option>
      </select>
    </label>
    <label>
      <span>Velocidad <b>{settings.speed.toLocaleString("es")}×</b></span>
      <input aria-label={"Velocidad de " + label} aria-valuetext={settings.speed + "×"} type="range"
        min=".5" max="2" step=".1" disabled={off} {@attach rangeFill(settings.speed)} bind:value={settings.speed} />
    </label>
    <label>
      <span>Intensidad <b>{settings.intensity} %</b></span>
      <input aria-label={"Intensidad de " + label} aria-valuetext={settings.intensity + " %"} type="range"
        min="25" max="125" step="5" disabled={off} {@attach rangeFill(settings.intensity)} bind:value={settings.intensity} />
    </label>
    <button onclick={() => settings = defaults(group)}><RotateCcw size={15} />Restablecer {label}</button>
    {#if failed}<p role="alert">No se pudieron guardar los ajustes en este dispositivo.</p>{/if}
  </section>
</div>

<style>
  .controls button { white-space: normal; }
  .uiCard { display: flex; flex-direction: column; }
  .uiCard label { display: grid; margin-bottom: 17px; }
  .uiCard :is(select, input) { width: 100%; margin: 0; }
  label span { display: flex; justify-content: space-between; }
  label b { color: var(--accent); font-variant-numeric: tabular-nums; }
  .uiCard button { margin-top: auto; width: 100%; justify-content: center; gap: 7px; }
  .scene, .previous { display: grid; place-items: center; background: var(--bg); }
  .scene {
    min-height: 155px; flex: 1; position: relative; overflow: hidden;
    border-radius: 15px; border: 1px solid var(--hair);
    background: radial-gradient(ellipse at top, var(--tint), var(--bg));
  }
  .previous { position: absolute; inset: 0; opacity: 0; background: var(--ink); }
  .previous .demoBook { background: var(--ink); color: var(--bg); border-color: currentColor; }
  .demoBook {
    position: relative; display: flex; align-items: center; gap: 14px; overflow: hidden;
    width: min(84%, 280px); padding: 14px; border-radius: 13px; background: var(--surface);
    box-shadow: 0 8px 22px #0002; border: 1px solid var(--hair);
  }
  .demoBook img { width: 45px; border-radius: 10px; }
  .demoBook div { flex: 1; font: 16px Georgia, serif; }
  .demoBook span { display: block; height: 4px; margin-top: 7px; background: currentColor; opacity: .18; border-radius: 4px; }
  .demoBook span:last-child { width: 65%; }
  .demoBook i { position: absolute; inset: 0; translate: -100% 0; background: linear-gradient(115deg, transparent 25%, #fff4, transparent 75%); }
</style>
