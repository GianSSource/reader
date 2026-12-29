<script lang="ts">
  import { watchLoading } from "./loading.svelte";
  import { onMount, onDestroy } from "svelte";
  import { Database, FolderOpen, RefreshCw, Trash2 } from "lucide-svelte";
  import { scan, indexBook, type Report } from "./fulltext";
  let {
    library,
    disabled,
    active = $bindable(),
    updated,
  }: {
    library: { id: number; title: string; kind: string }[];
    disabled: boolean;
    active: boolean;
    updated: () => void;
  } = $props();
  let report = $state.raw<Report | null>(null),
    message = $state(""),
    issues = $state<string[]>([]),
    progress = $state(""),
    current = $state(0),
    total = $state(0),
    opened = $state(false),
    filter = $state(""),
    confirm = $state<{ mode: string; id?: number; name: string } | null>(null);
  let control: AbortController | undefined;
  const titles = $derived(new Map(library.map((b) => [b.id, b]))),
    ready = $derived(report?.rows.filter((r) => r.ready) ?? []),
    unavailable = $derived(report?.rows.filter((r) => !r.stamp).length ?? 0);
  const size = (n: number) =>
    n >= 1048576
      ? (n / 1048576).toFixed(1) + " MB"
      : Math.ceil(n / 1024) + " KB";
  async function refresh(mode = "scan", id?: number) {
    if (active) return;
    active = true;
    message = "";
    issues = [];
    confirm = null;
    try {
      report = await scan(mode, undefined, id);
      if (mode !== "scan") updated();
      if (mode === "clear" || mode === "prune")
        message = "Limpieza completada.";
    } catch (e) {
      message = String(e);
      opened = true;
    } finally {
      active = false;
    }
  }
  onMount(() => {
    void refresh();
  });
  onDestroy(() => control?.abort());
  async function build(only?: number) {
    confirm = null;
    if (active) return;
    const job = new AbortController();
    control = job;
    active = true;
    issues = [];
    message = "";
    current = total = 0;
    progress = "Comprobando cambios…";
    let count = 0;
    try {
      report = await scan();
      if (!report) return;
      const pending = report.rows.filter(
        (r) => r.stamp && (only === undefined ? !r.ready : r.id === only),
      );
      total = pending.length;
      for (const row of pending) {
        if (job.signal.aborted) break;
        const b = titles.get(row.id);
        if (!b) continue;
        const label = (s: string) => (progress = b.title + " · " + s);
        label("Leyendo…");
        try {
          await indexBook(row, b.kind, job.signal, label);
          count++;
        } catch (e) {
          if (job.signal.aborted) break;
          issues.push(b.title + " · " + String(e));
        }
        current++;
      }
      progress = "Verificando el índice…";
      report = await scan();
      updated();
      message =
        (job.signal.aborted ? "Indexación detenida. " : "") +
        "Libros actualizados · " +
        count +
        " de " +
        total +
        ".";
    } catch (e) {
      message = String(e);
    } finally {
      control = undefined;
      active = false;
      progress = "";
    }
  }
  watchLoading(
    () => active && (progress ? "Indexando libros…" : "Consultando índice…"),
  );
</script>

