<script lang="ts">
  import { onMount } from "svelte";
  import { invoke } from "@tauri-apps/api/core";
  import {
    BookOpen,
    CalendarDays,
    ChevronLeft,
    ChevronRight,
    Clock3,
    Library,
    CalendarCheck,
  } from "lucide-svelte";
  import { watchLoading } from "./loading.svelte";
  import { stamp, type Activity } from "./insights";
  import { titleOf, type Item, type Details } from "./smart";
  import { picture } from "./cache";
  let {
    books,
    info,
    open,
    duration,
  }: {
    books: Item[];
    info: Details;
    open: (id: number) => void;
    duration: (t: number) => string;
  } = $props();
  const now = new Date();
  const today = stamp(now);
  const dateText = (d: string) =>
    new Date(d + "T12:00:00").toLocaleDateString("es", {
      day: "numeric",
      month: "long",
    });
  const titles = $derived(new Map(books.map((b) => [b.id, titleOf(b, info)])));
  let month = $state(new Date(now.getFullYear(), now.getMonth(), 1));
  let selected = $state("");
  let rows = $state<Activity>([]);
  let loading = $state(true),
    failed = $state(false);
  async function load() {
    failed = false;
    loading = true;
    try {
      rows = await invoke<Activity>("activity");
    } catch {
      failed = true;
    } finally {
      loading = false;
    }
  }
  onMount(() => {
    void load();
  });
  watchLoading(() => loading && "Cargando historial…");
  const monthKey = $derived(stamp(month).slice(0, 7));
  const current = $derived(monthKey === today.slice(0, 7));
  const monthLabel = $derived(
    month.toLocaleDateString("es", { month: "long", year: "numeric" }),
  );
  const dates = $derived(
    Array.from(
      {
        length: new Date(
          month.getFullYear(),
          month.getMonth() + 1,
          0,
        ).getDate(),
      },
      (_, i) => monthKey + "-" + String(i + 1).padStart(2, "0"),
    ),
  );
  const entries = $derived(
    rows.filter(
      ([, d, t]) => t > 0 && d <= today && d.startsWith(monthKey + "-"),
    ),
  );
  const totals = $derived.by(() => {
    const map = new Map<string, number>();
    for (const [, d, t] of entries) map.set(d, (map.get(d) || 0) + t);
    return map;
  });
  const days = $derived(dates.map((d) => ({ d, time: totals.get(d) || 0 })));
  const peak = $derived(Math.max(1, ...totals.values()));
  const visible = $derived(
    selected ? entries.filter(([, d]) => d === selected) : entries,
  );
  const numBooks = $derived(new Set(entries.map(([id]) => id)).size);
  function move(step: number) {
    month = new Date(month.getFullYear(), month.getMonth() + step, 1);
    selected = "";
  }
  function showToday() {
    month = new Date(now.getFullYear(), now.getMonth(), 1);
    selected = today;
  }
  function exact(seconds: number) {
    return seconds >= 3600
      ? duration(seconds)
      : seconds < 60
        ? seconds + " s"
        : Math.floor(seconds / 60) +
          " min" +
          (seconds % 60 ? " " + (seconds % 60) + " s" : "");
  }
</script>

<div class="preferences readingData historyPage">
  <div class="prefHead">
    <h1>Historial de lectura</h1>
    <div
      class="prefNav monthNav"
      role="group"
      aria-label="Navegación del historial"
    >
      <button onclick={showToday} aria-pressed={selected === today}>Hoy</button>
      <button aria-label="Mes anterior" onclick={() => move(-1)}>
        <ChevronLeft size={16} />
      </button>
      <span aria-live="polite">{monthLabel}</span>
      <button
        aria-label="Mes siguiente"
        disabled={current}
        onclick={() => move(1)}
      >
        <ChevronRight size={16} />
      </button>
    </div>
  </div>
  {#if failed}
    <p role="alert">No se pudo cargar el historial.</p>
    <button class="primary" onclick={load}>Reintentar</button>
  {:else if !loading}
    <dl class="dataBanner" aria-label={"Resumen de " + monthLabel}>
      <div>
        <dt><Clock3 />Tiempo del mes</dt>
        <dd>{duration(entries.reduce((sum, [, , t]) => sum + t, 0))}</dd>
      </div>
      <div>
        <dt><CalendarCheck />Días activos</dt>
        <dd>{totals.size}<small> de {dates.length}</small></dd>
      </div>
      <div>
        <dt><Library />Libros con actividad</dt>
        <dd>{numBooks}</dd>
      </div>
    </dl>
    <div class="historyGrid">
      <section class="dataCard monthCard">
        <h2><CalendarDays />Calendario</h2>
        <div class="monthGrid">
          {#each ["L", "M", "X", "J", "V", "S", "D"] as letter}<small>
              {letter}
            </small>{/each}
          {#each days as { d, time }, i}
            <button
              class={{ read6: time > 0 }}
              style:grid-column={i === 0
                ? String(((month.getDay() + 6) % 7) + 1)
                : "auto"}
              style:--amount={Math.round(12 + (time / peak) * 29) + "%"}
              aria-label={dateText(d) + " · " + exact(time)}
              title={dateText(d) + " · " + exact(time)}
              aria-current={d === today ? "date" : undefined}
              aria-pressed={selected === d}
              disabled={d > today}
              onclick={() => (selected = selected === d ? "" : d)}
            >
              {i + 1}
            </button>
          {/each}
        </div>
        <div class="scaleKey">
          Menos tiempo <i></i><i></i><i></i><i></i> Más tiempo
        </div>
      </section>
      <section class="dataCard logCard">
        <div class="logTitle">
          <h2 aria-live="polite">
            <BookOpen />{selected ? dateText(selected) : "Lecturas del mes"}
          </h2>
          {#if selected}<button onclick={() => (selected = "")}>
              Ver todo el mes
            </button>{/if}
        </div>
        {#key monthKey + selected}
          <div class="dataList">
            {#each visible as [id, d, t]}
              <button class="entry6" onclick={() => open(id)}>
                {#if info[id]?.cover}<img
                    {@attach picture(info[id].cover!)}
                    alt=""
                  />{:else}<BookOpen size={23} />{/if}
                <span>
                  <b>{titles.get(id) || "Libro"}</b><small>
                    {dateText(d)}{info[id]?.author
                      ? " · " + info[id].author
                      : ""}
                  </small>
                </span>
                <time datetime={"PT" + t + "S"}>{exact(t)}</time><ChevronRight
                  size={15}
                />
              </button>
            {:else}<p class="emptyData">
                {selected
                  ? "No hay lecturas este día."
                  : "No hay lecturas este mes."}
              </p>{/each}
          </div>
        {/key}
      </section>
    </div>
  {/if}
</div>
