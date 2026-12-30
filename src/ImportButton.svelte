<script lang="ts">
  import { Channel, invoke } from "@tauri-apps/api/core";
  import WebImport from "./WebImport.svelte";
  let web:WebImport;
  import { Plus, FolderPlus, BookPlus, Globe } from "lucide-svelte";
  import Loader from "./Loader.svelte";
  import { importVisible } from "./loading.svelte";
  type EventData = { phase: string; done: number; total: number; file: string };
  type Report = { added: number; duplicates: number; skipped: number };
  let {
    busy,
    run,
    complete,
  }: {
    busy: boolean;
    run: (fn: () => Promise<void>) => Promise<void>;
    complete: (report: Report) => Promise<void>;
  } = $props();
  let menu = $state(false),
    container: HTMLDivElement,
    trigger: HTMLButtonElement,
    dialog: HTMLDialogElement;
  let step = $state<EventData>({
    phase: "Buscando libros",
    done: 0,
    total: 0,
    file: "",
  });
  function images(){
    menu=false;
    void run(async()=>{
      const added=await invoke<boolean|null>("manga_folder");
      if(added!==null)await complete({added:Number(added),duplicates:Number(!added),skipped:0});
    });
  }
  export async function start(folder: boolean) {
    menu = false;
    trigger.focus();
    await run(async () => {
      const progress = new Channel<EventData>();
      let active = true;
      progress.onmessage = (event) => {
        if (!active) return;
        step = event;
        if (!dialog.open) {
          dialog.showModal();
          $importVisible = true;
        }
      };
      try {
        const report = await invoke<Report | null>("import_books", {
          folder,
          progress,
        });
        if (report) await complete(report);
      } finally {
        active = false;
        dialog.close();
        $importVisible = false;
      }
    });
  }
</script>

<svelte:window
  onpointerdown={(e) => {
    if (menu && !container.contains(e.target as Node)) menu = false;
  }}
  onkeydown={(e) => {
    if (menu && e.key === "Escape") {
      menu = false;
      trigger.focus();
    }
  }}
/>
<div
  class="import-wrap"
  bind:this={container}
  onfocusout={(e) => {
    if (e.relatedTarget && !container.contains(e.relatedTarget as Node))
      menu = false;
  }}
>
  <button
    class="plus"
    aria-label="Importar"
    title="Importar"
    aria-expanded={menu}
    bind:this={trigger}
    disabled={busy}
    onclick={() => (menu = !menu)}
  >
    <Plus />
  </button>
  {#if menu}
    <div class="choices">
      <button onclick={() => start(false)}><BookPlus /> Importar libros</button>
      <button onclick={() => start(true)}>
        <FolderPlus /> Importar carpeta
      </button>
      <button onclick={()=>{menu=false;web.open()}}><Globe/> Desde la web</button>
      <button onclick={images} title="Crear una copia CBT local de las imágenes sin modificar los originales"><FolderPlus/> Imágenes a CBT</button>
    </div>
  {/if}
</div>
<WebImport bind:this={web} {complete}/>
<dialog
  class="import-progress"
  bind:this={dialog}
  aria-label="Importando a la biblioteca"
  oncancel={(e) => e.preventDefault()}
>
  {#if $importVisible}<Loader />{/if}
  <p role="status">{step.phase}</p>
  {#if step.total}
    <div class="numbers">
      <span>{step.done} de {step.total}</span><b>
        {Math.floor((step.done * 100) / step.total)} %
      </b>
    </div>
    <progress aria-label={step.phase} max={step.total} value={step.done}
    ></progress>
  {:else if step.phase === "Buscando libros"}
    <div>
      {step.done}
      {step.done === 1 ? "libro encontrado" : "libros encontrados"}
    </div>
  {/if}
  <small title={step.file}>{step.file}</small>
</dialog>

<style>
  .import-wrap {
    position: relative;
    flex: none;
  }
  .import-wrap .plus {
    width: 44px;
    height: 44px;
    padding: 0;
    display: grid;
    place-items: center;
    border-radius: 50%;
    background: var(--brand, #623d2c);
    color: #fff;
    box-shadow: 0 3px 8px #0c382222;
  }
  .plus :global(svg) {
    width: 24px;
    height: 24px;
    transition: transform calc(170ms * var(--micro-time));
  }
  .plus[aria-expanded="true"] :global(svg) {
    transform: rotate(45deg);
  }
  .import-wrap .plus:hover {
    background: var(--brand-hover, #78513b);
  }
  .choices {
    position: absolute;
    z-index: 8;
    right: 0;
    top: calc(100% + 9px);
    width: 218px;
    padding: 7px;
    border: 1px solid var(--line);
    border-radius: 14px;
    background: var(--bg);
    box-shadow: 0 12px 36px #24191529;
  }
  .choices button {
    width: 100%;
    font-size: 14px;
    padding: 13px;
    gap: 12px;
  }
  .import-progress {
    width: min(375px, 90vw);
    padding: 32px 36px 26px;
    text-align: center;
    background:
      linear-gradient(110deg, var(--brand-base, #321f18), var(--brand-mid, #492d22f5) 55%, var(--brand-soft, #321f18b8)),
      url("/horizonte.svg") right center / 55% auto no-repeat, var(--brand-base, #321f18);
    color: var(--on-brand, #f0f9ff);
    border-radius: 22px;
    border: 1px solid var(--line);
    box-shadow: 0 20px 60px #24191544;
  }
  .import-progress::backdrop {
    background: #24191566;
    backdrop-filter: blur(4px);
  }
  .import-progress p {
    font: 400 23px/1.15 Georgia, serif;
    letter-spacing: -.025em;
    overflow-wrap: anywhere;
  }
  .import-progress progress::-webkit-progress-bar {
    background: #ffffff30;
  }
  .numbers {
    display: flex;
    justify-content: space-between;
    font-size: 14px;
    font-variant-numeric: tabular-nums;
  }
  .import-progress progress {
    height: 7px;
    border-radius: 9px;
    overflow: hidden;
  }
  .import-progress progress::-webkit-progress-value {
    background: var(--brand-highlight, #f4cd94);
  }
  .import-progress small {
    background: transparent;
    opacity: 1;
    color: var(--on-brand, #eddcca);
    display: block;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    min-height: 18px;
    margin-top: 10px;
  }
  :global(main:has(.import-progress[open]) > output) {
    display: none;
  }
</style>
