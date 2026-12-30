<script lang="ts">
  import { onMount } from "svelte";
  import { invoke } from "@tauri-apps/api/core";
  import {
    BookOpen,
    ChevronLeft,
    ChevronRight,
    ArrowUpRight,
    Quote,
    CalendarDays,
    Sparkles,
    LibraryBig,
    ChartColumn,
  } from "lucide-svelte";
  import Pulse from "./Pulse.svelte";
  import { picture } from "./cache";
  import { config } from "./workspace";
  import { related, type Activity } from "./insights";
  import { titleOf, type Item, type Details } from "./smart";
  import { bookWheel } from "./bookWheel";
  let {
    books,
    info,
    show,
    read,
    go,
    duration,
    busy,
  }: {
    books: Item[];
    info: Details;
    show: (b: Item) => void;
    read: (b: Item) => void;
    go: (mode: string) => void;
    duration: (v: number) => string;
    busy: boolean;
  } = $props();
  const now = new Date(),
    hour = now.getHours();
  let activity = $state<Activity>(),
    error = $state(false),
    quote = $state<[number, string] | null>(null);
  onMount(() => {
    invoke<Activity>("activity")
      .then((r) => (activity = r || []))
      .catch(() => (error = true));
    invoke<[number, string] | null>("highlight")
      .then((r) => (quote = r))
      .catch(() => {});
  });
  const source = $derived(books.find((b) => b.id === quote?.[0]));
  const reading = $derived(
    books.filter((b) => b.total && b.pos + 1 < b.total).slice(0, 10),
  );
  const latest = $derived([...books].sort((a, b) => b.id - a.id).slice(0, 5));
  const picks = $derived(related(books, info));
  const unread = $derived(books.filter((b) => !b.total));
  let index = $state(0);
  const hero = $derived(reading[index] || reading[0] || latest[0]);
  export function currentHero() { return hero?.id; }
  export function restoreHero(id: number) {
    index = Math.max(0, reading.findIndex(b => b.id === id));
  }
  function move(step: number) {
    index = (index + step + reading.length) % reading.length;
  }
  const wheel = bookWheel(() => reading.length > 1, move);
</script>

{#snippet art(b: Item)}
  {#if info[b.id]?.cover}<img
      {@attach picture(info[b.id].cover)}
      alt=""
    />{:else}<span class="blank96">
      <BookOpen />{b.kind.toUpperCase()}
    </span>{/if}
{/snippet}
<div class="home96 preferences">
  <div class="prefHead">
    <div class="homeDate">
      <CalendarDays size={16} />
      {now.toLocaleDateString("es", {
        weekday: "long",
        day: "numeric",
        month: "long",
      })}
    </div>
    <h1>
      {hour < 6 || hour >= 20
        ? "Buenas noches"
        : hour < 13
          ? "Buenos días"
          : "Buenas tardes"}{$config.name === "Principal"
        ? ""
        : ", " + $config.name}
    </h1>
  </div>
  <div class="tiles96">
    <article class="hero96" {@attach wheel} data-book={hero?.id}>
      {#if hero}
        {#key hero.id}
          <button
            class="jacket96"
            aria-label={"Ver ficha de " + titleOf(hero, info)}
            onclick={() => show(hero)}
          >
            {@render art(hero)}
          </button>
          <div class="copy96">
            <div class="tag96">
              {reading.length ? "Continuar leyendo" : "En tu biblioteca"}
            </div>
            <h2 title={titleOf(hero, info)}>{titleOf(hero, info)}</h2>
            <p>{info[hero.id]?.author || hero.kind.toUpperCase()}</p>
            {#if hero.total}<div class="meter96">
                <progress
                  aria-label="Progreso del libro"
                  max={hero.total}
                  value={hero.pos + 1}
                ></progress>{Math.round((100 * (1 + hero.pos)) / hero.total)}%
              </div>{/if}
            <div class="links96">
              <button disabled={busy} onclick={() => read(hero)}>
                <BookOpen size={16} />{hero.total ? "Continuar" : "Leer"}
              </button>
              {#if reading.length > 1}
                <span class="slideNumber">
                  {reading.indexOf(hero) + 1} / {reading.length}
                </span>
                <button aria-label="Libro anterior" onclick={() => move(-1)}>
                  <ChevronLeft />
                </button>
                <button aria-label="Libro siguiente" onclick={() => move(1)}>
                  <ChevronRight />
                </button>
              {/if}
            </div>
          </div>
        {/key}
      {:else}<div>
          <h2>Tu primera lectura</h2>
          <p>Importa un EPUB o PDF desde la biblioteca.</p>
          <button onclick={() => go("all")}>
            Ir a Biblioteca <ArrowUpRight />
          </button>
        </div>{/if}
    </article>
    <div class="homeGoal">
      {#if activity}<Pulse
          rows={activity}
          {info}
          {books}
          {duration}
        />{:else}<article>
          {error ? "Actividad no disponible" : "Consultando actividad…"}
        </article>{/if}
      {#if activity}<button class="goalLink" onclick={() => go("stats")}>
          <ChartColumn size={15} /> Ver estadísticas
        </button>{/if}
    </div>
    {#if latest.length}
      <article class="latest96">
        <h2 class="tileTitle">
          <LibraryBig />Añadidos recientemente
          <button aria-label="Ir a la biblioteca" onclick={() => go("all")}>
            <ArrowUpRight size={17} />
          </button>
        </h2>
        <div class="strip96">
          {#each latest as b}<button
              data-book={b.id}
              title={titleOf(b, info)}
              onclick={() => show(b)}
            >
              {@render art(b)}<span>{titleOf(b, info)}</span>
            </button>{/each}
        </div>
      </article>
      <article class="picks96">
        <h2 class="tileTitle">
          <Sparkles />
          {picks.length
            ? "Para ti"
            : unread.length
              ? "Por descubrir"
              : "Para retomar"}
        </h2>
        {#each (picks.length ? picks : unread.length ? unread : books.filter((b) => b.id !== hero?.id)).slice(0, 3) as b}
          <button data-book={b.id} onclick={() => show(b)}>
            {@render art(b)}<span>
              {titleOf(b, info)}<small>
                {info[b.id]?.author || b.kind.toUpperCase()}
              </small>
            </span>
          </button>
        {:else}<p>Importa nuevos libros para descubrir más lecturas.</p>{/each}
      </article>
    {/if}
    {#if quote && source}<button class="quote96" onclick={() => go("notebook")}>
        <Quote /><span>{quote[1]}</span><small>
          {titleOf(source, info)}
        </small><ArrowUpRight size={17} />
      </button>{/if}
  </div>
</div>