<details bind:open={opened}>
  <summary>
    <Database size={17} /> Índice de texto completo
    <span>
      {progress ||
        (report
          ? ready.length +
            " / " +
            library.length +
            " libros · " +
            size(report.bytes)
          : active
            ? "Consultando…"
            : "Configurar NAS")}
    </span>
  </summary>
  <div class="inside">
    <p>
      Elige una carpeta privada del NAS. Yachay guarda los fragmentos y sus
      vectores sin cifrar, separados por perfil. Cambiar de carpeta conserva el
      índice anterior en su ubicación.
    </p>
    {#if report}<div class="path">{report.path}</div>
      <div class="metrics">
        <strong>
          {ready.reduce((s, r) => s + r.count, 0)} fragmentos
        </strong><span>
          {library.length - ready.length - unavailable} pendientes
        </span><span>{unavailable} sin acceso</span><span>
          {size(report.orphan)} sin libro
        </span>
      </div>
      <p>
        Se procesan los capítulos EPUB y las páginas PDF. Las páginas PDF sin
        texto usan OCR local. Al salir de Explorar se detiene el proceso y se
        conservan los libros completados.
      </p>
    {/if}
    <div class="tools">
      <button disabled={active || disabled} onclick={() => refresh("choose")}>
        <FolderOpen size={16} />{report
          ? "Cambiar carpeta"
          : "Elegir carpeta del NAS"}
      </button>
      {#if report}
        {#if progress}
          <button onclick={() => control?.abort()}>Detener indexación</button>
        {:else}
          <button
            class="commit"
            disabled={active || disabled || !library.length}
            onclick={() => build()}
          >
            <RefreshCw size={15} />Actualizar índice
          </button>
          <button
            disabled={active || disabled || !report.orphan}
            onclick={() =>
              (confirm = {
                mode: "prune",
                name: "índices de libros retirados",
              })}
          >
            Limpiar huérfanos
          </button>
          <button
            disabled={active || disabled || !report.bytes}
            onclick={() =>
              (confirm = {
                mode: "clear",
                name: "todo el índice de este perfil",
              })}
          >
            <Trash2 size={15} />Vaciar índice
          </button>
        {/if}{/if}
    </div>
    {#if progress && total}<progress max={total} value={current}
      ></progress><small>
        {current} / {total} libros pendientes procesados
      </small>{/if}
    {#if message}<p role="status">{message}</p>{/if}
    {#each issues as issue}<p>{issue}</p>{/each}
    {#if confirm}<div class="tools ask">
        ¿Eliminar {confirm.name}? Los originales y tus notas se conservan.
        <button onclick={() => (confirm = null)}>Cancelar</button>
        <button
          disabled={active || disabled}
          onclick={() => refresh(confirm!.mode, confirm!.id)}
        >
          Confirmar limpieza
        </button>
      </div>{/if}
    {#if report?.rows.length}
      <input
        aria-label="Filtrar archivos del índice"
        type="search"
        placeholder="Filtrar libros del índice…"
        bind:value={filter}
      />
      <div class="files">
        {#each report.rows.filter((r) => titles
            .get(r.id)
            ?.title.toLowerCase()
            .includes(filter.toLowerCase())) as r}
          <div>
            <span>{titles.get(r.id)?.title}</span><small>
              {!r.stamp
                ? "Sin acceso"
                : r.ready
                  ? r.count
                    ? r.count + " fragmentos"
                    : "Sin texto"
                  : r.size
                    ? "Por actualizar"
                    : "Pendiente"} · {size(r.size)}
            </small>
            <button
              title={r.ready
                ? "Reconstruir solo este libro"
                : "Indexar solo este libro"}
              aria-label={"Indexar solo " + titles.get(r.id)?.title}
              disabled={active || disabled || !r.stamp}
              onclick={() => build(r.id)}
            >
              <RefreshCw size={14} />
            </button>
            <button
              aria-label={"Eliminar índice de " + titles.get(r.id)?.title}
              title="Eliminar índice de este libro"
              disabled={active || disabled || !r.size}
              onclick={() => {
                confirm = {
                  mode: "clear",
                  id: r.id,
                  name: "el índice de «" + titles.get(r.id)?.title + "»",
                };
              }}
            >
              <Trash2 size={14} />
            </button>
          </div>
        {/each}
      </div>
    {/if}
  </div>
</details>

<style>
  .metrics strong {
    font: 20px Georgia;
  }
  .files > div > span {
    max-width: 48%;
  }
  details {
    margin: 16px 0;
    border: 1px solid var(--line92);
    border-radius: 14px;
    background: var(--panel);
  }
  summary,
  .tools,
  .metrics,
  .files > div,
  button {
    display: flex;
    gap: 10px;
    align-items: center;
    flex-wrap: wrap;
  }
  summary {
    cursor: pointer;
    padding: 14px 18px;
    font-weight: 600;
  }
  summary span {
    margin-left: auto;
    font-size: 13px;
    font-weight: 400;
  }
  summary:after {
    content: "＋";
  }
  details[open] summary:after {
    content: "−";
  }
  .inside {
    padding: 0 18px 16px;
    font-size: 13px;
  }
  p {
    line-height: 1.5;
  }
  .path,
  .ask {
    padding: 12px;
    background: color-mix(in srgb, var(--ink) 6%, transparent);
    border-radius: 9px;
    overflow-wrap: anywhere;
  }
  .metrics,
  .tools {
    margin: 12px 0;
  }
  button {
    border: 1px solid var(--line92);
    font-size: 13px;
    border-radius: 9px;
    padding: 9px 12px;
  }
  .commit {
    background: var(--ink);
    color: var(--panel);
  }
  input {
    width: 100%;
    margin: 12px 0;
    padding: 10px;
    border-radius: 8px;
    border: 1px solid var(--line92);
  }
  .files {
    max-height: 190px;
    overflow: auto;
  }
  .files > div {
    border-top: 1px solid var(--line92);
    padding: 5px 0;
  }
  .files small {
    margin-left: auto;
  }
  .files button {
    border: none;
    padding: 7px;
  }
  progress {
    position: static;
    width: 100%;
    height: 7px;
    accent-color: var(--ink);
  }
</style>
