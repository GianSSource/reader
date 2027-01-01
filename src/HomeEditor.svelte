<script lang="ts">
  import "./moduleEditor.css";
  import { onMount } from "svelte";
  import { Plus, X, Check, RotateCcw } from "lucide-svelte";
  import ModuleOrder from "./ModuleOrder.svelte";
  import { byId, layouts, modules, titleOf } from "./homeLayout";

  let {
    items = $bindable(),
    profile,
    finish,
  }: {
    items: string[];
    profile: string;
    finish: (save: boolean) => boolean;
  } = $props();
  let dialog: HTMLDialogElement;
  let error = $state(false);
  const choices = $derived(modules.filter((m) => !items.includes(m.id)));
  const selected = $derived(
    Object.keys(layouts).find(
      (name) => layouts[name].join() === items.join(),
    ) ?? "Personalizado",
  );
  onMount(() => dialog.showModal());
</script>

<dialog
  class="homeEditor moduleEditor"
  bind:this={dialog}
  aria-labelledby="homeTitle"
  oncancel={(e) => {
    e.preventDefault();
    finish(false);
  }}
>
  <header>
    <div>
      <small>PERFIL · {profile}</small>
      <h2 id="homeTitle">Personalizar Inicio</h2>
    </div>
    <button aria-label="Cerrar sin guardar" onclick={() => finish(false)}>
      <X size={18} />
    </button>
  </header>
  <div class="body">
    <h3>Distribución <small>{selected}</small></h3>
    <div class="presets">
      {#each Object.keys(layouts) as name}
        <button
          aria-pressed={selected === name}
          onclick={() => (items = [...layouts[name]])}
        >
          {name}
        </button>
      {/each}
    </div>
    <p>
      Arrastra los módulos o usa las flechas para ordenarlos. Los cambios se
      muestran en Inicio.
    </p>
    <h3>Visibles <small>{items.length}</small></h3>
    <ModuleOrder bind:items moduleById={byId} {titleOf} />
    {#if !items.length}<p>
        Elige un módulo abajo o guarda un inicio vacío.
      </p>{/if}
    {#if choices.length}<h3>Disponibles</h3>{/if}
    {#each choices as item}
      <button
        class="available"
        aria-label={"Añadir " + item.label}
        onclick={() => items.push(item.id)}
      >
        <item.icon size={16} /><span>{item.label}</span><Plus size={16} />
      </button>
    {/each}
    {#if items.includes("quote")}<p>
        La cita aparece cuando hay un fragmento destacado.
      </p>{/if}
  </div>
  {#if error}<p role="alert">
      No se pudo guardar la distribución en este equipo.
    </p>{/if}
  <div class="editorActions">
    <button onclick={() => (items = [...layouts.Lector])}>
      <RotateCcw size={14} /> Restablecer
    </button>
    <button onclick={() => finish(false)}>Cancelar</button>
    <button
      class="save"
      onclick={() => {
        if (!finish(true)) error = true;
      }}
    >
      <Check size={15} /> Guardar
    </button>
  </div>
</dialog>
