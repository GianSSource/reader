<script lang="ts">
  import { calendar, breakdown, type Activity } from "./insights";
  import { config } from "./workspace";
  import type { Item, Details } from "./smart";
  import { Flame, Target, CalendarDays, UserRound, Tags } from "lucide-svelte";
  let {
    rows,
    books,
    info,
    duration,
    full = false,
  }: {
    rows: Activity;
    books: Item[];
    info: Details;
    duration: (v: number) => string;
    full?: boolean;
  } = $props();
  const stats = $derived(calendar(rows));
  const key = $derived("folio.daily." + $config.name);
  let changed = $state(0);
  const goal = $derived.by(() => {
    changed;
    return Number(localStorage.getItem(key)) || 20;
  });
  const progress = $derived(
    Math.min(100, Math.floor((stats.today * 100) / (goal * 60))),
  );
</script>

<div class={{ pulse: true, full }}>
  <article class="goal96">
    <span class="tag96"><Target size={16} /> Objetivo diario</span>
    <div class="dial96" style:--arc={progress + "%"}><b>{progress}%</b></div>
    <div>
      {duration(stats.today)} de
      <select
        aria-label="Minutos diarios"
        value={goal}
        onchange={(e) => {
          localStorage.setItem(key, e.currentTarget.value);
          changed++;
        }}
      >
        {#each [5, 10, 15, 20, 30, 45, 60, 90, 120] as n}<option value={n}>
            {n} min
          </option>{/each}
      </select>
    </div>
    <span class="streak96">
      <Flame size={15} /> Racha de {stats.streak}
      {stats.streak === 1 ? "día" : "días"}
    </span>
  </article>
  {#if full}
    <article class="heat96 dataCard">
      <h2><CalendarDays />Últimas 26 semanas</h2>
      <div class="monthAxis" aria-hidden="true">
        {#each stats.cells as day, i}
          {#if day.month && i < 175}<span style:grid-column={String(i / 7 + 1)}>
              {day.month}
            </span>{/if}
        {/each}
      </div>
      <div class="cells96">
        {#each stats.cells as day}
          <i
            title={day.label + " · " + duration(day.time)}
            style:--intensity={day.time
              ? Math.min(100, 23 + (77 * day.time) / (60 * goal)) + "%"
              : "0%"}
          ></i>
        {/each}
      </div>
      <div class="scaleKey">
        Sin lectura <i></i><i></i><i></i><i></i> Meta diaria
      </div>
      <div class="figure96">
        {#each [["Este mes", duration(stats.monthly)], ["Días activos del mes", stats.active], ["Este año", duration(stats.annual)], ["Mejor racha", stats.best + (stats.best === 1 ? " día" : " días")]] as pair}
          <div>{pair[0]}<strong>{pair[1]}</strong></div>
        {/each}
      </div>
    </article>
    {#each ["author", "category"] as field}
      <article class="rank96 dataCard">
        <h2>
          {#if field === "author"}<UserRound />{:else}<Tags />{/if}
          Tiempo por {field === "author" ? "autor" : "categoría"}
        </h2>
        {#each breakdown(books, info, field === "author" ? "author" : "category") as [label, t]}
          <div><span>{label}</span><b>{duration(t)}</b></div>
        {:else}<p>Aún no hay tiempo registrado.</p>{/each}
      </article>
    {/each}
  {/if}
</div>
