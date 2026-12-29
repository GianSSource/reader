<script lang="ts">
  import { invoke } from "@tauri-apps/api/core";
  import { RefreshCw, ArrowUpRight, Download } from "lucide-svelte";
  import {
    version,
    release,
    automatic,
    checking,
    updateError,
    checkUpdates,
    autoCheck,
  } from "./updates";
  async function open(download: boolean) {
    if (!$release) return;
    try {
      await invoke("open_version", { tag: $release.tag, download });
    } catch {
      $updateError = "No se pudo abrir el navegador.";
    }
  }
</script>

<section class="releases" aria-label="Actualizaciones de Yachay">
  <div class="about">
    <img src="/yachay.svg" alt="" />
    <div>
      <h3>Yachay <small> v{version}</small></h3>
      <button onclick={() => window.dispatchEvent(new Event("folio-welcome"))}>
        Ver bienvenida <ArrowUpRight size={14} />
      </button>
    </div>
  </div>
  <div class="details">
    <h3>Actualizaciones de GitHub</h3>
    <p role="status">
      {#if $checking}Consultando versiones…{:else if $updateError}{$updateError}{:else if $release?.available}Yachay
        {$release.tag} está disponible. El ZIP contiene el código fuente.{:else if $release}Estás
        al día.{:else}Consulta las versiones estables de GianSSource/yachay-reader.{/if}
    </p>
    <div class="buttons">
      <button class="primary" disabled={$checking} onclick={checkUpdates}>
        <RefreshCw size={15} />Buscar actualizaciones
      </button>
      {#if $release?.available}
        <button onclick={() => open(false)}>
          Ver en GitHub <ArrowUpRight size={15} />
        </button>
        <button onclick={() => open(true)}>
          <Download size={15} />Descargar código ZIP
        </button>
      {/if}
    </div>
    <label>
      <input
        type="checkbox"
        checked={$automatic}
        onchange={(e) => autoCheck(e.currentTarget.checked)}
      />Comprobar al iniciar, una vez al día
    </label>
  </div>
</section>

<style>
  .releases {
    display: grid;
    grid-template-columns: minmax(190px, 1fr) 2fr;
    gap: 20px;
    border: 1px solid var(--line);
    padding: 24px;
    border-radius: 20px;
    margin: 0 0 18px;
    max-width: 1400px;
    background: linear-gradient(
      105deg,
      color-mix(in srgb, var(--accent) 12%, var(--bg)),
      var(--panel)
    );
  }
  .about,
  .buttons,
  label {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .about img {
    width: clamp(50px, 5vw, 76px);
  }
  .releases .about h3 {
    font: 30px Georgia;
    letter-spacing: -0.04em;
    margin: 0;
  }
  .about small {
    font: 12px "Segoe UI";
    letter-spacing: 0;
    margin-left: 5px;
  }
  .releases button,
  .releases label {
    font-size: 13px;
    gap: 7px;
  }
  .releases .about button {
    padding: 5px 0;
  }
  .details h3 {
    font: 600 16px "Segoe UI";
    margin: 0;
  }
  .details p {
    font-size: 14px;
    margin: 6px 0 14px;
  }
  .buttons {
    flex-wrap: wrap;
    gap: 5px;
  }
  .releases label {
    padding: 0;
    background: none;
    cursor: pointer;
    margin-top: 14px;
  }
  .releases label input {
    appearance: auto;
    width: 16px;
    height: 16px;
    accent-color: var(--accent);
    margin: 0;
  }
  @media (max-width: 900px) {
    .releases {
      grid-template-columns: 1fr;
      gap: 14px;
      padding: 18px;
    }
  }
</style>
