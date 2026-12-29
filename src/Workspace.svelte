<script lang="ts">
  import { watchLoading } from "./loading.svelte";
  import Storage from "./Storage.svelte";
  import {
    UserRound,
    Users,
    Clock3,
    BookOpen,
    NotebookPen,
    HardDrive,
    UserPlus,
    ArchiveRestore,
    FolderOpen,
    RefreshCw,
    Plus,
  } from "lucide-svelte";
  import {
    config,
    expanded,
    setExpanded,
    working,
    message,
    review,
    reload,
  } from "./workspace";
  import { invoke } from "@tauri-apps/api/core";
  let {
    profile,
  }: { profile: false | { count: number; time: string; notes: number } } =
    $props();
  let restoring = $state(false),
    target = $state("");
  let initials = $derived(
    $config.name
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => Array.from(s)[0])
      .join("")
      .toUpperCase(),
  );
  let duplicate = $derived(
    $config.profiles.some((p) => p.toLowerCase() === name.trim().toLowerCase()),
  );
  let name = $state(""),
    pending = $state(false),
    error = $state(""),
    failedAction = $state("");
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
      failedAction = mode;
      error = String(e);
    } finally {
      pending = false;
    }
  }
  watchLoading(() => pending && "Actualizando configuración…");
</script>

{#if profile}
  <div class="prefHead">
    <h1>Mi perfil</h1>
    {#if $config.profiles.length > 1}
      <fieldset class="switcher" disabled={pending || $working}>
        <select aria-label="Cambiar de perfil" bind:value={target}>
          <option value="">Elegir otro perfil</option>
          {#each $config.profiles.filter((p) => p !== $config.name) as other}
            <option value={other}>{other}</option>
          {/each}
        </select>
        <button disabled={!target} onclick={() => action("open", target)}>
          <UserRound size={15} /> Cambiar
        </button>
      </fieldset>
    {/if}
    {#if error && failedAction === "open"}<span
        class="switchError"
        role="alert"
      >
        {error}
      </span>{/if}
  </div>
  <section class="profileBanner" aria-label="Perfil activo">
    <div class="profileIdentity">
      <span class="profileAvatar" aria-hidden="true">{initials}</span>
      <div>
        <small>Perfil activo</small>
        <h2>{$config.name}</h2>
        <span class="profileLocation">
          <span>
            <HardDrive size={14} />{$config.portable
              ? "Portable"
              : "En este equipo"}
          </span>
          <span>
            <RefreshCw size={14} />{$config.sync
              ? $expanded
                ? "Progreso y perfil en NAS"
                : "Progreso en NAS"
              : "Solo local"}
          </span>
        </span>
      </div>
    </div>
    <dl class="readingSummary">
      <div>
        <dt><BookOpen size={17} />Libros</dt>
        <dd>{profile.count}</dd>
      </div>
      <div>
        <dt><Clock3 size={17} />Tiempo de lectura</dt>
        <dd>{profile.time}</dd>
      </div>
      <div>
        <dt><NotebookPen size={17} />Anotaciones</dt>
        <dd>{profile.notes}</dd>
      </div>
    </dl>
  </section>
  <section class="box6 profile">
    <h3><Users />Gestionar perfiles</h3>
    <fieldset disabled={pending || $working}>
      <div
        class="prefNav profileModes"
        role="group"
        aria-label="Acciones de perfil"
      >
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
        Nombre del nuevo perfil
        <input
          maxlength="40"
          placeholder="Ej. Lecturas de casa"
          aria-label="Nombre del nuevo perfil"
          aria-invalid={duplicate}
          bind:value={name}
        />
      </label>
      {#if duplicate}<p role="alert">
          Ya existe ese perfil. Elige otro nombre.
        </p>{/if}
      <p>
        {restoring
          ? "Elige una copia SQLite para restaurarla en otro perfil. El actual se conserva."
          : "Cada perfil tiene su propia biblioteca y preferencias."} Yachay se reinicia
        al cambiar de perfil.
      </p>
      <button
        class="primary"
        disabled={!name.trim() || duplicate}
        onclick={() => action(restoring ? "restore" : "new", name)}
      >
        {#if restoring}<ArchiveRestore size={16} />Restaurar copia en perfil
          nuevo{:else}<Plus size={16} />Crear perfil{/if}
      </button>
      {#if error && failedAction !== "open"}<p role="alert">{error}</p>{/if}
    </fieldset>
  </section>
{:else}
  <div class="libraryStack">
    <div class="box6 folders">
      <h3><FolderOpen />Carpetas supervisadas</h3>
      <p>
        Mientras estás en la biblioteca, Yachay busca libros nuevos cada minuto,
        incluidas las subcarpetas. Los libros sin conexión se conservan.
      </p>
      <fieldset disabled={pending || $working}>
        {#each $config.folders as path}<div>
            {path} <button onclick={() => action("watch", path)}>Quitar</button>
          </div>{/each}
        <button onclick={() => action("watch", "")}>
          <Plus size={15} />Añadir carpeta
        </button>
      </fieldset>
      {#if error && failedAction === "watch"}<p role="alert">{error}</p>{/if}
    </div>
    <Storage />
  </div>
  <div class="box6 storage">
    <fieldset disabled={pending || $working}>
      <h3><RefreshCw />Sincronización</h3>
      <span class="syncBadge">
        {$config.sync
          ? $expanded
            ? "Progreso y perfil"
            : "Solo progreso"
          : "Sin configurar"}
      </span>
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
    {#if error && failedAction === "sync"}<p role="alert">{error}</p>{/if}
    <p role="status">{$working ? "Revisando biblioteca…" : $message}</p>
  </div>
{/if}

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
  .storage fieldset label.fullSync {
    display: flex;
    align-items: center;
    gap: 12px;
    font-weight: 600;
    cursor: pointer;
    background: var(--line);
    padding: 13px;
    border-radius: 12px;
    margin: 14px 0;
  }
  .storage fieldset label.fullSync input[type="checkbox"] {
    appearance: auto;
    margin: 0;
    width: 17px;
    height: 17px;
    padding: 0;
    flex: none;
    accent-color: var(--accent);
  }
</style>
