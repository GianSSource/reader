<script lang="ts">
  import { invoke } from "@tauri-apps/api/core";
  let {
    beforeClose,
    failed,
  }: { beforeClose: () => void; failed: (message: string) => void } = $props();
  async function action(op: string) {
    try {
      if (op === "close") beforeClose();
      await invoke("window_action", { op });
    } catch (e) {
      failed(String(e));
    }
  }
</script>

<div class="chrome-bar">
  <div
    class="move-zone"
    role="presentation"
    onmousedown={(e) => {
      if (e.button === 0) void action(e.detail === 2 ? "maximize" : "drag");
    }}
  ></div>
  <div class="lights" role="group" aria-label="Ventana">
    <button
      aria-label="Maximizar o restaurar"
      title="Maximizar o restaurar"
      onclick={() => action("maximize")}
    >
      <span class="green"></span>
    </button>
    <button
      aria-label="Minimizar"
      title="Minimizar"
      onclick={() => action("minimize")}
    >
      <span class="yellow"></span>
    </button>
    <button
      aria-label="Cerrar Yachay"
      title="Cerrar Yachay"
      onclick={() => action("close")}
    >
      <span class="red"></span>
    </button>
  </div>
</div>

<style>
  .chrome-bar {
    position: absolute;
    inset: 0 0 auto;
    display: flex;
    align-items: center;
    height: 34px;
    padding: 3px 12px 0 4px;
    user-select: none;
  }
  .move-zone {
    flex: 1;
    height: 100%;
  }
  .lights {
    display: flex;
    align-items: center;
  }
  .lights button {
    width: 25px;
    height: 28px;
    display: grid;
    place-items: center;
    padding: 0;
    border-radius: 7px;
    background: transparent;
  }
  .lights button:focus-visible {
    outline: 2px solid var(--ink);
  }
  .lights span {
    width: 14px;
    height: 14px;
    position: relative;
    border-radius: 50%;
    box-shadow:
      inset 0 0 0 1px #34200925,
      inset 0 1px 1px #ffffff42,
      0 1px 2px #0001;
  }
  .green {
    background: #28c840;
  }
  .lights .green:before {
    top: 3.5px;
    left: 3.5px;
    width: 7px;
    height: 7px;
    background: #064925;
    border-radius: 1px;
    clip-path: polygon(
      0 0,
      75% 0,
      0 75%,
      0 100%,
      25% 100%,
      100% 25%,
      100% 100%,
      0 100%
    );
  }
  .yellow {
    background: #ffbd44;
  }
  .red {
    background: #ff605c;
  }
  .lights span:before,
  .lights .red:after {
    content: "";
    position: absolute;
    top: 6px;
    left: 3px;
    width: 8px;
    height: 1.6px;
    border-radius: 2px;
    background: #55220b;
    opacity: 0;
  }
  .lights .red:before {
    transform: rotate(45deg);
  }
  .lights .red:after {
    transform: rotate(-45deg);
  }
  .lights:hover span:before,
  .lights:hover .red:after,
  .lights:focus-within span:before,
  .lights:focus-within .red:after {
    opacity: 0.85;
  }
  .lights button:active span {
    filter: brightness(0.87);
  }
  :global(main:has(.chrome-bar)) {
    padding-top: 34px;
  }
  :global(main:has(.chrome-bar) > nav) {
    top: 102px;
    max-height: calc(100vh - 189px);
  }
  :global(main:has(.chrome-bar) .restore) {
    top: 42px;
  }
  :global(main:has(.chrome-bar) > section.shelf) {
    padding-top: 8px;
  }
  :global(main:has(.chrome-bar) .rail) {
    z-index: 1;
  }
</style>
