<script lang="ts">
  import HomeEditor from "./HomeEditor.svelte";
  import { loadHome, saveHome, spans } from "./homeLayout";
  import { SlidersHorizontal, Heart } from "lucide-svelte";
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
  let saved = $state<string[]>();
  let draft = $state<string[]>();
  const profile = $derived($config.name);
  const layout = $derived(saved ?? loadHome(profile));
  const order = $derived(draft ?? layout);
  const visible = $derived(
    order.filter((id) =>
      id === "quote"
        ? quote && source
        : ["latest", "picks"].includes(id)
          ? books.length
          : true,
    ),
  );
  const widths = $derived(spans(visible));
  const favorites = $derived(books.filter((b) => b.fav).slice(0, 5));
  const needsGoal = $derived(order.includes("goal"));
  const needsQuote = $derived(order.includes("quote"));

  function finish(commit: boolean) {
    if (commit && draft) {
      try {
        saveHome(profile, draft);
        saved = [...draft];
      } catch {
        return false;
      }
    }
    draft = undefined;
    return true;
  }

  $effect(() => {
    if (!needsGoal) return;
    let active = true;
    error = false;
    invoke<Activity>("activity")
      .then((rows) => {
        if (active) activity = rows || [];
      })
      .catch(() => {
        if (active) error = true;
      });
    return () => {
      active = false;
    };
  });
  $effect(() => {
    if (!needsQuote) return;
    let active = true;
    invoke<[number, string] | null>("highlight")
      .then((row) => {
        if (active) quote = row;
      })
      .catch(() => {
        if (active) quote = null;
      });
    return () => {
      active = false;
    };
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
  export function currentHero() {
    return hero?.id;
  }
  export function restoreHero(id: number) {
    index = Math.max(
      0,
      reading.findIndex((b) => b.id === id),
    );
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
    <button
      class="editHome"
      aria-label="Personalizar Inicio"
      onclick={() => (draft = [...layout])}
    >
      <SlidersHorizontal size={16} /> Personalizar
    </button>
  </div>
  {#if draft}
    <HomeEditor bind:items={draft} {profile} {finish} />
  {/if}
  <div class="tiles96">
    {#each visible as id, i (id)}
      {#if id === "reading"}
        <article
          style:--span={widths[i]}
          class="hero96"
          {@attach wheel}
          data-book={hero?.id}
        >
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
                    ></progress>{Math.round(
                      (100 * (1 + hero.pos)) / hero.total,
                    )}%
                  </div>{/if}
                <div class="links96">
                  <button disabled={busy} onclick={() => read(hero)}>
                    <BookOpen size={16} />{hero.total ? "Continuar" : "Leer"}
                  </button>
                  {#if reading.length > 1}
                    <span class="slideNumber">
                      {reading.indexOf(hero) + 1} / {reading.length}
                    </span>
                    <button
                      aria-label="Libro anterior"
                      onclick={() => move(-1)}
                    >
                      <ChevronLeft />
                    </button>
                    <button
                      aria-label="Libro siguiente"
                      onclick={() => move(1)}
                    >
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
      {:else if id === "goal"}
        <div style:--span={widths[i]} class="homeGoal">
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
      {:else if id === "latest" || id === "favorites"}
        <article
          style:--span={widths[i]}
          class={{ latest96: true, favorites: id === "favorites" }}
        >
          <h2 class="tileTitle">
            {#if id === "favorites"}<Heart />Favoritos{:else}<LibraryBig
              />Añadidos recientemente{/if}
            <button
              aria-label={id === "favorites"
                ? "Ver favoritos"
                : "Ir a la biblioteca"}
              onclick={() => go(id === "favorites" ? "fav" : "all")}
            >
              <ArrowUpRight size={17} />
            </button>
          </h2>
          <div class="strip96">
            {#each id === "favorites" ? favorites : latest as b}<button
                data-book={b.id}
                title={titleOf(b, info)}
                onclick={() => show(b)}
              >
                {@render art(b)}<span>{titleOf(b, info)}</span>
              </button>{:else}<p>
                Marca un libro con el corazón para verlo aquí.
              </p>{/each}
          </div>
        </article>
      {:else if id === "picks"}
        <article style:--span={widths[i]} class="picks96">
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
          {:else}<p>
              Importa nuevos libros para descubrir más lecturas.
            </p>{/each}
        </article>
      {:else if quote && source}<button
          class="quote96"
          onclick={() => go("notebook")}
        >
          <Quote /><span>{quote[1]}</span><small>
            {titleOf(source, info)}
          </small><ArrowUpRight size={17} />
        </button>{/if}
    {:else}
      <div class="emptyHome">
        <BookOpen size={28} />
        <h2>
          {order.length
            ? "Todavía no hay contenido para estos módulos"
            : "Tu inicio está vacío"}
        </h2>
        <button onclick={() => go("all")}>
          Ir a Biblioteca <ArrowUpRight size={16} />
        </button>
      </div>
    {/each}
  </div>
</div>

<style>
  .home96 .editHome {
    order: 2;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 9px 14px;
    background: var(--surface);
    color: var(--ink);
    border: 1px solid var(--hair);
    font-size: 13px;
    border-radius: 12px;
  }
  .home96 .editHome:hover {
    background: var(--tint);
  }
  .homeDate {
    margin-left: auto;
  }
  .home96 .tiles96 {
    grid-template-columns: repeat(6, minmax(0, 1fr));
  }
  .home96 .tiles96 > * {
    grid-column: span var(--span, 6);
    min-width: 0;
  }
  .strip96 p {
    grid-column: 1/-1;
  }
  .emptyHome {
    display: grid;
    justify-items: center;
    gap: 12px;
    text-align: center;
    padding: 10vh 0;
  }
  .emptyHome h2 {
    font:
      normal 24px Georgia,
      serif;
  }
  .emptyHome button {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--ink);
  }
  @container (max-width:800px) {
    .home96 .tiles96 > * {
      grid-column: 1/-1;
    }
    .homeDate {
      display: none;
    }
  }
</style>
