<script lang="ts">
  import { invoke } from "@tauri-apps/api/core";
  import { working } from "./workspace";
  import { copies, size } from "./cache";
  import { HardDrive } from "lucide-svelte";
  type Report = {
    added: number;
    moved: number;
    hashed: number;
    errors: number;
    duplicates: [string, string][];
    missing: [number, string][];
  };
  let report = $state<Report>(),
    feedback = $state(""),
    running = $state(false);
  async function audit(id?: number) {
    if ($working) return;
    running = true;
    $working = true;
    feedback = "";
    try {
      if (id !== undefined && !(await invoke("relink", { id }))) return;
      report = await invoke<Report>("audit_library");
      window.dispatchEvent(new Event("folio-refresh"));
    } catch (e) {
      feedback = String(e);
    } finally {
      running = false;
      $working = false;
    }
  }
</script>

<div class="box6 disk">
  <h3><HardDrive />Biblioteca y almacenamiento</h3>
  <div class="summary">
    <strong>{size(Object.values($copies).reduce((n, v) => n + v, 0))}</strong> · {Object.keys(
      $copies,
    ).length} libros sin conexión
  </div>
  <p>
    Guarda libros desde Editar ficha. Las copias pertenecen a este perfil y se
    leen antes que el original.
  </p>
  <p>
    La revisión busca contenido idéntico, comprueba rutas y actualiza los libros
    reubicados en carpetas supervisadas. La primera revisión puede tardar en el
    NAS.
  </p>
  <button class="primary" disabled={$working} onclick={() => audit()}>
    {running ? "Revisando archivos…" : "Revisar biblioteca"}
  </button>
  {#if feedback}<p role="alert">{feedback}</p>{/if}
  {#if report}
    <p role="status">
      Añadidos: {report.added} · Reubicados: {report.moved} · Huellas calculadas:
      {report.hashed} · Errores: {report.errors}
    </p>
    <details>
      <summary>Duplicados exactos ({report.duplicates.length})</summary>
      <p>Se conservan los originales. Las copias nuevas no se importan.</p>
      {#each report.duplicates as pair}<div class="pair">
          <b>{pair[0]}</b><br />{pair[1]}
        </div>{/each}
    </details>
    <details open={report.missing.length > 0}>
      <summary>Rutas no disponibles ({report.missing.length})</summary>
      <p>
        Comprueba la conexión antes de vincular. Si falta la huella original,
        asegúrate de seleccionar el mismo libro para conservar las notas.
      </p>
      {#each report.missing as [id, path]}<div class="pair">
          {path}
          <button disabled={$working} onclick={() => audit(id)}>
            Vincular archivo
          </button>
        </div>{/each}
    </details>
  {/if}
</div>

<style>
  .disk {
    grid-column: 1/-1 !important;
    overflow-wrap: anywhere;
  }
  .summary {
    font-size: 14px;
  }
  .summary strong {
    font: 26px Georgia;
  }
  details {
    border-top: 1px solid var(--line);
    padding: 12px 0;
  }
  summary {
    cursor: pointer;
    font-size: 14px;
    font-weight: 600;
  }
  .pair {
    padding: 12px;
    font-size: 13px;
    border-radius: 9px;
    background: var(--bg);
    margin: 8px 0;
  }
</style>
