<script lang="ts">
  import {
    ArrowUp,
    ArrowDown,
    GripVertical,
    LockKeyhole,
    Minus,
    Pin,
    PanelLeft,
  } from "lucide-svelte";
  let {
    items = $bindable(),
    moduleById,
    titleOf,
    permanent = [],
  }: {
    items: string[];
    moduleById: Record<string, { icon: typeof PanelLeft }>;
    titleOf: (id: string) => string;
    permanent?: string[];
  } = $props();
  let dragging = $state(""),
    over = $state("");
  function move(id: string, to: number) {
    const index = items.indexOf(id);
    if (index < 0 || to < 0 || to >= items.length || index === to) return;
    items.splice(index, 1);
    items.splice(to, 0, id);
  }
  function draggableRow(el: HTMLElement, id: string) {
    el.draggable = true;
    el.ondragstart = (e) => {
      dragging = id;
      e.dataTransfer?.setData("text/plain", id);
      if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
    };
    el.ondragover = (e) => {
      if (dragging) {
        e.preventDefault();
        over = id;
      }
    };
    el.ondrop = (e) => {
      if (dragging) {
        e.preventDefault();
        move(dragging, items.indexOf(id));
        dragging = over = "";
      }
    };
    el.ondragend = () => {
      dragging = over = "";
    };
  }
</script>

{#snippet symbol(Icon: typeof PanelLeft)}<Icon size={16} />{/snippet}
{#each items as id, i (id)}
  <div
    {@attach (el) => draggableRow(el, id)}
    class={{ row: true, over: over === id && dragging !== id }}
  >
    <GripVertical size={15} />
    {#if moduleById[id]}{@render symbol(moduleById[id].icon)}
    {:else if id.startsWith("pin:")}<Pin size={15} />{/if}
    <span>{titleOf(id)}</span>
    <button
      aria-label={"Subir " + titleOf(id)}
      disabled={i === 0}
      onclick={() => move(id, i - 1)}
    >
      <ArrowUp size={15} />
    </button>
    <button
      aria-label={"Bajar " + titleOf(id)}
      disabled={i === items.length - 1}
      onclick={() => move(id, i + 1)}
    >
      <ArrowDown size={15} />
    </button>
    {#if permanent.includes(id)}<i title="Acceso permanente">
        <LockKeyhole size={13} />
      </i>
    {:else}<button
        aria-label={"Ocultar " + titleOf(id)}
        onclick={() => items.splice(i, 1)}
      >
        <Minus size={15} />
      </button>{/if}
  </div>
{/each}

<style>
  .row {
    display: flex;
    align-items: center;
    gap: 6px;
    cursor: grab;
    border-radius: 10px;
    padding: 3px 6px;
    min-height: 39px;
    width: 100%;
  }
  .row:hover,
  .row button:hover:enabled {
    background: var(--tint);
  }
  .row button,
  i {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: none;
    width: 30px;
    min-height: 32px;
    padding: 0;
    color: inherit;
    border-radius: 9px;
  }
  button:disabled,
  i {
    opacity: 0.42;
  }
  span {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .over {
    box-shadow: inset 0 2px var(--ink);
  }
</style>
