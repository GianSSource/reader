<script lang="ts">
  import { Channel, invoke } from "@tauri-apps/api/core";
  import {
    ArrowLeft,
    ChevronRight,
    Download,
    ExternalLink,
    Globe,
    Search,
    X,
  } from "lucide-svelte";
  import Loader from "./Loader.svelte";
  import { webLinks, type Link } from "./webLinks";
  let {
    complete,
  }: {
    complete: (report: {
      added: number;
      duplicates: number;
      skipped: number;
    }) => Promise<void>;
  } = $props();
  type Screen = { address: string; title: string; links: Link[] };
  type Reply =
    | { html: string; url: string }
    | { path: string; kind: string; duplicate: boolean };
  let modal: HTMLDialogElement, field: HTMLInputElement;
  let source = $state("Lectulandia"),
    query = $state(""),
    error = $state(""),
    pending = $state(false),
    cancelled = $state(false),
    bytes = $state(0);
  let screen = $state<Screen>(),
    history = $state<Screen[]>([]),
    target = $state("");
  export function open() {
    modal.showModal();
    field.focus();
  }
  function reset() {
    history = [];
    screen = undefined;
    error = "";
    target = "";
  }
  function submit() {
    reset();
    const term = query.trim();
    if (!term) return;
    if (source === "Lectulandia") {
      const url = new URL("https://ww3.lectulandia.com/");
      url.searchParams.set("s", term);
      void load(url.href, term);
    } else {
      try {
        const url = new URL(term);
        const file = url.pathname.split("/").pop() || url.hostname;
        void load(
          url.href,
          decodeURIComponent(file).replace(
            /\.(epub|pdf|cbz|cbr|cb7|cbt)$/i,
            "",
          ),
        );
      } catch {
        error = "Pega una dirección HTTPS completa.";
      }
    }
  }
  async function load(url: string, label: string) {
    if (pending) return;
    target = url;
    error = "";
    cancelled = false;
    pending = true;
    bytes = 0;
    const progress = new Channel<number>();
    progress.onmessage = (n) => (bytes = n);
    try {
      const reply = await invoke<Reply>("web_import", { url, label, progress });
      if ("html" in reply) {
        if (cancelled) return;
        if (screen) history.push(screen);
        target = reply.url;
        screen = { address: target, ...webLinks(reply.html, target, label) };
      } else {
        modal.close();
        reset();
        query = "";
        await complete({
          added: reply.duplicate ? 0 : 1,
          duplicates: reply.duplicate ? 1 : 0,
          skipped: 0,
        });
      }
    } catch (e) {
      error = String(e);
    } finally {
      pending = false;
      progress.onmessage = () => {};
    }
  }
  async function stop() {
    cancelled = true;
    try {
      await invoke("web_cancel");
    } catch (e) {
      error = String(e);
    }
  }
  function back() {
    screen = history.pop();
    error = "";
    target = screen?.address || "";
  }
  async function browser() {
    try {
      await invoke("web_browser", { url: target });
    } catch (e) {
      error = String(e);
    }
  }
</script>

<dialog
  class="webImport"
  bind:this={modal}
  aria-label="Descargar desde la web"
  oncancel={(e) => {
    if (pending) {
      e.preventDefault();
      void stop();
    }
  }}
