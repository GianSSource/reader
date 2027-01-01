<script lang="ts">
  import "./moduleEditor.css";
  import { onMount } from "svelte";
  import ModuleOrder from "./ModuleOrder.svelte";
  import { Plus, X, Pin, PanelLeft, Check, RotateCcw } from "lucide-svelte";
  import {
    defaults,
    modes,
    permanent,
    presetName,
    presets,
    sections,
    titleOf,
    moduleById,
    type Sidebar,
  } from "./sidebar";
  let {
    draft = $bindable(),
    shelves,
    profile,
    finish,
  }: {
    draft: Sidebar;
    shelves: string[];
    profile: string;
    finish: (commit: boolean) => void;
  } = $props();
  const sliders = [
    ["width", "Ancho expandido", 182, 300],
    ["size", "Tamaño de iconos", 16, 22],
    ["gap", "Espacio entre módulos", 0, 9],
  ] as const;
  let dialog: HTMLDialogElement;
  let design = $state(false),
    group = $state("");
  const selected = $derived(presetName(draft.items));
  const choices = $derived(
    [...sections.map((s) => s.id), ...shelves.map((s) => "pin:" + s)].filter(
      (id) => !draft.items.includes(id),
    ),
  );
  onMount(() => dialog.showModal());
  function insert(id: string) {
    if (!draft.items.includes(id)) draft.items.push(id);
  }
  function groupTitle() {
    const name = group.trim();
    if (name) {
      insert("group:" + name);
      group = "";
    }
  }
</script>

<dialog
  bind:this={dialog}
  class="sidebarEditor moduleEditor"
  aria-labelledby="sidebarTitle"
  oncancel={(e) => {
    e.preventDefault();
    finish(false);
  }}
>
  <header>
    <div>
      <small>PERFIL · {profile}</small>
      <h2 id="sidebarTitle">Barra lateral</h2>
    </div>
    <button aria-label="Cancelar personalización" onclick={() => finish(false)}>
      <X size={18} />
    </button>
  </header>
  <div class="switcher">
    <button aria-pressed={!design} onclick={() => (design = false)}>
      Módulos
    </button>
    <button aria-pressed={design} onclick={() => (design = true)}>
      Diseño
    </button>
  </div>
  <div class="body">
    {#if design}
      <h3>Visualización</h3>
      <div class="modes">
        {#each Object.entries(modes) as [key, label]}
          <button
            aria-pressed={draft.mode === key}
            onclick={() => (draft.mode = key)}
          >
            <PanelLeft size={16} />{label}
          </button>
        {/each}
      </div>
      <p>
        {draft.mode === "hidden"
          ? "Acerca el cursor al borde izquierdo o pulsa F6 para mostrar la barra."
          : draft.mode === "auto"
            ? "La barra se expande al acercar el cursor y se recoge al salir."
            : draft.mode === "compact"
              ? "Solo iconos. Pasa el cursor para ver cada nombre."
              : "Iconos y etiquetas siempre visibles."}
      </p>
      {#each sliders as [key, label, min, max]}
        <label class="slider">
          {label}<output>{draft[key]} px</output>
          <input
            type="range"
            aria-label={label}
            {min}
            {max}
            bind:value={draft[key]}
          />
        </label>
      {/each}
      <label class="option">
        <input type="checkbox" bind:checked={draft.counts} /> Mostrar número de descargas
        pendientes
      </label>
      <label class="option">
        <input type="checkbox" bind:checked={draft.motion} /> Animar la barra lateral
      </label>
      <h3>Pantalla inicial</h3>
      <select aria-label="Pantalla inicial" bind:value={draft.start}>
        {#each sections.filter((s) => !["collections", "intelligence"].includes(s.id)) as s}
          <option value={s.id}>{s.label}</option>
        {/each}
      </select>
    {:else}
      <h3>Distribución <small>{selected}</small></h3>
      <div class="presets">
        {#each Object.keys(presets) as name}
          <button
            aria-pressed={selected === name}
            onclick={() => (draft.items = [...presets[name]])}
          >
            {name}
          </button>
        {/each}
      </div>
      <p>
        Arrastra para ordenar o usa las flechas. La vista previa se actualiza en
        la barra lateral.
      </p>
      <h3>Visibles</h3>
      <ModuleOrder
        bind:items={draft.items}
        {moduleById}
        {titleOf}
        {permanent}
      />
      <div class="add">
        <input
          aria-label="Nombre del grupo"
          placeholder="Nombre del grupo"
          maxlength="32"
          bind:value={group}
          onkeydown={(e) => {
            if (e.key === "Enter") groupTitle();
          }}
        />
        <button
          disabled={!group.trim() ||
            draft.items.includes("group:" + group.trim())}
          onclick={groupTitle}
        >
          Crear grupo
        </button>
        <button onclick={() => insert("line:" + crypto.randomUUID())}>
          Separador
        </button>
      </div>
      {#if choices.length}<h3>Disponibles</h3>{/if}
      {#each choices as id}
        <button
          class="available"
          aria-label={(id.startsWith("pin:") ? "Anclar " : "Añadir ") +
            titleOf(id)}
          onclick={() => insert(id)}
        >
          {#if id.startsWith("pin:")}<Pin size={15} />{/if}<span>
            {titleOf(id)}
          </span><Plus size={16} />
        </button>
      {/each}
    {/if}
  </div>
  <div class="editorActions">
    <button
      onclick={() => {
        draft = defaults();
        group = "";
      }}
    >
      <RotateCcw size={14} /> Restablecer
    </button>
    <button onclick={() => finish(false)}>Cancelar</button>
    <button class="save" onclick={() => finish(true)}>
      <Check size={15} /> Guardar
    </button>
  </div>
</dialog>
