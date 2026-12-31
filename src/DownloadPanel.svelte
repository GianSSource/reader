<script lang="ts">
  import DownloadStorage from "./DownloadStorage.svelte";
  import { downloads as q, stable, type Hints } from "./downloads.svelte";
  import {
    BookOpen,
    Pause,
    Play,
    X,
    ArrowUpToLine,
    RotateCcw,
    Download,
    History,
    Trash2,
    Clock,
  } from "lucide-svelte";
  import type { Item } from "./smart";
  let { books, read }: { books: Item[]; read: (book: Item) => void } = $props();
  let error = $state(""),
    confirm = $state(false);
  const byId = $derived(new Map(books.map((b) => [b.id, b])));
  const date = new Intl.DateTimeFormat("es", {
    dateStyle: "medium",
    timeStyle: "short",
  });
  function retry(url: string, label: string, format: string, hints?: Hints) {
    error = "";
    try {
      const job = q.enqueue(url, label, format, false, hints);
      void job.promise
        .then((r) => {
          if ("html" in r)
            error = "El enlace abre una página. Consúltala en Enlace HTTPS.";
        })
        .catch(() => {});
    } catch (e) {
      error = String(e);
    }
  }
</script>

<div class="desk">
  <div class="line">
    <h2><Download size={19} /> Cola de descargas</h2>
    <button
      aria-pressed={q.notifications}
      onclick={() => q.toggleNotifications()}
    >
      Avisos {q.notifications ? "activos" : "inactivos"}
    </button>
    <button aria-pressed={q.paused} onclick={() => q.toggle()}>
      {#if q.paused}<Play size={15} />Reanudar cola{:else}<Pause
          size={15}
        />Pausar cola{/if}
    </button>
  </div>
  {#if q.paused}<small role="status">
      Cola en pausa. La transferencia activa puede terminar.
    </small>{/if}
  {#if error}<p role="alert">{error}</p>{/if}
  {#if q.queueError}<p role="alert">
      No se pudo guardar o recuperar la cola.
    </p>{/if}
  {#if q.current}
    <div class="job active">
      <div>
        <strong>{q.current.label}</strong><small>
          {q.current.attempts
            ? "Reintento " + q.current.attempts + " de 2 · "
            : ""}{q.current.host} · {q.current.format} · {q.current.stopping
            ? "Cancelando…"
            : q.current.bytes
              ? (q.current.bytes / 1048576).toFixed(2) + " MiB recibidos"
              : "Conectando…"}
          {stable(q.current.url) ? "" : " · Solo esta sesión"}
        </small><progress aria-label="Descargando"></progress>
      </div>
      <button
        disabled={q.current.stopping || q.current.held}
        onclick={() => q.current && q.hold(q.current)}
      >
        <Pause size={16} />Pausar descarga
      </button>
      <button
        disabled={q.current.stopping || q.current.held}
        onclick={() => q.current && q.cancel(q.current.id)}
      >
        <X size={16} />Cancelar
      </button>
    </div>
  {/if}
  {#each q.queued as job, i (job.id)}
    <div class="job">
      <Clock size={16} />
      <div>
        <strong>{job.label}</strong><small>
          {job.host} · {job.format} · {job.held
            ? "En pausa"
            : job.due
              ? "Reintento " + job.attempts + " de 2 pendiente"
              : "En espera"}{stable(job.url) ? "" : " · Solo esta sesión"}
        </small>
      </div>
      {#if job.held}<button onclick={() => q.hold(job)}>
          <Play size={16} />Reanudar descarga
        </button>{/if}
      {#if i > 0}<button
          aria-label={"Priorizar " + job.label}
          title="Pasar al primer lugar"
          onclick={() => q.first(job.id)}
        >
          <ArrowUpToLine size={17} />
        </button>{/if}
      <button
        aria-label={"Cancelar " + job.label}
        onclick={() => q.cancel(job.id)}
      >
        <X size={16} />Cancelar
      </button>
    </div>
  {/each}
  {#if !q.count}<p>
      Cola vacía. Elige un formato en la ficha de un libro para descargarlo.
    </p>{/if}
  <small>
    Al reiniciar se recuperan los enlaces estables. Los enlaces temporales solo
    duran esta sesión. Si el servidor no admite reanudación, el archivo se
    descarga desde el principio.
  </small>
  <DownloadStorage />
  <div class="line">
    <h2><History size={19} /> Historial</h2>
    {#if q.history.length}
      {#if confirm}
        <button onclick={() => (confirm = false)}>Cancelar</button><button
          onclick={() => {
            q.clear();
            confirm = false;
          }}
        >
          Confirmar borrado
        </button>
      {:else}<button onclick={() => (confirm = true)}>
          <Trash2 size={15} />Borrar historial
        </button>{/if}
    {/if}
  </div>
  {#if confirm}<small>
      Solo se borrarán estos registros. Tus libros se conservarán.
    </small>{/if}
  {#if q.storageError}<p role="alert">
      No se pudo guardar el historial en este equipo.
    </p>{/if}
  {#each q.history as h}
    <div class="job">
      <div>
        <strong>{h.label}</strong><small>
          {h.host} · {h.format} · {date.format(h.time)}
        </small>
        {#if h.reason && h.state === "Error"}<small>{h.reason}</small>{/if}
      </div>
      <span>{h.state}</span>
      {#if h.book && byId.has(h.book)}<button
          onclick={() => read(byId.get(h.book!)!)}
        >
          <BookOpen size={16} />Leer
        </button>
      {:else if h.retry}<button
          onclick={() => retry(h.retry!, h.label, h.format, h.hints)}
        >
          <RotateCcw size={15} />Reintentar
        </button>{/if}
    </div>
  {:else}<p>Aquí aparecerán tus últimas 100 descargas.</p>{/each}
</div>

<style>
  .desk {
    display: grid;
    gap: 10px;
    min-width: 0;
  }
  .line,
  .job,
  button,
  h2 {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .line {
    flex-wrap: wrap;
    margin: 16px 0 4px;
  }
  h2 {
    font: normal 24px Georgia;
    margin: 0 auto 0 0;
    letter-spacing: -0.03em;
  }
  .job,
  p {
    padding: 18px;
    border-radius: 16px;
    background: var(--surface);
    border: 1px solid var(--hair);
    margin: 0;
  }
  .job {
    flex-wrap: wrap;
  }
  .active {
    background: var(--tint);
    border-color: var(--accent);
  }
  .job div {
    min-width: min(180px, 100%);
    flex: 1;
    overflow-wrap: anywhere;
  }
  strong,
  p {
    font-size: 14px;
    line-height: 1.5;
  }
  small,
  span {
    font-size: 12px;
    line-height: 1.6;
  }
  small {
    display: block;
    color: color-mix(in srgb, var(--ink) 75%, var(--bg));
  }
  span,
  button {
    font-weight: 600;
    border-radius: 12px;
    padding: 9px 12px;
    background: var(--tint);
    color: var(--ink);
  }
  button {
    font-size: 13px;
    background: var(--bg);
    border: 1px solid var(--hair);
  }
  button:hover,
  button[aria-pressed="true"] {
    background: var(--ink);
    color: var(--bg);
  }
  progress {
    width: 100%;
    height: 4px;
    accent-color: var(--accent);
  }
</style>
