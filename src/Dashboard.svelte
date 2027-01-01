<script lang="ts">
  import { revealOnChange } from "./sectionMotion.svelte";
  import { rangeFill } from "./slider";
  import { watchLoading } from "./loading.svelte";
  import { invoke } from "@tauri-apps/api/core";
  import { colors } from "./workspace";
  import { release } from "./updates";
  import InterfaceMotion from "./InterfaceMotion.svelte";
  import { groups, type Group } from "./uiMotion";
  import PageMotionCard from "./PageMotionCard.svelte";
  import BookMotionCard from "./BookMotionCard.svelte";
  import ThemePicker from "./ThemePicker.svelte";
  import ModelModules from "./ModelModules.svelte";
  import Diagnostics from "./Diagnostics.svelte";
  import Updates from "./Updates.svelte";
  import Workspace from "./Workspace.svelte";
  import { onMount } from "svelte";
  import { speech } from "./access";
  import {
    Archive,
    ShieldCheck,
    FileMinus,
    Download,
    ChevronRight,
    Volume2,
    Palette,
    SwatchBook,
    BookMarked,
    FolderSync,
    Info,
    Play,
    ScanText,
    Clapperboard,
    Keyboard,
  } from "lucide-svelte";
  let {
    profile,
    openProfile,
    customize,
    theme,
    setTheme,
  }: {
    profile: false | { count: number; time: string; notes: number };
    openProfile: () => void;
    customize: () => void;
    theme: string;
    setTheme: (s: string) => void;
  } = $props();
  let voices = $state<string[]>([]),
    status = $state(""),
    saving = $state(false);
  let voice = $state(Number(localStorage.voiceIndex ?? -1)),
    rate = $state(Number(localStorage.rate || 0)),
    lang = $state(localStorage.ocrLang || "spa");
  const sections = [
    { label: "Lectura", icon: BookMarked },
    { label: "Biblioteca y NAS", icon: FolderSync },
    { label: "Aplicación", icon: Info },
    { label: "Animaciones", icon: Clapperboard },
  ];
  let section = $state(0);
  let group = $state<Group | "books" | "pages">("books");
  const motionGroups = Object.keys(groups) as Group[];
  let fetching = $state(false);
  onMount(() => {
    fetching = !profile;
    if (!profile)
      void speech("list")
        .then((data) => (voices = data))
        .catch((e) => (status = String(e)))
        .finally(() => (fetching = false));
  });
  async function backup() {
    saving = true;
    status = "";
    try {
      const path = await invoke<string>("backup");
      if (path) status = "Copia verificada en " + path;
    } catch (e) {
      status = String(e);
    } finally {
      saving = false;
    }
  }
  watchLoading(() => (saving ? "Verificando copia…" : fetching && "Cargando…"));
</script>

