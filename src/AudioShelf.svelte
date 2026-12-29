<script lang="ts">
  import { rangeFill } from "./slider";
  import { invoke, convertFileSrc } from "@tauri-apps/api/core";
  import { onMount, onDestroy } from "svelte";
  import {
    Headphones,
    Search,
    ListMusic,
    Plus,
    Play,
    Pause,
    Trash2,
    RotateCcw,
    RotateCw,
    Timer,
  } from "lucide-svelte";
  import { watchLoading } from "./loading.svelte";
  type Track = {
    id: number;
    title: string;
    position: number;
    duration: number;
  };
  let tracks = $state<Track[]>([]),
    chosen = $state<number>(),
    playing = $state(false),
    loading = $state(false),
    waiting = $state(false),
    status = $state(""),
    query = $state("");
  let player: HTMLAudioElement | undefined,
    confirm: HTMLDialogElement,
    removing = $state<Track>();
  let speed = $state(Number(localStorage.listenSpeed) || 1),
    minutes = $state(0),
    timer: number | undefined,
    last = 0;
  const active = $derived(tracks.find((t) => t.id === chosen));
  const results = $derived(
    tracks.filter((t) =>
      t.title.toLowerCase().includes(query.trim().toLowerCase()),
    ),
  );
  const clock = (v: number) =>
    [Math.floor(v / 3600), Math.floor(v / 60) % 60, Math.floor(v) % 60]
      .map((n) => String(n).padStart(2, "0"))
      .join(":");
  function flush() {
    if (!active || !active.duration) return;
    last = Date.now();
    const { id, position, duration } = active;
    void invoke("audio_save", { id, position, duration }).catch(
      (e) => (status = String(e)),
    );
  }
  function release() {
    flush();
    if (player) {
      player.pause();
      player.removeAttribute("src");
      player.load();
      player = undefined;
    }
    playing = waiting = false;
  }
  function sleep(n: number) {
    clearTimeout(timer);
    minutes = n;
    if (n)
      timer = window.setTimeout(() => {
        player?.pause();
        minutes = 0;
        status = "Temporizador finalizado.";
      }, 60000 * n);
  }
  onDestroy(() => {
    clearTimeout(timer);
    release();
  });
  async function load(add = false) {
    loading = true;
    status = "";
    try {
      if (add) {
        const n = await invoke<number>("add_audio");
        status = n ? "Añadidos · " + n : "Sin archivos nuevos.";
        flush();
      }
      const list = await invoke<Track[]>("audio_list");
      tracks = list || [];
      if (chosen === undefined) chosen = tracks[0]?.id;
    } catch (e) {
      status = String(e);
    } finally {
      loading = false;
    }
  }
  onMount(() => {
    void load();
  });
  watchLoading(() => loading && "Abriendo audiolibros…");
  function toggle(t: Track) {
    if (t.id === chosen && player && !player.paused) {
      player.pause();
      return;
    }
    status = "";
    if (t.id !== chosen || !player || player.error) {
      release();
      chosen = t.id;
      const a = new Audio();
      player = a;
      waiting = true;
      a.onloadedmetadata = () => {
        if (a !== player || !active) return;
        if (!Number.isFinite(a.duration) || a.duration <= 0) {
          release();
          status = "Duración no disponible.";
          return;
        }
        active.duration = a.duration;
        a.currentTime = active.position < a.duration ? active.position : 0;
        a.playbackRate = speed;
      };
      a.ontimeupdate = () => {
        if (player !== a || !active || !a.readyState) return;
        active.position = a.currentTime;
        if (Date.now() - last > 4000) flush();
      };
      a.onpause = () => {
        if (a === player) {
          playing = false;
          waiting = false;
          flush();
        }
      };
      a.onplaying = () => {
        if (a === player) {
          playing = true;
          waiting = false;
        }
      };
      a.onwaiting = () => {
        if (a === player) waiting = true;
      };
      a.onended = () => {
        if (player === a && active) {
          active.position = active.duration;
          flush();
          sleep(0);
        }
      };
      a.onerror = () => {
        if (a === player) {
          playing = waiting = false;
          status =
            "No se pudo reproducir. Revisa la conexión al archivo y el formato.";
        }
      };
      a.src = convertFileSrc(String(t.id), "folioaudio");
    }
    const a = player;
    void a.play().catch((e) => {
      if (player === a && e.name !== "AbortError") {
        waiting = playing = false;
        status = "Audio no disponible. Comprueba el archivo y su formato.";
      }
    });
  }
  function seek(t: Track, value: number) {
    t.position = Math.max(0, Math.min(t.duration, value));
    if (player?.readyState) player.currentTime = t.position;
    flush();
  }
  async function forget() {
    if (!removing) return;
    const id = removing.id;
    if (id === chosen) {
      release();
      sleep(0);
      chosen = undefined;
    }
    try {
      await invoke("audio_remove", { id });
      await load();
    } catch (e) {
      status = String(e);
    }
    confirm.close();
  }
</script>

