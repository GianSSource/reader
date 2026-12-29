<script lang="ts">
  import { rangeFill } from "./slider";
  import { watchLoading } from "./loading.svelte";
  import { invoke } from "@tauri-apps/api/core";
  import { colors } from "./workspace";
  import { release } from "./updates";
  import Updates from "./Updates.svelte";
  import Workspace from "./Workspace.svelte";
  import { onMount } from "svelte";
  import { speech } from "./access";
  import {
    Archive,
    ShieldCheck,
    FileMinus,
    Download,
    ChevronLeft,
    ChevronRight,
    BookOpen,
    Volume2,
    Palette,
    SwatchBook,
    BookMarked,
    FolderSync,
    Info,
    Play,
    ScanText,
    Keyboard,
  } from "lucide-svelte";
  type Row = [number, string, number];
  let {
    history,
    profile,
    openBook,
    openProfile,
    name,
    theme,
    setTheme,
  }: {
    history: boolean;
    profile: false | { count: number; time: string; notes: number };
    openProfile: () => void;
    openBook: (id: number) => void;
    name: (id: number) => string;
    theme: string;
    setTheme: (s: string) => void;
  } = $props();
  let rows = $state<Row[]>([]),
    voices = $state<string[]>([]),
    status = $state(""),
    saving = $state(false);
  let voice = $state(Number(localStorage.voiceIndex ?? -1)),
    rate = $state(Number(localStorage.rate || 0)),
    lang = $state(localStorage.ocrLang || "spa");
  const sections = [
    { label: "Lectura", icon: BookMarked },
    { label: "Biblioteca y NAS", icon: FolderSync },
    { label: "Aplicación", icon: Info },
  ];
  let section = $state(0);
  const themes = $derived([
    ["light", "Claro", "#faf8f2", "#153b38"],
    ["paper", "Papel", "#f6f2e6", "#35332b"],
    ["sepia", "Sepia", "#f4e5c9", "#523c29"],
    ["dark", "Oscuro", "#101e20", "#f3f1e6"],
    ["amoled", "AMOLED", "#000", "#dedede"],
    ["custom", "Personalizado", $colors.bg, $colors.ink],
  ]);
  const now = new Date();
  let month = $state(new Date(now.getFullYear(), now.getMonth(), 1)),
    day = $state("");
  const label = (d: Date) =>
    [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, "0"),
      String(d.getDate()).padStart(2, "0"),
    ].join("-");
  let dates = $derived(
    Array.from(
      {
        length: new Date(
          month.getFullYear(),
          month.getMonth() + 1,
          0,
        ).getDate(),
      },
      (_, i) => label(new Date(month.getFullYear(), month.getMonth(), i + 1)),
    ),
  );
  let totals = $derived.by(() => {
    const map = new Map<string, number>();
    for (const [, d, t] of rows) map.set(d, (map.get(d) || 0) + t);
    return map;
  });
  let filtered = $derived(
    rows.filter(([, d]) => (day ? day === d : dates.includes(d))),
  );
  function move(n: number) {
    day = "";
    month = new Date(month.getFullYear(), month.getMonth() + n, 1);
  }
  function duration(s: number) {
    return s < 60 ? s + " s" : Math.floor(s / 60) + " min " + (s % 60) + " s";
  }
  let fetching = $state(false);
  onMount(() => {
    fetching = history || !profile;
    if (history)
      void invoke<Row[]>("activity")
        .then((data) => (rows = data))
        .catch((e) => (status = String(e)))
        .finally(() => (fetching = false));
    else if (!profile)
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

{#if history}
  <h1>Historial de lectura</h1>
  <div class="timeline6">
    <div class="box6">
      <div class="head6">
        <button aria-label="Mes anterior" onclick={() => move(-1)}>
          <ChevronLeft />
        </button>
        <b>
          {month.toLocaleDateString("es", { month: "long", year: "numeric" })}
        </b>
        <button aria-label="Mes siguiente" onclick={() => move(1)}>
          <ChevronRight />
        </button>
      </div>
      <div class="calendar6">
        {#each ["L", "M", "X", "J", "V", "S", "D"] as l}<small>
            {l}
          </small>{/each}
        {#each dates as d, i}
          <button
            style:grid-column={i === 0
              ? String(((month.getDay() + 6) % 7) + 1)
              : "auto"}
            class={{
              read6: totals.has(d),
              today6: d === label(now),
              chosen6: day === d,
            }}
            title={duration(totals.get(d) || 0)}
            onclick={() => (day = day === d ? "" : d)}
          >
            {i + 1}
          </button>
        {/each}
      </div>
      <p>
        {dates.filter((d) => totals.has(d)).length} días de lectura este mes
      </p>
    </div>
    <div class="box6">
      <h3>{day ? day.split("-").reverse().join("/") : "Lecturas del mes"}</h3>
      {#each filtered as [id, d, t]}<button
          class="entry6"
          onclick={() => openBook(id)}
        >
          <BookOpen /><span>
            {name(id)}<small>
              {d.split("-").reverse().join("/")} · {duration(t)}
            </small>
          </span>
        </button>
      {:else}<p>Aún no hay actividad en este período.</p>{/each}
    </div>
  </div>
{:else if profile}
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
  <div class="preferences">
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
          <div class="themeStrip" role="group" aria-label="Tema">
            {#each themes as [id, label, bg, ink]}
              <button aria-pressed={theme === id} onclick={() => setTheme(id)}>
                <span
                  class="pageSample"
                  aria-hidden="true"
                  style:background={bg}
                  style:color={ink}
                >
                  Aa<i></i>
                </span>
                {label}
              </button>
            {/each}
          </div>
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
                "Bienvenido a Folio. Elige tu próxima lectura.",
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
    <div hidden={section !== 2}>
      <Updates />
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
