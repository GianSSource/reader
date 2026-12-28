<script lang="ts">
  import { fields, fieldKeys, titleOf, type Item, type Details } from "./smart";
  let {
    rows,
    books,
    info,
    busy,
    indexing,
    update,
  }: {
    rows: Item[];
    books: Item[];
    info: Details;
    busy: boolean;
    indexing: boolean;
    update: (ids: number[], changes: Record<string, string>) => Promise<void>;
  } = $props();
  let selected = $state<number[]>([]),
    values = $state<Record<string, string>>({});
  let review = $state<HTMLDialogElement>(null!),
    message = $state(""),
    saving = $state(false);
  const changes = $derived(
    Object.fromEntries(
      fieldKeys.map((k) => [k, values[k]?.trim()]).filter((pair) => pair[1]),
    ),
  );
  const picked = $derived(new Set(selected));
  const targets = $derived(books.filter((b) => picked.has(b.id)));
  async function commit() {
    saving = true;
    message = "";
    try {
      const ids = targets.map((b) => b.id);
      await update(ids, changes);
      message = "Fichas actualizadas · " + ids.length;
      selected = [];
      values = {};
      review.close();
    } catch (e) {
      message = String(e);
    } finally {
      saving = false;
    }
  }
</script>

<div class="bulk">
  <div>
    <div class="pickActions">
      <button
        onclick={() =>
          (selected = [...new Set([...selected, ...rows.map((b) => b.id)])])}
      >
        Seleccionar visibles ({rows.length})
      </button>
      <button onclick={() => (selected = [])}>Limpiar selección</button>
    </div>
    {#each rows as b (b.id)}
      <label class="pickRow">
        <input type="checkbox" value={b.id} bind:group={selected} />
        <span>
          <strong>{titleOf(b, info)}</strong><small>
            {[b.kind.toUpperCase(), info[b.id]?.author, info[b.id]?.category]
              .filter(Boolean)
              .join(" · ")}
          </small>
        </span>
      </label>
    {:else}<p>No hay libros que coincidan.</p>{/each}
  </div>
  <div class="bulkFields">
    <h3>{targets.length} seleccionados</h3>
    <small>
      Los campos vacíos conservan su valor actual. La selección se mantiene al
      filtrar.
    </small>
    {#each fieldKeys as k}
      <label>
        {fields[k]}<input
          maxlength={k === "year" ? 4 : 120}
          placeholder="Sin cambios"
          bind:value={values[k]}
        />
      </label>
    {/each}
    {#if indexing}<small>
        Espera a que termine la lectura de metadatos.
      </small>{/if}
    <button
      class="solid"
      disabled={busy ||
        indexing ||
        saving ||
        !targets.length ||
        !Object.keys(changes).length}
      onclick={() => {
        message = "";
        review.showModal();
      }}
    >
      Revisar cambios
    </button>
    {#if message && !review?.open}<p role="status">{message}</p>{/if}
  </div>
</div>
<dialog
  class="smartDialog"
  bind:this={review}
  oncancel={(e) => {
    if (saving) e.preventDefault();
  }}
>
  <h2>Confirmar cambios</h2>
  <p>
    Se actualizarán {targets.length} fichas locales. Los archivos originales se conservan.
  </p>
  {#each fieldKeys as k}{#if changes[k]}<p>
        <strong>{fields[k]}</strong> · {changes[k]}
      </p>{/if}{/each}
  <ol>
    {#each targets as b}<li>
        {titleOf(b, info)} · {b.kind.toUpperCase()}
      </li>{/each}
  </ol>
  {#if message && review?.open}<p role="alert">{message}</p>{/if}
  <div>
    <button disabled={saving} onclick={() => review.close()}>
      Cancelar
    </button><button
      class="solid"
      disabled={saving || busy || indexing}
      onclick={commit}
    >
      {saving ? "Guardando…" : "Aplicar cambios"}
    </button>
  </div>
</dialog>
