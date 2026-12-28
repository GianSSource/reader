<script lang="ts">
  import { rangeFill } from "./slider";
  import { watchLoading } from "./loading.svelte";
  import { invoke } from "@tauri-apps/api/core";
  import Updates from "./Updates.svelte";
  import Workspace from "./Workspace.svelte";
  import { onMount } from "svelte";
  import { speech } from "./access";
  import {
    Archive,
    ChevronLeft,
    ChevronRight,
    BookOpen,
    Volume2,
    Palette,
  } from "lucide-svelte";
  type Row = [number, string, number];
  let {
    history,
    profile,
    openBook,
    name,
    setTheme,
  }: {
    history: boolean;
    profile: boolean;
    openBook: (id: number) => void;
    name: (id: number) => string;
    setTheme: (s: string) => void;
  } = $props();
  let rows = $state<Row[]>([]),
    voices = $state<string[]>([]),
    status = $state(""),
    saving = $state(false);
  let voice = $state(Number(localStorage.voiceIndex ?? -1)),
    rate = $state(Number(localStorage.rate || 0)),
    lang = $state(localStorage.ocrLang || "spa"),
    theme = $state(localStorage.theme || "light");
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
{:else}
  <h1>{profile ? "Mi perfil" : "Configuración"}</h1>
  {#if !profile}<Updates/>{/if}
  <div class={{ prefs6: true, account: profile, settings: !profile }}>
    <Workspace
      {profile}
      apply={() => {
        theme = "custom";
        setTheme(theme);
      }}
    />
    {#if !profile}<div class="box6">
        <h3><Palette /> Apariencia y texto</h3>
        <label>
          Tema<select
            bind:value={theme}
            onchange={(e) => setTheme(e.currentTarget.value)}
          >
            <option value="light">Claro</option><option value="paper">
              Papel
            </option><option value="sepia">Sepia</option><option value="dark">
              Oscuro
            </option><option value="amoled">AMOLED</option><option
              value="custom"
            >
              Personalizado
            </option>
          </select>
        </label>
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
      </div>
      <div class="box6">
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
            </option>{#each voices as v, i}<option value={i}>{v}</option>{/each}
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
          Probar voz
        </button>
      </div>
    {:else}<div class="box6">
        <h3><Archive /> Copia de seguridad</h3>
        <p>
          Guarda la biblioteca, las fichas, el progreso, las anotaciones y el
          historial en una base SQLite. Los archivos originales y las
          preferencias del dispositivo quedan fuera de la copia.
        </p>
        <button class="primary" disabled={saving} onclick={backup}>
          {saving ? "Verificando…" : "Crear copia de seguridad"}
        </button>
      </div>{/if}
  </div>
{/if}
{#if status}<p role="status" style="overflow-wrap:anywhere">{status}</p>{/if}
