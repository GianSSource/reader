<script lang="ts">
  import { invoke } from "@tauri-apps/api/core";
  import { untrack } from "svelte";
  import { FolderOpen, HardDrive, RefreshCw, Trash2 } from "lucide-svelte";
  import { downloads as q } from "./downloads.svelte";
  type Report = {
    path: string;
    custom: boolean;
    online: boolean;
    layout: string;
    free: number | null;
    partials: number;
    stale: number;
    removed: number;
  };
  let data = $state<Report>(),
    busy = $state(false),
    error = $state(""),
    confirm = $state(false),
    message = $state("");
  const locked = $derived(busy || q.count > 0 || q.quick || q.managing);
  const layouts = [
    ["flat", "Una carpeta"],
    ["author", "Autor"],
    ["series", "Autor y saga"],
  ];
  function size(bytes: number) {
    const unit =
      bytes >= 1073741824 ? 3 : bytes >= 1048576 ? 2 : bytes >= 1024 ? 1 : 0;
    return (
      (bytes / 1024 ** unit).toLocaleString("es", {
        maximumFractionDigits: 1,
      }) +
      " " +
      ["B", "KiB", "MiB", "GiB"][unit]
    );
  }
  let version = 0;
  async function refresh(action = "status") {
    const write = !["status", "open"].includes(action);
    if (write && locked) return;
    if (q.managing) return;
    if (write) q.managing = true;
    const n = ++version;
    busy = true;
    confirm = false;
    error = message = "";
    try {
      const r = await invoke<Report>("download_storage", { action });
      if (n !== version || !r) return;
      data = r;
      if (action === "clean")
        message = "Espacio recuperado · " + size(r.removed);
    } catch (e) {
      if (n === version) error = String(e);
    } finally {
      if (n === version) busy = false;
      if (write) {
        q.managing = false;
        void q.pump();
      }
    }
  }
  $effect(() => {
    q.revision;
    untrack(() => void refresh());
  });
</script>

<section aria-label="Almacenamiento de descargas">
  <header>
    <HardDrive size={19} />
    <h2>Almacenamiento</h2>
    <button
      disabled={busy}
      aria-label="Actualizar espacio"
      onclick={() => refresh()}
    >
      <RefreshCw size={15} />
    </button>
  </header>
  {#if data}
    <div class="stats">
      <div>
        <small>
          Destino · {data.custom ? "Personalizado" : "Predeterminado"}
        </small><strong>{data.path}</strong>
      </div>
      <div>
        <small>Disponible</small><strong>
          {!data.online
            ? "Sin conexión"
            : data.free === null
              ? "Sin datos"
              : size(data.free)}
        </strong>
      </div>
      <div><small>Temporales</small><strong>{size(data.partials)}</strong></div>
    </div>
    <div class="actions">
      <button class="main" disabled={locked} onclick={() => refresh("choose")}>
        Cambiar carpeta
      </button>
      <button
        disabled={!data.online || busy || q.current !== undefined || q.quick}
        onclick={() => refresh("open")}
      >
        <FolderOpen size={15} />Abrir carpeta
      </button>
      {#if data.custom}<button
          disabled={locked}
          onclick={() => refresh("reset")}
        >
          Usar predeterminada
        </button>{/if}
    </div>
    <div class="actions">
      <strong>Organizar por</strong>{#each layouts as layout}
        <button
          disabled={locked}
          aria-pressed={layout[0] === data.layout}
          onclick={() => refresh(layout[0])}
        >
          {layout[1]}
        </button>
      {/each}
    </div>
    <small>
      Los cambios solo afectan a nuevas descargas. {q.count || q.quick
        ? "Para cambiar el destino o limpiar temporales, espera a que se vacíe la cola."
        : "Puedes elegir una carpeta local o del NAS."}
    </small>
    {#if data.stale}
      <div class="actions">
        {#if confirm}<small>
            Se eliminarán {size(data.stale)} de temporales de Yachay de al menos 7
            días. Las descargas afectadas empezarán de nuevo.
          </small>
          <button disabled={locked} onclick={() => refresh("clean")}>
            Confirmar limpieza
          </button>
          <button onclick={() => (confirm = false)}>Conservar</button>
        {:else}<button disabled={locked} onclick={() => (confirm = true)}>
            <Trash2 size={15} />Limpiar temporales · {size(data.stale)}
          </button>{/if}
      </div>
    {/if}
  {/if}
  {#if busy}<small role="status">Consultando almacenamiento…</small>{/if}
  {#if error}<small role="alert">{error}</small>{/if}
  {#if message}<small role="status">{message}</small>{/if}
</section>

<style>
  section {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
    padding: 18px;
    margin: 10px 0;
    border: 1px solid var(--hair);
    border-radius: 18px;
    background: var(--surface);
    overflow-wrap: anywhere;
  }
  header,
  .actions,
  .stats,
  button {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  h2 {
    font: normal 24px Georgia;
    letter-spacing: -0.03em;
    margin: 0 auto 0 0;
  }
  .stats > div {
    flex: 1 0 108px;
    max-width: 100%;
    background: var(--tint);
    padding: 12px 14px;
    border-radius: 13px;
    align-self: stretch;
  }
  .stats > div:first-child {
    flex: 3 1 270px;
    min-width: 0;
  }
  small {
    display: block;
    font-size: 12px;
    line-height: 1.6;
    color: color-mix(in srgb, var(--ink) 75%, var(--bg));
  }
  strong,
  button {
    font-size: 13px;
    font-weight: 600;
  }
  button {
    padding: 9px 12px;
    border-radius: 12px;
    background: var(--bg);
    color: var(--ink);
    border: 1px solid var(--hair);
  }
  button:hover,
  button[aria-pressed="true"],
  .main {
    background: var(--ink);
    color: var(--bg);
  }
  button:disabled {
    opacity: 0.55;
    cursor: default;
  }
</style>
