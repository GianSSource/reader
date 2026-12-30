<script lang="ts">
  import { watchLoading } from "./loading.svelte";
  import OpenLibrary from "./OpenLibrary.svelte";
  import { manga,inspectManga } from "./manga";
  import { inspect, type Info } from "./catalog";
  let {
    edit = $bindable(),
    book,
  }: { edit: Info; book: { id: number; kind: string; title:string } } = $props();
  let status = $state(""),
    busy = $state(false);
  async function restore(cover: boolean) {
    busy = true;
    try {
      const data = manga(book.kind) ? await inspectManga(book.id,book.title) : await inspect(book.id, book.kind);
      if (cover) {
        if (data.cover) edit.cover = data.cover;
        status = data.cover
          ? "Portada original recuperada."
          : "Este archivo no tiene portada.";
      } else {
        const { cover: original, ...fields } = data;
        edit = {
          ...edit,
          ...Object.fromEntries(Object.entries(fields).filter(([k, v]) => v)),
        };
        status =
          "Datos originales copiados al borrador. Revisa la ficha antes de guardar.";
      }
    } catch {
      status = "No se pudo leer el archivo original.";
    } finally {
      busy = false;
    }
  }
  watchLoading(() => busy && "Leyendo metadatos…");
</script>

<section class="metadata">
  <h3>Datos de edición</h3>
  <div class="pairs">
    <label>ISBN<input bind:value={edit.isbn} maxlength="24" /></label>
    <label>
      Editorial<input bind:value={edit.publisher} maxlength="240" />
    </label>
    <label>Año<input bind:value={edit.year} maxlength="4" /></label>
    <label>Idioma<input bind:value={edit.language} maxlength="40" /></label>
    <label>Saga<input bind:value={edit.series} maxlength="200" /></label>
    {#if manga(book.kind)}
      <label>Ilustración<input bind:value={edit.artist} maxlength="200"/></label>
      <label>Géneros<input bind:value={edit.genres} maxlength="200"/></label>
      <label>Publicación<select bind:value={edit.publication}><option value="">Sin indicar</option><option>En curso</option><option>Finalizada</option><option>En pausa</option></select></label>
    {/if}
    <label>Volumen<input bind:value={edit.volume} maxlength="12" /></label>
  </div>
  <label>
    Sinopsis<textarea rows="3" maxlength="4000" bind:value={edit.summary}
    ></textarea>
  </label>

  <div class="restoreActions">
    <button disabled={busy} onclick={() => restore(false)}>
      Recuperar datos del archivo
    </button>
    <button disabled={busy} onclick={() => restore(true)}>
      Recuperar portada
    </button>
  </div>
  {#if status}<p role="status">{status}</p>{/if}
  <OpenLibrary bind:edit disabled={busy} />
</section>

<style>
  .metadata {
    margin: 16px 0;
    font-size: 13px;
  }
  .pairs {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px 16px;
  }
  .metadata label {
    display: grid;
    gap: 4px;
    margin-bottom: 8px;
  }
  .metadata input,
  textarea {
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
  }
  textarea {
    background: var(--bg);
    color: var(--ink);
    border: 1px solid var(--line);
    padding: 10px;
    border-radius: 8px;
    resize: vertical;
    font: inherit;
  }
</style>