>
  <div class="head">
    <Globe size={20} />
    <h2>Descargar desde la web</h2>
    <button
      disabled={pending}
      aria-label="Cerrar descargas"
      onclick={() => modal.close()}
    >
      <X size={18} />
    </button>
  </div>
  <div class="body">
    <div class="tabs">
      {#each ["Lectulandia", "Enlace HTTPS"] as option}
        <button
          disabled={pending}
          aria-pressed={source === option}
          onclick={() => {
            if (option !== source) {
              source = option;
              query = "";
              reset();
            }
            field.focus();
          }}
        >
          {option}
        </button>
      {/each}
    </div>
    <form
      onsubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <input
        aria-label={source === "Lectulandia"
          ? "Buscar en Lectulandia"
          : "Enlace HTTPS"}
        disabled={pending}
        bind:this={field}
        bind:value={query}
        placeholder={source === "Lectulandia" ? "Título o autor…" : "https://…"}
        autocomplete="off"
        maxlength={source === "Lectulandia" ? 180 : 8192}
      />
      <button class="primary" disabled={pending || !query.trim()}>
        {#if source === "Lectulandia"}<Search size={16} />Buscar{:else}<Download
            size={16}
          />Abrir enlace{/if}
      </button>
    </form>
    {#if pending}
      <div class="status" role="status">
        <Loader /><span>
          {bytes
            ? (bytes / 1048576).toFixed(2) + " MiB recibidos"
            : "Conectando…"}
        </span><button disabled={cancelled} onclick={stop}>Cancelar</button>
      </div>
    {:else}
      {#if error}<p role="alert">{error}</p>{/if}
      {#if screen}
        <div class="heading">
          <button aria-label="Volver a resultados" onclick={back}>
            <ArrowLeft size={17} />
          </button><b>{screen.title}</b>
        </div>
        <div class="results">
          {#each screen.links as link}
            <button
              title={link.href}
              onclick={() => load(link.href, link.title)}
            >
              <span class="tag">{link.type}</span>
              <span>{link.title}<small>{link.host}</small></span>
              {#if link.type === "Ficha" || link.type === "Página"}<ChevronRight
                  size={17}
                />{:else}<Download size={17} />{/if}
            </button>
          {:else}<p>
              Sin enlaces compatibles. Si la página requiere una confirmación,
              ábrela en el navegador e importa el archivo desde el botón +.
            </p>{/each}
        </div>
      {/if}
      {#if target}<button class="external" onclick={browser}>
          <ExternalLink size={15} />Abrir en el navegador
        </button>{/if}
    {/if}
    <small>
      {source === "Lectulandia"
        ? "La búsqueda se envía a Lectulandia."
        : "Pega una ficha o un archivo directo. Los archivos se importan al abrir el enlace."}
      Descarga solo obras autorizadas. Máximo 256 MiB.
    </small>
  </div>
</dialog>

<style>
  dialog.webImport {
    max-width: min(580px, 92vw);
    width: min(580px, 92vw);
    max-height: 88vh;
    padding: 0;
    border-radius: 22px;
    background: var(--bg);
    color: var(--ink);
    border: 1px solid var(--line);
    box-shadow: 0 25px 80px #0005;
  }
  dialog::backdrop {
    background: #08060488;
    backdrop-filter: blur(6px);
  }
  .head,
  .heading,
  form,
  .tabs,
  .status,
  button {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .head {
    padding: 18px 22px;
    border-bottom: 1px solid var(--line);
  }
  h2 {
    margin: 0 auto 0 0;
    font: 24px Georgia;
  }
  .body {
    display: grid;
    gap: 16px;
    padding: 22px;
    grid-template-columns: minmax(0, 1fr);
  }
  button {
    border-radius: 11px;
    background: transparent;
    color: inherit;
    justify-content: center;
    padding: 10px;
    font-size: 13px;
  }
  button:hover,
  .tabs {
    background: var(--panel);
  }
  .tabs {
    padding: 4px;
    border-radius: 14px;
  }
  .tabs button {
    flex: 1;
  }
  button[aria-pressed="true"],
  .primary {
    background: var(--ink);
    color: var(--bg);
  }
  input {
    min-width: 0;
    flex: 1;
    border: 1px solid var(--line);
    border-radius: 12px;
    padding: 12px;
    background: var(--panel);
    color: inherit;
  }
  .results {
    max-height: clamp(110px, 85vh - 400px, 36vh);
    overflow: auto;
    scrollbar-width: thin;
  }
  .results button {
    width: 100%;
    text-align: left;
    border-bottom: 1px solid var(--line);
    gap: 14px;
  }
  .results span:nth-child(2) {
    flex: 1;
    overflow-wrap: anywhere;
  }
  .tag {
    background: var(--panel);
    padding: 7px 9px;
    font-size: 11px;
    border-radius: 8px;
    color: var(--accent);
    font-weight: 600;
  }
  small {
    display: block;
    opacity: 0.72;
    line-height: 1.5;
    font-size: 12px;
  }
  .external {
    justify-self: start;
    color: var(--accent);
  }
  .status {
    justify-content: space-between;
  }
  .status button {
    border: 1px solid var(--line);
  }
  p {
    font-size: 14px;
    line-height: 1.5;
    margin: 0;
  }
</style>
