<script lang="ts">
  import { watchLoading } from "./loading.svelte";
  import { picture } from "./cache";
  import { invoke } from "@tauri-apps/api/core";
  import { onMount } from "svelte";
  import {
    Clock3,
    BookOpen,
    Bookmark,
    ChartColumn,
    Library,
    ChevronRight,
    CalendarDays,
  } from "lucide-svelte";
  import Pulse from "./Pulse.svelte";
  import type { Item, Details } from "./smart";
  type Row = { id: number; title: string; seconds: number; cover?: string };
  let {
    books,
    info,
    items,
    showHistory,
    count,
    notes,
    seconds,
    open,
    duration,
  }: {
    books: Item[];
    info: Details;
    items: Row[];
    showHistory: () => void;
    count: number;
    notes: number;
    seconds: number;
    open: (id: number) => void;
    duration: (t: number) => string;
  } = $props();
  let activity = $state<[number, string, number][]>([]),
    error = $state(false);
  let fetching = $state(true);
  onMount(() => {
    invoke<[number, string, number][]>("activity")
      .then((rows) => (activity = rows))
      .catch(() => (error = true))
      .finally(() => (fetching = false));
  });
  let range = $state(7);
  let period = $derived.by(() => {
    const days = new Map<string, number>();
    for (const [, date, t] of activity)
      if (t > 0) days.set(date, (days.get(date) || 0) + t);
    const today = new Date();
    return Array.from({ length: range }, (_, i) => {
      const d = new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate() - range + 1 + i,
      );
      return {
        label:
          range === 30
            ? i === 29 || i % 5 === 0
              ? String(d.getDate())
              : ""
            : d.toLocaleDateString("es", { weekday: "short" }),
        date: d.toLocaleDateString("es"),
        value: days.get(d.toLocaleDateString("sv-SE")) || 0,
      };
    });
  });
  let peak = $derived(Math.max(1, ...period.map((d) => d.value)));

  watchLoading(() => fetching && "Cargando estadísticas…");
</script>

<div class="preferences readingData statsPage">
  <div class="prefHead">
    <h1>Estadísticas de lectura</h1>
    <button class="historyLink" onclick={showHistory}>
      <CalendarDays size={16} />Ver historial<ChevronRight size={14} />
    </button>
  </div>
  <dl class="dataBanner" aria-label="Totales de la biblioteca">
    <div>
      <dt><Clock3 />Tiempo de lectura</dt>
      <dd>{duration(seconds)}</dd>
    </div>
    <div>
      <dt><BookOpen />Libros abiertos</dt>
      <dd>
        {items.length}<small>
          de {count} · {count ? Math.round((items.length * 100) / count) : 0}%
        </small>
      </dd>
    </div>
    <div>
      <dt><Bookmark />Notas y marcadores</dt>
      <dd>{notes}</dd>
    </div>
  </dl>
  <div class="statsGrid">
    {#if !fetching && !error}<Pulse
        full
        rows={activity}
        {books}
        {info}
        {duration}
      />{/if}
    <article class="dataCard trendCard">
      <div class="trendTitle">
        <h2><ChartColumn />Actividad reciente</h2>
        <div class="prefNav" role="group" aria-label="Periodo de la gráfica">
          {#each [7, 30] as n}<button
              aria-pressed={range === n}
              onclick={() => (range = n)}
            >
              {n} días
            </button>{/each}
        </div>
      </div>
      {#if error}<p role="alert">
          No se pudo cargar la actividad.
        </p>{:else if !fetching}
        <strong aria-live="polite">
          {duration(period.reduce((t, d) => t + d.value, 0))}
        </strong>
        <div class="trendBars">
          {#each period as d}
            <div
              role="img"
              title={d.date + " · " + duration(d.value)}
              aria-label={d.date + " · " + duration(d.value)}
            >
              <i
                style:height={Math.max(3, (d.value / peak) * 102) + "px"}
                class={{ empty: !d.value }}
              ></i>
              <small>{d.label}</small>
            </div>
          {/each}
        </div>
      {/if}
    </article>
    <article class="dataCard bookTimes">
      <h2><Library />Tiempo por libro</h2>
      <div class="dataList">
        {#each items as b}
          <button onclick={() => open(b.id)}>
            {#if b.cover}<img
                {@attach picture(b.cover)}
                alt=""
              />{:else}<BookOpen size={22} />{/if}
            <span>
              <b>{b.title}</b>
              <progress
                max={Math.max(seconds, 1)}
                value={b.seconds}
                aria-label={"Tiempo de " + b.title}
              ></progress>
            </span>
            <time datetime={"PT" + b.seconds + "S"}>
              {duration(b.seconds)}
            </time><ChevronRight size={15} />
          </button>
        {:else}<p class="emptyData">
            Abre un libro para empezar a registrar tu lectura.
          </p>{/each}
      </div>
    </article>
  </div>
</div>
