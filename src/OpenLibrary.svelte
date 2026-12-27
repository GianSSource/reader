<script lang="ts">
  import { watchLoading } from "./loading.svelte";
  import { invoke } from "@tauri-apps/api/core";
  import { onDestroy } from "svelte";
  import { isbn as validate, type Info } from "./catalog";
  let {
    edit = $bindable(),
    disabled = false,
  }: { edit: Info; disabled?: boolean } = $props();
  type Named = { name: string };
  type Edition = {
    title: string;
    authors?: Named[];
    subjects?: Named[];
    publishers?: Named[];
    publish_date?: string;
    cover?: { large?: string };
  };
  type Work = {
    title: string;
    author_name?: string[];
    first_publish_year?: number;
    cover_i?: number;
    publisher?: string[];
    subject?: string[];
  };
  type Hit = {
    title: string;
    author: string;
    category?: string;
    publisher?: string;
    year?: string;
    first?: number;
    id?: number;
    isbn?: string;
  };
  let hits = $state<Hit[]>([]),
    busy = $state(false),
    message = $state(""),
    preview = $state(""),
    selected = $state(0);
  let byTitle = $state(false),
    closed = false;
  let number = $derived(
    byTitle ? "" : (edit.isbn || "").trim().replace(/[ -]/g, "").toUpperCase(),
  );
  onDestroy(() => {
    closed = true;
  });
  async function search() {
    hits = [];
    preview = "";
    message = "";
    const code = number;
    if (code && validate(code) !== code) {
      message = "ISBN inválido. Corrígelo o busca por título.";
      return;
    }
    const title = code ? "" : edit.title.trim(),
      author = code ? "" : edit.author.trim();
    if (!code && !title) {
      message = "Introduce el título.";
      return;
    }
    busy = true;
    try {
      if (code) {
        const res = await invoke<Record<string, Edition>>("open_library", {
          isbn: code,
          title,
          author,
        });
        const e = res["ISBN:" + code];
        if (e?.title)
          hits = [
            {
              title: e.title,
              author: e.authors?.map((a) => a.name).join(", ") || "",
              publisher: e.publishers?.map((p) => p.name).join(", "),
              year: e.publish_date?.match(/\b\d{4}\b/)?.[0],
              category: e.subjects?.[0]?.name,
              id:
                Number(e.cover?.large?.match(/\/id\/(\d+)-/)?.[1]) || undefined,
              isbn: code,
            },
          ];
      } else {
        const res = await invoke<{ docs: Work[] }>("open_library", {
          isbn: "",
          title,
          author,
        });
        hits = res.docs
          .filter((d) => d.title)
          .slice(0, 6)
          .map((d) => ({
            title: d.title,
            author: d.author_name?.join(", ") || "",
            first: d.first_publish_year,
            id: d.cover_i,
            category: d.subject?.[0],
            publisher: d.publisher?.length === 1 ? d.publisher[0] : undefined,
          }));
      }
      message = hits.length
        ? "Selecciona qué aplicar al borrador."
        : "Sin coincidencias. Prueba con el título sin autor.";
    } catch (e) {
      message = String(e);
    } finally {
      busy = false;
    }
  }
  function apply(hit: Hit) {
    edit.title = hit.title.slice(0, 500);
    if (hit.author) edit.author = hit.author.slice(0, 500);
    if (hit.publisher) edit.publisher = hit.publisher.slice(0, 240);
    if (hit.year) edit.year = hit.year;
    if (hit.isbn) edit.isbn = hit.isbn;
    if (hit.category && !edit.category)
      edit.category = hit.category.slice(0, 80);
    message = "Datos aplicados. Pulsa Guardar ficha para confirmar.";
  }
  async function show(id: number) {
    busy = true;
    preview = "";
    selected = id;
    message = "";
    try {
      const data = await invoke<ArrayBuffer>("open_cover", { id });
      if (closed) return;
      const img = await createImageBitmap(
        new Blob([data], { type: "image/jpeg" }),
      );
      try {
        if (img.width < 2 || img.height < 2)
          throw Error("Portada no disponible");
        const canvas = document.createElement("canvas");
        let ratio = Math.min(840 / img.width, 1200 / img.height, 1);
        for (let i = 0; i < 5; i++) {
          canvas.width = Math.round(img.width * ratio);
          canvas.height = Math.round(img.height * ratio);
          canvas
            .getContext("2d")!
            .drawImage(img, 0, 0, canvas.width, canvas.height);
          const jpg = canvas.toDataURL("image/jpeg", 0.88);
          if (jpg.length < 410000) {
            preview = jpg;
            break;
          }
          ratio *= 0.78;
        }
        if (!preview) throw Error("La imagen es demasiado grande.");
      } finally {
        img.close();
      }
    } catch (e) {
      message = String(e);
    } finally {
      busy = false;
    }
  }
  watchLoading(() => busy && "Consultando Open Library…");
</script>

<section>
  <h3>Open Library</h3>
  {#if edit.isbn?.trim()}<label>
      <input type="checkbox" bind:checked={byTitle} disabled={busy} /> Buscar por
      título en lugar del ISBN
    </label>{/if}
  <p>
    Se enviará únicamente {number
      ? "el ISBN " + number
      : "«" +
        edit.title.trim() +
        "»" +
        (edit.author.trim() ? " · " + edit.author.trim() : "")}.
  </p>
  <button disabled={busy || disabled} onclick={search}>
    Buscar en Open Library
  </button>
  <p role="status">{busy ? "Consultando…" : message}</p>
  {#each hits as h}
    <article>
      <strong>{h.title}</strong>
      <div>{h.author}</div>
      <small>
        {[
          h.publisher,
          h.year,
          h.first ? "Primera publicación en " + h.first : "",
          h.category,
        ]
          .filter(Boolean)
          .join(" · ")}
      </small>
      <div>
        <button disabled={busy || disabled} onclick={() => apply(h)}>
          Usar datos
        </button>
        {#if h.id && h.id > 0}<button
            disabled={busy || disabled}
            onclick={() => show(h.id!)}
          >
            Ver portada
          </button>{/if}
      </div>
      {#if preview && selected === h.id}
        <img src={preview} alt="Vista previa de Open Library" />
        <button
          {disabled}
          onclick={() => {
            edit.cover = preview;
            preview = "";
            message = "Portada aplicada al borrador.";
          }}
        >
          Usar portada
        </button>
      {/if}
    </article>
  {/each}
</section>

<style>
  section {
    border: 1px solid var(--line);
    background: var(--panel);
    padding: 14px;
    border-radius: 12px;
    margin: 15px 0;
    overflow-wrap: anywhere;
  }
  section label {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  section input {
    width: auto;
    margin: 0;
  }
  p {
    margin: 8px 0;
  }
  article {
    border-top: 1px solid var(--line);
    padding: 12px 0;
    line-height: 1.5;
  }
  article button {
    margin: 8px 6px 0 0;
  }
  article img {
    display: block;
    width: auto;
    max-width: 100%;
    max-height: 270px;
    margin-top: 12px;
  }
</style>
