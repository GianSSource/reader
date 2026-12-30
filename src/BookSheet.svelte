<script lang="ts">
  import { tick } from "svelte";
  import {
    BookOpen,
    Star,
    Heart,
    X,
    Pencil,
    Info,
    Trash2,
  } from "lucide-svelte";
  import { picture } from "./cache";
  import { related } from "./insights";
  import { titleOf, type Item, type Details } from "./smart";
  let {
    books,
    info,
    read,
    edit,
    remove,
    favorite,
    rate,
    duration,
    busy,
  }: {
    books: Item[];
    info: Details;
    read: (b: Item) => void;
    edit: (b: Item) => void;
    remove: (b: Item) => void;
    favorite: (b: Item) => void;
    rate: (id: number, n: number) => Promise<void>;
    duration: (v: number) => string;
    busy: boolean;
  } = $props();
  let panel: HTMLDialogElement, menu: HTMLDialogElement;
  let detailed = $state(false);
  let id = $state<number>(),
    saving = $state(false),
    error = $state("");
  const book = $derived(books.find((b) => b.id === id));
  const data = $derived(book && info[book.id]);
  const stars = $derived(Number(data?.rating || 0));
  const more = $derived(book ? related(books, info, book) : []);
  function close() {
    menu.close();
    panel.close();
  }
  export async function show(b: Item, event?: MouseEvent) {
    if (saving || busy) return;
    menu.close();
    detailed = !event;
    id = b.id;
    error = "";
    await tick();
    if (event) {
      menu.showModal();
      menu.style.left =
        Math.max(
          8,
          Math.min(event.clientX, innerWidth - menu.offsetWidth - 8),
        ) + "px";
      menu.style.top =
        Math.max(
          8,
          Math.min(event.clientY, innerHeight - menu.offsetHeight - 8),
        ) + "px";
    } else {
      if (!panel.open) panel.showModal();
      panel.scrollTop = 0;
    }
  }
  function outside(node: HTMLDialogElement) {
    const dismiss = (e: MouseEvent) => {
      if (e.target === node) {
        const r = node.getBoundingClientRect();
        if (
          e.clientX < r.left ||
          e.clientX > r.right ||
          e.clientY < r.top ||
          e.clientY > r.bottom
        )
          node.close();
      }
    };
    node.addEventListener("click", dismiss);
    return () => node.removeEventListener("click", dismiss);
  }
  async function vote(b: Item, n: number) {
    saving = true;
    error = "";
    try {
      await rate(b.id, n);
    } catch (e) {
      error = String(e);
    } finally {
      saving = false;
    }
  }
</script>

{#snippet actions(b: Item)}
  <button
    class="primary"
    disabled={busy || saving}
    onclick={() => {
      read(b);
      close();
    }}
  >
    <BookOpen />{b.total ? "Continuar leyendo" : "Empezar a leer"}
  </button>
  <button disabled={busy || saving} onclick={() => favorite(b)}>
    <Heart fill={b.fav ? "currentColor" : "none"} />{b.fav
      ? "Quitar de favoritos"
      : "Añadir a favoritos"}
  </button>
  <button
    disabled={busy || saving}
    onclick={() => {
      close();
      edit(b);
    }}
  >
    <Pencil />Editar ficha
  </button>
{/snippet}
<dialog
  class="menu96"
  aria-label="Acciones del libro"
  bind:this={menu}
  {@attach outside}
>
  {#if book}
    <div class="menuTitle" title={titleOf(book, info)}>{titleOf(book, info)}</div>
    <button onclick={() => show(book!)}><Info />Ver ficha</button>
    {@render actions(book)}
    <button
      onclick={() => {
        close();
        remove(book!);
      }}
    >
      <Trash2 />Quitar de la biblioteca
    </button>
  {/if}
</dialog>
<dialog
  class="sheet96"
  aria-label="Ficha del libro"
  bind:this={panel}
  onclose={() => (detailed = false)}
  {@attach outside}
>
  {#if detailed && book}
    <div class="banner96">
      {#if data?.cover}<img
          class="wash96"
          {@attach picture(data.cover)}
          alt=""
        />{/if}
      <button
        class="close96"
        aria-label="Cerrar ficha"
        onclick={() => panel.close()}
      >
        <X />
      </button>
      <button
        class="jacket96"
        data-jacket={book.id}
        aria-label="Leer libro"
        disabled={busy || saving}
        onclick={() => {
          read(book!);
          close();
        }}
      >
        {#if data?.cover}<img
            {@attach picture(data.cover)}
            alt=""
          />{:else}<span class="blank96">
            <BookOpen />{book.kind.toUpperCase()}
          </span>{/if}
      </button>
      <div class="copy96">
        <div class="tag96">
          {[book.kind.toUpperCase(), data?.category, data?.series, data?.volume]
            .filter(Boolean)
            .join(" · ")}
        </div>
        <h2>{titleOf(book, info)}</h2>
        <p>{data?.author || "Autor desconocido"}</p>
        {#if data?.artist || data?.genres || data?.publication}
          <p>{[data.artist && "Ilustración de "+data.artist, data.genres, data.publication].filter(Boolean).join(" · ")}</p>
        {/if}
        <div class="stars96">
          {#each [1, 2, 3, 4, 5] as n}
            <button
              aria-label={"Valorar con " + n}
              aria-pressed={n === stars}
              disabled={saving}
              onclick={() => vote(book!, n)}
            >
              <Star fill={n <= stars ? "#ffda88" : "none"} />
            </button>
          {/each}
          {#if stars}<button disabled={saving} onclick={() => vote(book!, 0)}>
              Quitar valoración
            </button>{/if}
        </div>
        {#if error}<p role="alert">{error}</p>{/if}
        {#if book.total}<div class="meter96">
            <progress aria-label="Avance del libro" max={book.total} value={book.pos + 1}
            ></progress>{Math.round((100 * (book.pos + 1)) / book.total)}% · {duration(
              book.seconds || 0,
            )} leídos{#if book.pos >= 1 && book.pos + 1 < book.total && (book.seconds || 0) >= 60}<span
                title="Estimación según el tiempo acumulado y la posición actual"
              >
                ≈ {duration(
                  Math.ceil(
                    ((book.seconds || 0) * (book.total - book.pos - 1)) /
                      (book.pos + 1),
                  ),
                )} restantes
              </span>{/if}
          </div>{/if}
      </div>
    </div>
    <div class="body96">
      <div class="actions96">{@render actions(book)}</div>
      <p>
        {[
          data?.publisher,
          data?.year,
          data?.language,
          data?.isbn && "ISBN " + data.isbn,
          ...(data?.collections || []),
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {#if data?.summary}<h3>Sinopsis</h3>
        <p>{data.summary}</p>{/if}
      {#if more.length}<h3>Lecturas relacionadas</h3>
        <div class="strip96">
          {#each more as b}<button disabled={saving} onclick={() => show(b)}>
              {#if info[b.id]?.cover}<img
                  {@attach picture(info[b.id].cover)}
                  alt=""
                />{:else}<span class="blank96"><BookOpen /></span>{/if}<span>
                {titleOf(b, info)}
              </span>
            </button>{/each}
        </div>
      {/if}
    </div>
  {/if}
</dialog>
