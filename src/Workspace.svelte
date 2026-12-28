<script lang="ts">
  import { watchLoading } from "./loading.svelte";
  import Storage from "./Storage.svelte";
  import {
    UserRound,
    UserPlus,
    ArchiveRestore,
    FolderOpen,
    RefreshCw,
    SwatchBook,
  } from "lucide-svelte";
  import {
    config,
    expanded,
    setExpanded,
    working,
    message,
    review,
    reload,
    colors,
  } from "./workspace";
  import { invoke } from "@tauri-apps/api/core";
  let { apply, profile }: { apply: () => void; profile: boolean } = $props();
  let restoring = $state(false),
    target = $state("");
  let initials = $derived(
    $config.name
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0])
      .join("")
      .toUpperCase(),
  );
  let duplicate = $derived(
    $config.profiles.some((p) => p.toLowerCase() === name.trim().toLowerCase()),
  );
  let name = $state(""),
    pending = $state(false),
    error = $state("");
  async function action(mode: string, label: string) {
    pending = true;
    error = "";
    try {
      if (mode === "watch" || mode === "sync") {
        if (mode === "sync" && label) setExpanded(false);
        await invoke("folder_setting", { kind: mode, remove: label || null });
        await reload();
        message.set("");
        void review();
      } else await invoke("choose_profile", { name: label.trim(), mode });
    } catch (e) {
      error = String(e);
    } finally {
      pending = false;
    }
  }
  watchLoading(() => pending && "Actualizando configuración…");
</script>

{#if profile}<div class="box6 profile">
    <div class="identity">
      <span class="monogram" aria-hidden="true">{initials}</span>
      <div>
        <small>Perfil activo</small>
        <h3>{$config.name}</h3>
        <span class="location">
          {$config.portable ? "Portable" : "En este equipo"} · {$config.sync
            ? "Avance sincronizable"
            : "Solo local"}
        </span>
      </div>
    </div>
    <fieldset disabled={pending || $working}>
      {#if $config.profiles.length > 1}
        <div class="switcher">
          <select aria-label="Cambiar de perfil" bind:value={target}>
            <option value="">Elegir otro perfil</option>
            {#each $config.profiles.filter((p) => p !== $config.name) as profile}<option
                value={profile}
              >
                {profile}
              </option>{/each}
          </select><button
            disabled={!target}
            onclick={() => action("open", target)}
          >
            <UserRound size={15} /> Cambiar
          </button>
        </div>
      {/if}
      <div class="profileModes">
        <button
          aria-pressed={!restoring}
          onclick={() => {
            restoring = false;
            error = "";
          }}
        >
          <UserPlus size={16} />Nuevo perfil
        </button>
        <button
          aria-pressed={restoring}
          onclick={() => {
            restoring = true;
            error = "";
          }}
        >
          <ArchiveRestore size={16} />Restaurar
        </button>
      </div>
      <label>
        Nombre del nuevo perfil<input
          maxlength="40"
          placeholder="Ej. Lecturas de casa"
          aria-label="Nombre del nuevo perfil"
          bind:value={name}
        />
      </label>
      {#if duplicate}<p role="alert">
          Ya existe ese perfil. Elige otro nombre.
        </p>{/if}
      <button
        class="confirmProfile"
        disabled={!name.trim() || duplicate}
        onclick={() => action(restoring ? "restore" : "new", name)}
      >
        {restoring ? "Restaurar copia en perfil nuevo" : "Crear perfil"}
      </button>
      <p>
        {restoring
          ? "Elige una copia SQLite. Tu perfil actual se conserva."
          : "Cada perfil tiene su propia biblioteca y preferencias."} Folio se reinicia
        al cambiar de perfil.
      </p>
    </fieldset>
    {#if error}<p role="alert">{error}</p>{/if}
  </div>
{:else}<div class="box6 storage">
    <h3><FolderOpen />Carpetas supervisadas</h3>
    <p>
      Folio busca libros nuevos en las subcarpetas cada minuto mientras estás en
      la biblioteca. Conserva los libros desconectados.
    </p>
    <fieldset disabled={pending || $working}>
      {#each $config.folders as path}<div>
          {path} <button onclick={() => action("watch", path)}>Quitar</button>
        </div>{/each}
      <button onclick={() => action("watch", "")}>Añadir carpeta</button>
      <h3><RefreshCw />Sincronización multidispositivo</h3>
      <p>
        Usa el mismo perfil y carpeta compartida en ambos equipos. Se comparte
        la página o capítulo más reciente. Los libros se importan en cada
        equipo.
      </p>
      {#if $config.sync}<div>
          {$config.sync}
          <button onclick={() => action("sync", $config.sync)}>
            Desactivar
          </button>
        </div>
        <label class="fullSync">
          <input
            type="checkbox"
            checked={$expanded}
            onchange={(e) => {
              setExpanded(e.currentTarget.checked);
              message.set("");
              if (e.currentTarget.checked) void review();
            }}
          /> Sincronizar también mi perfil
        </label>
        <p>
          Comparte anotaciones y citas, valoraciones, colecciones, preferencias
          de lectura y progreso de audio. Los datos se guardan sin cifrar en la
          carpeta elegida. Usa una carpeta privada y activa esta opción en cada
          equipo.
        </p>
        <p>
          Los archivos originales se quedan en su ubicación. Desactivar la
          opción conserva las copias existentes en el NAS.
        </p>
      {:else}<button onclick={() => action("sync", "")}>
          Elegir carpeta compartida
        </button>{/if}
      {#if $config.sync || $config.folders.length}<button onclick={review}>
          Actualizar ahora
        </button>{/if}
    </fieldset>
    <p role="status">{$working ? "Revisando biblioteca…" : $message}</p>
  </div>
  <div class="box6">
    <h3><SwatchBook />Tema personalizado</h3>
    <div class="swatches">
      <label>Fondo<input type="color" bind:value={$colors.bg} /></label>
      <label>Texto<input type="color" bind:value={$colors.ink} /></label>
      <label>Paneles<input type="color" bind:value={$colors.panel} /></label>
    </div>
    <p
      class="sample"
      style:background={$colors.bg}
      style:color={$colors.ink}
      style:border-color={$colors.panel}
    >
      Capítulo I · El comienzo
    </p>
    <button onclick={apply}>Usar tema personalizado</button>
  </div>{/if}
{#if !profile}<Storage />{/if}

<style>
  fieldset {
    border: 0;
    margin: 0;
    padding: 0;
    min-width: 0;
  }
  fieldset button {
    margin: 4px 3px;
  }
  fieldset input {
    display: block;
    width: 100%;
    margin: 10px 0;
  }
  div {
    overflow-wrap: anywhere;
    min-width: 0;
  }
  .sample {
    padding: 18px;
    border: 8px solid;
    font: 18px Georgia;
  }
  input[type="color"] {
    width: 65px;
    height: 32px;
    padding: 2px;
    cursor: pointer;
  }
  .storage fieldset label.fullSync {
    display:flex;
    align-items:center;
    gap:12px;
    font-weight:600;
    cursor:pointer;
    background:var(--line);
    padding:13px;
    border-radius:12px;
    margin:14px 0;
  }
  .storage fieldset label.fullSync input[type=checkbox] {
    appearance:auto;
    margin:0;
    width:17px;
    height:17px;
    padding:0;
    flex:none;
    accent-color:var(--accent);
  }
</style>