<svelte:window onpagehide={flush} />
<div class="audio97 preferences">
  <div class="prefHead">
    <h1>Audiolibros</h1>
    <button class="primary" disabled={loading} onclick={() => load(true)}>
      <Plus size={17} /> Añadir audio
    </button>
  </div>
  {#if active}
    <div class="deck">
      <div class="vinyl" aria-hidden="true"><Headphones /></div>
      <div class="panel">
        <small class="now">
          {waiting
            ? "Cargando audio…"
            : playing
              ? "Reproduciendo"
              : "Reproductor local"}
        </small>
        <h2 title={active.title}>{active.title}</h2>
        <input
          type="range"
          aria-label="Posición de audio"
          min="0"
          max={active.duration || 1}
          disabled={!active.duration}
          value={active.position}
          {@attach rangeFill(active.position)}
          oninput={(e) => seek(active!, +e.currentTarget.value)}
        />
        <div class="time">
          {clock(active.position)}{#if active.duration}<span>
              {clock(Math.ceil(Math.max(0, active.duration - active.position) / speed))} restantes
            </span>{/if}<span>{clock(active.duration)}</span>
        </div>
        <div class="transport">
          <button
            aria-label="Retroceder 15 segundos"
            onclick={() => seek(active!, active!.position - 15)}
          >
            <RotateCcw />15
          </button>
          <button
            class="play"
            aria-label={playing ? "Pausar audio" : "Reproducir audio"}
            onclick={() => toggle(active!)}
          >
            {#if playing}<Pause />{:else}<Play />{/if}
          </button>
          <button
            aria-label="Avanzar 15 segundos"
            onclick={() => seek(active!, active!.position + 15)}
          >
            15<RotateCw />
          </button>
          <div class="options">
            <select
              aria-label="Velocidad de audio"
              bind:value={speed}
              onchange={(e) => {
                localStorage.listenSpeed = e.currentTarget.value;
                if (player) player.playbackRate = +e.currentTarget.value;
              }}
            >
              {#each [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as n}<option value={n}>
                  {n}×
                </option>{/each}
            </select>
            <Timer size={16} /><select
              aria-label="Temporizador"
              bind:value={minutes}
              onchange={(e) => sleep(+e.currentTarget.value)}
            >
              <option value={0}>
                Sin límite
              </option>{#each [5, 15, 30, 45, 60] as n}<option value={n}>
                  {n} min
                </option>{/each}
            </select>
          </div>
        </div>
      </div>
    </div>
    <div class="queueHead">
      <h2><ListMusic size={18} />Tu colección</h2>
      <label>
        <Search size={16} /><input
          type="search"
          placeholder="Buscar audiolibros…"
          aria-label="Buscar audiolibros"
          bind:value={query}
        />
      </label>
    </div>
  {:else if !loading}
    <div class="deck emptyAudio">
      <div class="vinyl" aria-hidden="true"><Headphones /></div>
      <div class="panel">
        <h2>Tu primera escucha</h2>
        <p>
          Añade archivos MP3, M4A, M4B, WAV, FLAC u OGG desde tu equipo o el
          NAS.
        </p>
      </div>
    </div>
  {/if}
  {#if status}<p role="status">{status}</p>{/if}
  {#if active && !results.length}
    <p class="noResults" role="status">
      Sin coincidencias. <button onclick={() => (query = "")}>
        Limpiar búsqueda
      </button>
    </p>
  {/if}
  {#each results as t (t.id)}
    <div class="track">
      <button aria-pressed={chosen === t.id} onclick={() => toggle(t)}>
        <span class="trackIcon">
          {#if chosen === t.id && playing}<Pause size={17} />{:else}<Play
              size={17}
            />{/if}
        </span>
        <span class="trackInfo">
          {t.title}
          {#if t.duration}<progress
              aria-label="Avance de escucha"
              max={t.duration}
              value={t.position}
            ></progress>{/if}
        </span><small>
          {t.duration
            ? clock(t.position) + " / " + clock(t.duration)
            : "Sin empezar"}
        </small>
      </button>
      <button
        aria-label={"Retirar " + t.title}
        onclick={() => {
          removing = t;
          confirm.showModal();
        }}
      >
        <Trash2 size={17} />
      </button>
    </div>
  {/each}
</div>
<dialog class="confirmRemoval" bind:this={confirm} aria-labelledby="remove-audio">
  <h2 id="remove-audio">¿Retirar {removing?.title}?</h2>
  <p>Se quitará el progreso de escucha. El archivo original se conserva.</p>
  <div class="tools">
    <button onclick={() => confirm.close()}>Cancelar</button>
    <button class="primary" onclick={forget}>Retirar</button>
  </div>
</dialog>

<style>
  .audio97 {
    container-type: inline-size;
  }
  .audio97 .prefHead {
    flex-direction: row;
    align-items: center;
  }
  .prefHead button {
    border-radius: 13px;
    font-size: 13px;
    padding: 12px 16px;
  }
  .deck,
  .transport,
  .options,
  .time,
  .track,
  .queueHead,
  .queueHead h2,
  .track button {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .deck {
    border-radius: 20px;
    padding: clamp(22px, 3.4cqi, 40px);
    gap: 6%;
    background:
      linear-gradient(90deg, var(--brand-fade, #321f1840), var(--brand, #492d22) 35%, var(--brand-base, #321f18)),
      url("/horizonte.svg") left center/36% auto no-repeat,
      var(--brand-base, #321f18);
    color: var(--on-brand, #fff7e5);
  }
  .vinyl {
    flex: none;
    width: 23%;
    max-width: 210px;
    aspect-ratio: 1;
    display: grid;
    place-items: center;
    border-radius: 50%;
    color: var(--brand-base, #38271e);
    background:
      radial-gradient(circle, var(--brand-highlight, #f6cd93) 0 23%, var(--brand-base, #392d28) 24% 25%, transparent 26%),
      conic-gradient(
        from 28deg,
        transparent,
        #ffffff23,
        transparent 30% 48%,
        #ffffff24,
        transparent 80%
      ),
      repeating-radial-gradient(circle, var(--brand-base, #241915) 0 2px, var(--brand-base, #38271e) 3px 4px);
    box-shadow:
      0 14px 24px #24191575,
      inset 0 0 0 3px #241915;
  }
  .panel {
    flex: 1;
    min-width: 0;
  }
  .now {
    font: 600 11px "Segoe UI";
    letter-spacing: 0.13em;
    text-transform: uppercase;
    color: var(--brand-highlight, #ffd499);
  }
  .panel h2 {
    font:
      400 clamp(26px, 3.6cqi, 43px)/1.12 Georgia,
      serif;
    letter-spacing: -0.035em;
    overflow-wrap: anywhere;
    margin: 10px 0 20px;
    display: -webkit-box;
    line-clamp: 2;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .panel p {
    line-height: 1.6;
    max-width: 48ch;
  }
  .panel input[type="range"] {
    --thumb: var(--brand-highlight, #f2c38c);
    --end: var(--on-brand, #fff0be);
    width: 100%;
    margin-inline: 0;
  }
  .time,
  .queueHead {
    justify-content: space-between;
  }
  .time,
  .track small {
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    opacity: 0.82;
  }
  .transport {
    margin-top: 16px;
    flex-wrap: wrap;
    gap: 8px;
  }
  .transport button {
    gap: 4px;
    padding: 10px;
    color: inherit;
    font-size: 13px;
    border-radius: 30px;
  }
  .transport button:hover {
    background: #ffffff1a;
  }
  .transport .play {
    border-radius: 50%;
    padding: 14px;
    background: var(--on-brand, #ffedce);
    color: var(--brand-base, #38271e);
  }
  .transport .play:hover {
    background: #fff;
  }
  .options {
    margin-left: auto;
  }
  .transport select {
    width: auto;
    border: 1px solid #fff4;
    padding: 9px 11px;
    color: var(--on-brand, #fffbef);
    background: var(--brand-base, #38271e);
    border-radius: 11px;
    font-size: 13px;
  }
  .queueHead {
    margin: 24px 0 14px;
    flex-wrap: wrap;
  }
  .queueHead h2 {
    font: 600 17px "Segoe UI";
    letter-spacing: -0.025em;
    margin: 0;
  }
  .queueHead h2 :global(svg) {
    color: var(--accent);
  }
  .queueHead label {
    width: min(48%, 310px);
  }
  .track,
  .noResults {
    background: var(--surface);
    border: 1px solid var(--hair);
    box-shadow: 0 5px 18px #140f0910;
    border-radius: 18px;
    margin: 10px 0;
    padding: 10px 15px;
  }
  .track:has([aria-pressed="true"]) {
    border-color: color-mix(in srgb, var(--accent) 45%, transparent);
  }
  .track button:first-child {
    flex: 1;
    min-width: 0;
    text-align: left;
    gap: 14px;
    padding: 6px;
  }
  .trackIcon {
    display: grid;
    place-items: center;
    flex: none;
    width: 40px;
    height: 40px;
    border-radius: 13px;
    background: var(--tint);
    color: var(--accent);
  }
  .track [aria-pressed="true"] .trackIcon {
    background: var(--ink);
    color: var(--bg);
  }
  .trackInfo {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
    font-weight: 500;
  }
  .trackInfo progress {
    display: block;
    width: min(100%, 360px);
    height: 4px;
    margin: 9px 0 0;
  }
  .noResults {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  @container (max-width:720px) {
    .deck:not(.emptyAudio) .vinyl {
      display: none;
    }
    .deck:not(.emptyAudio) {
      background: linear-gradient(120deg, var(--brand, #492d22), var(--brand-base, #321f18));
    }
    .transport button {
      padding: 8px;
    }
    .options {
      gap: 6px;
    }
    .track {
      padding: 7px;
    }
    .track button:first-child {
      gap: 9px;
    }
  }
  @container (max-width:510px) {
    .options {
      margin: 0;
    }
    .transport {
      justify-content: center;
    }
    .track button:first-child {
      flex-wrap: wrap;
    }
    .track small {
      width: 100%;
      padding-left: 48px;
    }
  }
</style>
