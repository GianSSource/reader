<script lang="ts">
  import { onMount } from "svelte";
  import { ArrowRight, BookPlus, FolderPlus, X } from "lucide-svelte";
  import { version } from "./updates";
  let {
    busy,
    choose,
  }: { busy: boolean; choose: (next: "home" | "files" | "folder") => void } =
    $props();
  let modal: HTMLDialogElement;
  const key = "folio.welcome.1";
  function dismiss() {
    modal.close();
    localStorage.setItem(key, "seen");
  }
  function enter(next: "home" | "files" | "folder") {
    dismiss();
    choose(next);
  }
  onMount(() => {
    const show = () => {
      if (!modal.open) modal.showModal();
    };
    if (!localStorage.getItem(key)) show();
    window.addEventListener("folio-welcome", show);
    return () => window.removeEventListener("folio-welcome", show);
  });
</script>

<dialog
  class="welcome"
  aria-labelledby="intro-heading"
  bind:this={modal}
  oncancel={dismiss}
>
  <div class="spread">
    <div class="print" aria-hidden="true"></div>
    <div class="inside">
      <button class="dismiss" aria-label="Cerrar bienvenida" onclick={dismiss}>
        <X size={18} />
      </button>
      <div class="identity"><img src="/yachay.png" alt="" />Yachay</div>
      <div>
        <p class="edition">EDICIÓN {version}</p>
        <h2 id="intro-heading">Tu biblioteca,<br /><em>a tu ritmo.</em></h2>
        <p class="description">
          Lee EPUB y PDF, escucha audiolibros y reúne tus notas en un solo
          lugar.
        </p>
      </div>
      <div class="start">
        <button class="enter" disabled={busy} onclick={() => enter("home")}>
          Ir a Inicio <ArrowRight size={18} />
        </button>
        <div>
          <button disabled={busy} onclick={() => enter("files")}>
            <BookPlus size={16} />Importar libros
          </button>
          <button disabled={busy} onclick={() => enter("folder")}>
            <FolderPlus size={16} />Importar carpeta
          </button>
        </div>
      </div>
    </div>
  </div>
</dialog>

<style>
  dialog.welcome {
    border: 1px solid var(--line);
    width: min(890px, 91vw);
    max-width: none;
    max-height: 90vh;
    padding: 0;
    border-radius: 23px;
    background: var(--bg);
    color: var(--ink);
    box-shadow: 0 30px 90px #24191555;
    overflow: auto;
  }
  .welcome::backdrop {
    background: #24191599;
    backdrop-filter: blur(15px);
  }
  .spread {
    display: grid;
    grid-template-columns: 43% 57%;
    min-height: clamp(440px, 65vh, 565px);
  }
  .print {
    background: #492d22 url("/horizonte.svg") center/cover no-repeat;
  }
  .inside {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: clamp(28px, 4.2vw, 64px);
    gap: 32px;
  }
  .identity {
    display: flex;
    align-items: center;
    gap: 11px;
    font: 500 30px Georgia;
    letter-spacing: -0.05em;
  }
  .identity img {
    width: 39px;
  }
  .welcome .dismiss {
    position: absolute;
    right: 14px;
    top: 14px;
    padding: 8px;
  }
  .edition {
    font: 600 11px "Segoe UI";
    letter-spacing: 0.2em;
    color: var(--accent);
    margin: 0 0 14px;
  }
  .welcome h2 {
    font: 400 clamp(36px, 4.8vw, 64px)/1.01 Georgia;
    letter-spacing: -0.053em;
  }
  .welcome em {
    color: var(--accent);
  }
  .description {
    max-width: 34ch;
    font-size: 16px;
    line-height: 1.55;
    margin: 19px 0 0;
    opacity: 0.85;
  }
  .start > div {
    display: flex;
    justify-content: space-between;
    gap: 5px;
    margin-top: 12px;
  }
  .start button {
    font-size: 14px;
    justify-content: center;
    padding: 9px 5px;
    gap: 7px;
  }
  .start .enter {
    width: 100%;
    color: var(--bg);
    background: var(--ink);
    padding: 15px;
    border-radius: 13px;
    justify-content: space-between;
    padding-inline: 21px;
    font-weight: 600;
  }
  .start .enter:hover {
    background: var(--accent);
  }
  @media (max-width: 900px), (max-height: 640px) {
    .inside {
      padding: 27px 30px;
      gap: 20px;
    }
    .start button {
      font-size: 13px;
    }
    .spread {
      min-height: 408px;
    }
    .description {
      font-size: 14px;
    }
    .welcome h2 {
      font-size: 39px;
    }
  }
</style>
