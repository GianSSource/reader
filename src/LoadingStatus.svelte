<script lang="ts">
  import Loader from "./Loader.svelte";
  import { loading, importVisible } from "./loading.svelte";
  let card = $state<HTMLDivElement>();
  let active = $derived(!!$loading && !$importVisible);
  $effect(() => {
    if (!active || !card) return;
    const panel = card;
    // Avoid flashing the status during very fast reader actions.
    const timer = setTimeout(() => panel.showPopover(), 140);
    return () => {
      clearTimeout(timer);
      panel.hidePopover();
    };
  });
</script>

<div
  bind:this={card}
  popover="manual"
  role="status"
  class="folio-status"
  aria-live="polite"
>
  {#if active}<Loader /><span>{$loading}</span>{/if}
</div>

<style>
  .folio-status {
    position: fixed;
    inset: auto 24px 54px auto;
    margin: 0;
    padding: 14px 18px 18px;
    width: 186px;
    box-sizing: border-box;
    border-radius: 20px;
    border: 1px solid #ffffff24;
    background: var(--brand-base, #171a22);
    color: var(--on-brand, #f0f9ff);
    pointer-events: none;
    text-align: center;
    box-shadow: 0 12px 42px #0003;
    font:
      500 13px/1.4 "Segoe UI",
      sans-serif;
  }
  .folio-status::backdrop {
    pointer-events: none;
  }
  .folio-status span {
    display: block;
    margin-top: 10px;
    overflow-wrap: anywhere;
  }
</style>
