<script lang="ts">
  import { watchLoading } from "./loading.svelte";
  import { onMount } from "svelte";
  import { speech, lookup, recognize } from "./access";
  import type { PDFDocumentProxy } from "pdfjs-dist";
  import {
    Volume2,
    ScanText,
    BookOpen,
    Pause,
    Play,
    Square,
  } from "lucide-svelte";
  let {
    doc,
    pos,
    read,
    initial,
  }: {
    doc?: PDFDocumentProxy;
    pos: number;
    read: () => string;
    initial: string;
  } = $props();
  let word = $state(""),
    senses = $state<string[]>([]),
    message = $state(""),
    ocr = $state(""),
    working = $state(false),
    percent = $state(0),
    sourcePage = $state(-1),
    previous = $state(""),
    selection = $state("");
  import { rangeFill } from "./slider";
  let voices = $state<string[]>([]),
    voice = $state(Number(localStorage.voiceIndex ?? -1)),
    rate = $state(Number(localStorage.rate || 0));
  let defining = $state(false);
  async function define() {
    const value = word.trim();
    if (!value || defining) return;
    defining = true;
    previous = value;
    message = "";
    senses = [];
    try {
      senses = await lookup(value);
      if (!senses.length)
        message = "Sin resultados. Prueba con el infinitivo o el singular.";
    } catch (e) {
      message = String(e);
    } finally {
      defining = false;
    }
  }
  onMount(() => {
    void speech("list")
      .then((list) => (voices = list || []))
      .catch((e) => (message = String(e)));
    if (initial) {
      word = initial.trim().split(/\s+/)[0];
      selection = initial;
      void define();
    }
  });
  async function say(op: string, value = "") {
    message = "";
    if (op === "speak" && !value.trim()) {
      message = "Sin texto. Prueba el reconocimiento OCR.";
      return;
    }
    try {
      await speech(op, value);
    } catch (e) {
      message = String(e);
    }
  }
  async function extract() {
    if (!doc) return;
    working = true;
    sourcePage = pos;
    ocr = "";
    percent = 0;
    message = "";
    try {
      ocr = await recognize(
        doc,
        pos,
        localStorage.ocrLang || "spa",
        (n) => (percent = n),
      );
      if (!ocr) message = "No se detectó texto en la página.";
    } catch (e) {
      message = "No se pudo reconocer la página. " + String(e);
    } finally {
      working = false;
    }
  }
  watchLoading(() =>
    working ? "Reconociendo texto…" : defining && "Consultando diccionario…",
  );
</script>

<h3>Herramientas</h3>
<button class="primary" onclick={() => say("speak", selection || read())}>
  <Volume2 />{selection
    ? "Leer selección"
    : doc
      ? "Leer página"
      : "Leer capítulo"}
</button>
<div class="play6">
  <button aria-label="Pausar voz" onclick={() => say("pause")}>
    <Pause />
  </button>
  <button aria-label="Reanudar voz" onclick={() => say("resume")}>
    <Play />
  </button>
  <button aria-label="Detener voz" onclick={() => say("stop")}>
    <Square />
  </button>
</div>
<details class="localVoice">
  <summary>Voz y velocidad</summary>
  <label>
    Voz local<select
      bind:value={voice}
      onchange={(e) => (localStorage.voiceIndex = e.currentTarget.value)}
    >
      <option value={-1}>Predeterminada</option>
      {#each voices as name, i}<option value={i}>{name}</option>{/each}
    </select>
  </label>
  <label>
    Velocidad · {rate}<input
      type="range"
      min="-6"
      max="6"
      bind:value={rate}
      {@attach rangeFill(rate)}
      oninput={(e) => (localStorage.rate = e.currentTarget.value)}
    />
  </label>
  <button
    onclick={() => say("speak", "Esta es la voz que escucharás en Folio.")}
  >
    Probar voz
  </button>
</details>
{#if doc}
  <button disabled={working} onclick={extract}>
    <ScanText />{working
      ? "Reconociendo · " + percent + "%"
      : "Reconocer página (OCR)"}
  </button>
  {#if ocr}
    <small>Página {sourcePage + 1}</small><textarea
      aria-label="Texto reconocido"
      rows="7"
      bind:value={ocr}></textarea>
    <button onclick={() => say("speak", ocr)}>Leer texto reconocido</button>
    <button
      onclick={async () => {
        try {
          await navigator.clipboard.writeText(ocr);
          message = "Texto copiado";
        } catch {
          message = "Selecciona el texto y pulsa Ctrl+C";
        }
      }}
    >
      Copiar texto
    </button>
  {/if}
{/if}
<h3>Diccionario</h3>
<form
  onsubmit={(e) => {
    e.preventDefault();
    void define();
  }}
>
  <input
    aria-label="Palabra en español"
    placeholder="Palabra en español"
    bind:value={word}
  /><button aria-label="Consultar palabra"><BookOpen /></button>
</form>
{#if message}<p role="status">{message}</p>{/if}
{#if senses.length}
  <b>{previous}</b>
  <ol>
    {#each senses as sense}<li>{sense}</li>{/each}
  </ol>
  <small>Wikcionario · Kaikki.org · CC BY-SA 4.0</small>
{/if}

<style>
  .localVoice summary {
    cursor: pointer;
    padding: 8px 0;
  }
  .localVoice label {
    display: grid;
    gap: 6px;
    margin: 8px 0;
  }
  .localVoice select,
  .localVoice input {
    min-width: 0;
    width: 100%;
  }
</style>
