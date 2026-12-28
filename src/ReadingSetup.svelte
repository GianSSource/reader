<script lang="ts">
  import { BookOpen, Check, Maximize2, Plus, Trash2 } from "lucide-svelte";
  import { config } from "./workspace";
  import { rangeFill } from "./slider";
  import type { PageEffect } from "./advanced";

  type Preset = {
    font: string;
    leading: number;
    width: number;
    margin: number;
    warmth: number;
    theme: string;
    zoom: number;
    layout: string;
    effect: PageEffect;
    duration: number;
    texture: string;
    strength: number;
    pace: number;
    line: boolean;
  };
  let {
    pdf,
    texture = $bindable(),
    strength = $bindable(),
    pace = $bindable(),
    line = $bindable(),
    snapshot,
    apply,
    immerse,
    back,
    estimate,
  }: {
    pdf: boolean;
    texture: string;
    strength: number;
    pace: number;
    line: boolean;
    snapshot: () => Preset;
    apply: (p: Preset) => void;
    immerse: () => void;
    back: () => void;
    estimate: string;
  } = $props();

  const papers = [
    ["plain", "Liso"],
    ["fiber", "Fibra"],
    ["linen", "Lino"],
    ["vellum", "Pergamino"],
  ];
  const storageKey = () =>
    "folio.styles." + JSON.stringify([$config.name, pdf ? "pdf" : "epub"]);
  type Profile = { name: string; style: Preset };
  function load(): Profile[] {
    try {
      return JSON.parse(localStorage.getItem(storageKey()) || "[]");
    } catch {
      return [];
    }
  }
  let profiles = $state<Profile[]>(load());
  let name = $state(""),
    status = $state("");
  function persist(next: Profile[], message: string) {
    try {
      localStorage.setItem(storageKey(), JSON.stringify(next));
      profiles = next;
      status = message;
    } catch {
      status = "No se pudo guardar en este dispositivo.";
    }
  }
  function save() {
    const key = name.trim();
    if (!key) return;
    persist(
      [
        { name: key, style: snapshot() },
        ...profiles.filter((p) => p.name !== key),
      ],
      "Guardado · " + key,
    );
    name = "";
  }
</script>

<section class="studio">
  <button class="backLink" onclick={back}>‹ Opciones de lectura</button>
  <h3>Papel y lectura</h3>
  <div class="samples">
    {#each papers as paper}
      <button
        aria-pressed={texture === paper[0]}
        onclick={() => (texture = paper[0])}
      >
        <i class="paperLayer" data-stock={paper[0]}></i>{paper[1]}
      </button>
    {/each}
  </div>
  {#if texture !== "plain"}
    <label>
      Intensidad · {strength} %
      <input
        aria-label="Intensidad del papel"
        type="range"
        min="5"
        max="100"
        step="5"
        {@attach rangeFill(strength)}
        bind:value={strength}
      />
    </label>
  {/if}
  <h4>Tiempo restante</h4>
  <strong>{estimate}</strong>
  <label>
    Ritmo · {pace} palabras/min
    <input
      aria-label="Ritmo de lectura"
      type="range"
      min="100"
      max="500"
      step="10"
      {@attach rangeFill(pace)}
      bind:value={pace}
    />
  </label>
  {#if pdf}<small>Estimación de 250 palabras por página.</small>{/if}
  <h4>Modo inmersivo</h4>
  <label class="lineChoice">
    <input type="checkbox" bind:checked={line} /> Línea de progreso
  </label>
  <button class="launch" onclick={immerse}>
    <Maximize2 size={16} /> Entrar en modo inmersivo
  </button>
  <small>Pulsa Esc para salir.</small>
  <h4>Perfiles de lectura · {pdf ? "PDF" : "EPUB"}</h4>
  <small>
    Guarda el aspecto, la distribución, el ritmo y el efecto de página actuales.
  </small>
  <form
    onsubmit={(e) => {
      e.preventDefault();
      save();
    }}
  >
    <input
      maxlength="36"
      placeholder="Nombre del perfil"
      aria-label="Nombre del perfil de lectura"
      bind:value={name}
    />
    <button
      type="submit"
      disabled={!name.trim()}
      aria-label="Guardar perfil de lectura"
    >
      <Plus size={15} />{profiles.some((p) => p.name === name.trim())
        ? "Actualizar"
        : "Guardar"}
    </button>
  </form>
  {#each profiles as item (item.name)}
    <div class="profileRow">
      <button
        aria-label={"Aplicar " + item.name}
        onclick={() => apply(item.style)}
      >
        <BookOpen size={15} /><span>{item.name}</span>
      </button>
      <button
        aria-label={"Eliminar " + item.name}
        onclick={() =>
          persist(
            profiles.filter((p) => p.name !== item.name),
            "Perfil eliminado",
          )}
      >
        <Trash2 size={15} />
      </button>
    </div>
  {/each}
  {#if status}<small role="status"><Check size={14} /> {status}</small>{/if}
</section>

<style>
  .studio h3 {
    font: 25px Georgia;
    margin: 8px 0 12px;
  }
  .studio h4 {
    border-top: 1px solid var(--line);
    padding-top: 14px;
    margin: 16px 0 9px;
  }
  .studio strong {
    font: 17px Georgia;
  }
  .studio small {
    display: block;
    opacity: 0.82;
    line-height: 1.45;
    margin-top: 6px;
  }
  .studio .backLink {
    padding: 4px 0;
    font-size: 12px;
  }
  .samples {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 4px;
  }
  .samples button {
    flex-direction: column;
    font-size: 11px;
    padding: 5px 2px;
    gap: 5px;
    border: 1px solid transparent;
  }
  .samples button[aria-pressed="true"] {
    border-color: var(--accent);
    background: var(--panel);
  }
  .samples i {
    width: 100%;
    height: 42px;
    border-radius: 5px;
    background-color: #efe5cf;
  }
  .studio label {
    font-size: 13px;
    margin: 10px 0;
    gap: 6px;
  }
  .studio .lineChoice {
    flex-direction: row;
    align-items: center;
  }
  .lineChoice input {
    width: auto;
    accent-color: var(--accent);
  }
  .studio .launch {
    justify-content: center;
    color: white;
    background: #205c50;
  }
  .studio form,
  .profileRow {
    display: flex;
    gap: 6px;
    margin-top: 9px;
  }
  .studio form input {
    min-width: 0;
    flex: 1;
    color: inherit;
    padding: 8px;
    border: 1px solid var(--line);
    border-radius: 9px;
    background: var(--panel);
  }
  .studio form button,
  .profileRow button:last-child {
    width: auto;
    font-size: 12px;
  }
  .profileRow button {
    min-width: 0;
  }
  .profileRow span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
