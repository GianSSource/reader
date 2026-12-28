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
  } from "lucide-svelte";
  import Pulse from "./Pulse.svelte";
  import type {Item,Details} from "./smart";
  type Row = { id: number; title: string; seconds: number; cover?: string };
  let {
    books,info,items,
    count,
    notes,
    seconds,
    open,
    duration,
  }: {
    books:Item[];info:Details;items: Row[];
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
  let week = $derived.by(() => {
    const days = new Map<string, number>();
    for (const [, date, t] of activity)
      days.set(date, (days.get(date) || 0) + t);
    const today = new Date();
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate() - 6 + i,
      );
      return {
        label: d.toLocaleDateString("es", { weekday: "short" }),
        date: d.toLocaleDateString("es"),
        value: days.get(d.toLocaleDateString("sv-SE")) || 0,
      };
    });
  });
  let peak = $derived(Math.max(1, ...week.map((d) => d.value)));
  let percent = $derived(count ? Math.round((100 * items.length) / count) : 0);
  watchLoading(() => fetching && "Cargando estadísticas…");
</script>

<h1>Estadísticas de lectura</h1>
{#if !fetching && !error}<Pulse full rows={activity} {books} {info} {duration}/>{/if}
<div class="insights">
  <article class="hours featured">
    <h3><Clock3 />Tiempo de lectura</h3>
    <strong>{duration(seconds)}</strong><small>
      Tiempo en primer plano desde la v0.4
    </small>
  </article>
  <article class="opened">
    <h3><BookOpen />Libros abiertos</h3>
    <div class="fraction">
      <strong>{items.length}</strong> de {count}<span
        class="ring"
        style:--percent={percent + "%"}
      >
        {percent}%
      </span>
    </div>
  </article>
  <article class="notes">
    <h3><Bookmark />Notas y marcadores</h3>
    <strong>{notes}</strong>
  </article>
  <article class="weekly">
    <h3><ChartColumn />Últimos 7 días</h3>
    {#if error}<p>No se pudo cargar la actividad.</p>{:else}
      <b>{duration(week.reduce((t, d) => t + d.value, 0))}</b>
      <div class="bars">
        {#each week as d}
          <div
            title={d.date + " · " + duration(d.value)}
            aria-label={d.date + " · " + duration(d.value)}
            role="img"
          >
            <i
              style:height={Math.max(3, (d.value / peak) * 88) + "px"}
              class={{ empty: !d.value }}
            ></i>{d.label}
          </div>{/each}
      </div>
    {/if}
  </article>
  <article class="ranking">
    <h3><Library />Tiempo por libro</h3>
    {#each items as b}
      <button onclick={() => open(b.id)}>
        {#if b.cover}<img {@attach picture(b.cover)} alt="" />{:else}<BookOpen
          />{/if}
        <span>
          <span class="bookline">
            <b>{b.title}</b><small>{duration(b.seconds)}</small>
          </span>
          <progress
            max={Math.max(seconds, 1)}
            value={b.seconds}
            aria-label={"Tiempo de " + b.title}
          ></progress>
        </span>
        <ChevronRight />
      </button>
    {:else}<p>Abre un libro para empezar a registrar tu lectura.</p>{/each}
  </article>
</div>