{#if profile}
  <div class="preferences">
    <div class="prefs6 settings account">
      <Workspace {profile} />
      <section class="box6 backupCard">
        <h3><Archive />Copia de seguridad</h3>
        <div class="backupInfo">
          <ShieldCheck size={18} />
          <div>
            <strong>Se guarda en SQLite</strong>
            <p>
              Biblioteca, fichas, progreso, anotaciones e historial de lectura.
            </p>
          </div>
        </div>
        <div class="backupInfo">
          <FileMinus size={18} />
          <div>
            <strong>Queda fuera de la copia</strong>
            <p>Archivos originales y preferencias del dispositivo.</p>
          </div>
        </div>
        <button class="primary" disabled={saving} onclick={backup}>
          <Download size={16} />{saving
            ? "Verificando…"
            : "Crear copia de seguridad"}
        </button>
        {#if status}<p role="status">{status}</p>{/if}
      </section>
    </div>
  </div>
{:else}
  <div class="preferences" {@attach revealOnChange(() => section, ":scope > div:not([hidden], .prefHead)")}>
    <div class="prefHead">
      <h1>Configuración</h1>
      <div class="prefNav" role="group" aria-label="Secciones de configuración">
        {#each sections as item, i}
          <button
            aria-pressed={section === i}
            onclick={(e) => {
              section = i;
              e.currentTarget.closest(".shelf")?.scrollTo(0, 0);
            }}
          >
            <item.icon size={16} />{item.label}
            {#if i === 2 && $release?.available}<i
                title="Actualización disponible"
              ></i>{/if}
          </button>
        {/each}
      </div>
    </div>
    <div hidden={section !== 0}>
      <div class="prefs6 settings readingPrefs">
        <section class="box6 themeCard">
          <h3><Palette />Apariencia</h3>
          <ThemePicker {theme} {setTheme} />
          <button class="sideCustomize" onclick={customize}>Personalizar barra lateral</button>
        </section>
        <section class="box6 customCard">
          <h3><SwatchBook />Tema personalizado</h3>
          <div class="swatches">
            <label>Fondo<input type="color" bind:value={$colors.bg} /></label>
            <label>Texto<input type="color" bind:value={$colors.ink} /></label>
            <label>
              Paneles<input type="color" bind:value={$colors.panel} />
            </label>
          </div>
          <p
            class="sample"
            style:background={$colors.bg}
            style:color={$colors.ink}
            style:border-color={$colors.panel}
          >
            <small>CAPÍTULO I</small>El comienzo
          </p>
          <button onclick={() => setTheme("custom")}>
            Usar tema personalizado
          </button>
        </section>
        <section class="box6 voiceCard">
          <h3><Volume2 /> Lectura en voz alta</h3>
          <label>
            Voz de Windows<select
              bind:value={voice}
              onchange={(e) =>
                (localStorage.voiceIndex = String(
                  e.currentTarget.selectedIndex - 1,
                ))}
            >
              <option value={-1}>
                Predeterminada
              </option>{#each voices as v, i}<option value={i}>
                  {v}
                </option>{/each}
            </select>
          </label>
          <label>
            Velocidad · {rate}<input
              type="range"
              {@attach rangeFill(rate)}
              min="-6"
              max="6"
              bind:value={rate}
              oninput={(e) => (localStorage.rate = e.currentTarget.value)}
            />
          </label>
          <button
            onclick={() =>
              speech(
                "speak",
                "Bienvenido a Yachay. Elige tu próxima lectura.",
              ).catch((e) => (status = String(e)))}
          >
            <Play size={14} />Probar voz
          </button>
        </section>
        <section class="box6 ocrCard">
          <div>
            <h3><ScanText />Reconocimiento de texto</h3>
            <p>Idioma para detectar texto en páginas escaneadas.</p>
          </div>
          <label>
            Idioma del OCR<select
              bind:value={lang}
              onchange={(e) => (localStorage.ocrLang = e.currentTarget.value)}
            >
              <option value="spa">Español</option><option value="eng">
                Inglés
              </option>
            </select>
          </label>
        </section>
      </div>
    </div>
    <div hidden={section !== 1}>
      <div class="prefs6 settings libraryPrefs"><Workspace {profile} /></div>
    </div>
    {#if section === 3}
      <div class="motionPanel">
        <div class="motionGroups" role="group" aria-label="Tipos de animación">
          <button aria-pressed={group === "books"} onclick={() => group = "books"}>Libros</button>
          <button aria-pressed={group === "pages"} onclick={() => group = "pages"}>Paso de página</button>
          {#each motionGroups as id}
            <button aria-pressed={group === id} onclick={() => group = id}>{groups[id].name}</button>
          {/each}
        </div>
        <div {@attach revealOnChange(() => group)}>
          {#if group === "books"}
            <div class="prefs6 settings motionPrefs">
              <BookMotionCard returning={false} />
              <BookMotionCard returning={true} />
            </div>
          {:else if group === "pages"}
            <div class="prefs6 settings">
              <PageMotionCard format="epub" />
              <PageMotionCard format="pdf" />
            </div>
            <p class="pageHint">Se aplica al leer en una o dos páginas. El desplazamiento continuo no utiliza estos efectos.</p>
            <p class="pageHint reducedHint">El movimiento reducido del sistema mantiene pausadas las animaciones.</p>
          {:else}
            {#key group}<InterfaceMotion {group} />{/key}
          {/if}
        </div>
      </div>
    {/if}
    <div hidden={section !== 2}>
      <Updates />
      {#if section === 2}<Diagnostics /><ModelModules />{/if}
      <div class="prefs6 settings">
        <section class="box6">
          <h3><Archive />Perfiles y copias</h3>
          <p>
            Desde Mi perfil puedes cambiar de biblioteca, crear una copia de
            seguridad o restaurarla en un perfil nuevo.
          </p>
          <button onclick={openProfile}>
            Ir a Mi perfil <ChevronRight size={15} />
          </button>
        </section>
        <section class="box6">
          <h3><Keyboard />Atajos de biblioteca</h3>
          <dl class="prefKeys">
            <div>
              <dt>Buscar libros</dt>
              <dd><kbd>Ctrl</kbd> + <kbd>K</kbd></dd>
            </div>
            <div>
              <dt>Alternar entre barra lateral y contenido</dt>
              <dd><kbd>F6</kbd></dd>
            </div>
            <div>
              <dt>Limpiar búsqueda</dt>
              <dd><kbd>Esc</kbd></dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
  </div>
{/if}
{#if !profile && status}<p role="status" style="overflow-wrap:anywhere">
    {status}
  </p>{/if}
