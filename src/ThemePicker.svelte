<script lang="ts">
  import { basics, palettes, paletteFor, oppositeTheme } from "./themes";
  import { colors } from "./workspace";
  import { Sun, Moon } from "lucide-svelte";

  let {
    theme,
    setTheme,
    reader = false,
  }: {
    theme: string;
    setTheme: (id: string) => void;
    reader?: boolean;
  } = $props();

  const active = $derived(paletteFor(theme));
  const options = $derived<
    Array<{
      id: string;
      label: string;
      bg: string;
      ink: string;
      detail?: string;
    }>
  >([
    ...palettes.map((p) => {
      const id = active?.id === p.id ? theme : p.id;
      const { label, bg, ink, detail } = paletteFor(id)!;
      return { id, label, bg, ink, detail };
    }),
    ...basics,
    { id: "custom", label: "Personalizado", bg: $colors.bg, ink: $colors.ink },
  ]);
</script>

<div class={reader ? "themeGrid" : "themeStrip"} role="group" aria-label="Tema">
  {#each options as item}
    <button aria-pressed={theme === item.id} onclick={() => setTheme(item.id)}>
      <span
        class={reader ? "themeSample" : "pageSample"}
        aria-hidden="true"
        style:background={item.bg}
        style:color={item.ink}
        style:--sample-detail={item.detail}
      >
        Aa{#if !reader}<i></i>{/if}
      </span>
      {item.label}
    </button>
  {/each}
</div>
{#if active}
  <button class="paletteMode" onclick={() => setTheme(oppositeTheme(theme))}>
    {#if active.dark}<Sun size={16} />{:else}<Moon size={16} />{/if}
    {active.label} en modo {active.dark ? "claro" : "oscuro"}
  </button>
{/if}

<style>
  .pageSample::before,
  .themeSample::before {
    content: "";
    position: absolute;
    inset: auto 0 0;
    height: 5px;
    background: var(--sample-detail, transparent);
  }
  .pageSample,
  .themeSample {
    position: relative;
    overflow: hidden;
  }
  :global(main) .paletteMode {
    margin: 14px auto 0;
    padding: 8px 14px;
    background: var(--tint);
    color: var(--ink);
    font-size: 13px;
    border-radius: 18px;
  }
  .paletteMode:hover {
    box-shadow: inset 0 0 0 1px var(--accent);
  }
</style>
