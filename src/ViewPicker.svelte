<script lang="ts">
  import { tick } from "svelte";
  import {
    Check,
    ChevronDown,
    GalleryHorizontalEnd,
    Layers,
    LayoutGrid,
    List,
    PanelsTopLeft,
  } from "lucide-svelte";

  let { layout = $bindable() }: { layout: string } = $props();
  const views = [
    { id: "gallery", name: "Galería", icon: PanelsTopLeft },
    { id: "cinema", name: "Estantería", icon: GalleryHorizontalEnd },
    { id: "flow3d", name: "Cover Flow 3D", icon: Layers },
    { id: "grid", name: "Cuadrícula", icon: LayoutGrid },
    { id: "list", name: "Lista", icon: List },
  ];
  const current = $derived(views.find((v) => v.id === layout) ?? views[0]);
  let open = $state(false);
  let root: HTMLDivElement;
  let trigger: HTMLButtonElement;
  let menu = $state<HTMLDivElement>();

  async function show() {
    open = true;
    await tick();
    menu?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus();
  }

  function close() {
    open = false;
    trigger.focus();
  }

  function navigate(event: KeyboardEvent) {
    if (!menu) return;
    const items = Array.from(menu.querySelectorAll("button"));
    const index = items.indexOf(event.target as HTMLButtonElement);
    const next: Record<string, number> = {
      ArrowDown: (index + 1) % items.length,
      ArrowUp: (index + items.length - 1) % items.length,
      Home: 0,
      End: items.length - 1,
    };
    if (event.key === "Escape") close();
    else if (event.key === "ArrowLeft" || event.key === "ArrowRight")
      event.stopPropagation();
    else if (Object.hasOwn(next, event.key)) items[next[event.key]].focus();
    else return;
    event.preventDefault();
    event.stopPropagation();
  }
</script>

<svelte:window
  onpointerdown={(event) => {
    if (open && !root.contains(event.target as Node)) open = false;
  }}
/>
<div
  class="viewPicker"
  bind:this={root}
  onfocusout={(event) => {
    if (event.relatedTarget && !root.contains(event.relatedTarget as Node))
      open = false;
  }}
>
  <button
    class="viewTrigger"
    bind:this={trigger}
    aria-label="Cambiar vista"
    aria-haspopup="menu"
    aria-expanded={open}
    title={`Cambiar vista · ${current.name}`}
    onclick={() => (open ? close() : show())}
    onkeydown={(event) => {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        void show();
      }
    }}
  >
    <current.icon aria-hidden="true" />
    <ChevronDown aria-hidden="true" />
  </button>
  {#if open}
    <div
      class="viewMenu"
      role="menu"
      aria-label="Vistas de biblioteca"
      bind:this={menu}
      onkeydown={navigate}
      tabindex="-1"
    >
      {#each views as view}
        <button
          role="menuitemradio"
          aria-checked={layout === view.id}
          tabindex="-1"
          onclick={() => {
            layout = view.id;
            close();
          }}
        >
          <view.icon aria-hidden="true" />
          {view.name}
          {#if layout === view.id}<Check aria-hidden="true" />{/if}
        </button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .viewPicker {
    position: relative;
  }
  .viewPicker .viewTrigger {
    height: 36px;
    padding: 0 9px 0 12px;
    gap: 7px;
    background: color-mix(in srgb, currentColor 7%, transparent);
    border: 1px solid color-mix(in srgb, currentColor 19%, transparent);
    border-radius: 12px;
  }
  .viewTrigger :global(svg:last-child) {
    width: 14px;
    height: 14px;
    transition: transform 150ms;
  }
  .viewTrigger[aria-expanded="true"] :global(svg:last-child) {
    transform: rotate(180deg);
  }
  .viewPicker .viewTrigger:is(:hover, [aria-expanded="true"]) {
    background: color-mix(in srgb, currentColor 15%, transparent);
  }
  .viewMenu {
    position: absolute;
    z-index: 9;
    top: calc(100% + 8px);
    right: 0;
    display: grid;
    gap: 2px;
    width: 190px;
    padding: 6px;
    border-radius: 15px;
    background: var(--bg);
    color: var(--ink);
    border: 1px solid color-mix(in srgb, currentColor 15%, transparent);
    box-shadow: 0 12px 32px #091b2933;
  }
  :global(.showroom) .viewMenu {
    background: #252933;
    color: #f6f7fa;
  }
  :global(.theater) .viewMenu {
    background: #262628;
  }
  .viewMenu button {
    padding: 10px 12px;
    font-size: 14px;
    gap: 12px;
  }
  .viewMenu :global(svg) {
    width: 17px;
    height: 17px;
  }
  .viewMenu :global(svg:nth-of-type(2)) {
    margin-left: auto;
  }
  .viewMenu button:is(:hover, :focus-visible) {
    background: color-mix(in srgb, currentColor 9%, transparent);
  }
  .viewMenu button[aria-checked="true"] {
    color: white;
    background: #254a98;
  }
  .viewMenu button:focus-visible {
    outline: 1px solid currentColor;
    outline-offset: -3px;
  }
</style>
