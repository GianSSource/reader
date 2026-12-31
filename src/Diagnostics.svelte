<script lang="ts">
  import { Activity, RefreshCw } from "lucide-svelte";
  import { onMount } from "svelte";
  import {
    sample,
    historySamples,
    metricError,
    MiB,

  } from "./performance";
  onMount(() => {
    void sample();
  });
  const current = $derived($historySamples.at(-1));
  const previous = $derived($historySamples.at(-2));
  const values = $derived(
    $historySamples.map((s) => (s.app.private + s.web.private) / MiB),
  );
  const peak = $derived(Math.max(1, ...values));
  const cpu = $derived(
    current &&
      previous &&
      current.at - previous.at >= 1000 &&
      current.web.processes === previous.web.processes
      ? ((current.web.cpuMs +
          current.app.cpuMs -
          previous.web.cpuMs -
          previous.app.cpuMs) *
          100) /
          (current.at - previous.at)
      : -1,
  );
  const mib = (n: number) => Math.round(n / MiB) + " MiB";
</script>

<section class="box6 diagnostics" aria-label="Diagnóstico de rendimiento">
  <header>
    <h3><Activity size={18} /> Rendimiento</h3>
    <button onclick={() => sample()}>
      <RefreshCw size={14} />Actualizar medición
    </button>
  </header>
  {#if $metricError}<p role="status">{$metricError}</p>{/if}
  {#if current}
    <dl>
      <div>
        <dt>RAM de Yachay</dt>
        <dd>{mib(current.app.working)}</dd>
      </div>
      <div>
        <dt>RAM de WebView2</dt>
        <dd>{mib(current.web.working)}</dd>
      </div>
      <div>
        <dt>RAM disponible</dt>
        <dd>{mib(current.available)}</dd>
      </div>
      <div>
        <dt>CPU · un núcleo</dt>
        <dd>{cpu >= 0 ? cpu.toFixed(1) + " %" : "—"}</dd>
      </div>
    </dl>
    <p>
      Memoria privada conjunta · {Math.round(values.at(-1)!)} MiB actuales · pico
      de {Math.round(peak)} MiB
    </p>
    <svg viewBox="0 0 480 44" preserveAspectRatio="none" aria-hidden="true">
      {#each values as value, i}
        <rect
          x={(i * 480) / values.length}
          y={44 - (value / peak) * 42}
          width={Math.min(16, 480 / values.length)}
          height={(value / peak) * 42}
          rx="1"
        />
      {/each}
    </svg>
    <p>
      {values.length} muestras desde {new Date(
        $historySamples[0].at,
      ).toLocaleTimeString()} · {current.web.processes} procesos WebView2 · Caché
      {current.reduced ? "reducida" : "normal"}
    </p>
    <small>
      Una muestra por minuto con la ventana visible. Se conservan las últimas
      480 en memoria. La RAM incluye páginas compartidas. La CPU puede superar
      el 100 % al usar varios núcleos.
    </small>
  {:else if !$metricError}<p role="status">Midiendo el consumo…</p>{/if}
</section>

<style>
  .diagnostics {
    margin-block: 16px;
    display: grid;
    gap: 12px;
  }
  header,
  button {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  header {
    justify-content: space-between;
  }
  .diagnostics :is(h3, dl, dd, p) {
    margin: 0;
  }
  dl {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(128px, 1fr));
    gap: 12px;
  }
  dt,
  small {
    font-size: 12px;
    opacity: 0.82;
  }
  dd {
    font-size: 21px;
    font-variant-numeric: tabular-nums;
  }
  svg {
    width: 100%;
    height: 44px;
    fill: currentColor;
    opacity: 0.68;
    background: color-mix(in srgb, currentColor 6%, transparent);
    border-radius: 5px;
  }
</style>
