<script lang="ts">
  import { rangeFill } from "./slider";
  import { invoke, convertFileSrc } from "@tauri-apps/api/core";
  import { onMount, onDestroy } from "svelte";
  import {
    Headphones,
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
<div class="audio97">
  <div class="top">
    <h1>Audiolibros</h1>
    <button class="primary" disabled={loading} onclick={() => load(true)}>
      <Plus /> Añadir audio
    </button>
  </div>
  {#if active}
    <div class="deck">
      <div class="record"><Headphones size={45} /></div>
      <div class="panel">
        <small>
          {waiting
            ? "Cargando audio…"
            : playing
              ? "Reproduciendo"
              : "Reproductor local"}
        </small>
        <h2>{active.title}</h2>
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
          {clock(active.position)}<span>{clock(active.duration)}</span>
        </div>
        <div class="tools">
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
    <input
      type="search"
      placeholder="Buscar audiolibros…"
      aria-label="Buscar audiolibros"
      bind:value={query}
    />
  {:else if !loading}<p>
      Añade archivos MP3, M4A, M4B, WAV, FLAC u OGG desde tu equipo o el NAS.
    </p>{/if}
  {#if status}<p role="status">{status}</p>{/if}
  {#each tracks.filter((t) => t.title
      .toLowerCase()
      .includes(query.trim().toLowerCase())) as t (t.id)}
    <div class="track">
      <button aria-pressed={chosen === t.id} onclick={() => toggle(t)}>
        <Headphones /><span>{t.title}</span><small>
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
        <Trash2 />
      </button>
    </div>
  {/each}
</div>
<dialog bind:this={confirm}>
  <h2>¿Retirar {removing?.title}?</h2>
  <p>Se quitará el progreso de escucha. El archivo original se conserva.</p>
  <button onclick={() => confirm.close()}>Cancelar</button><button
    class="primary"
    onclick={forget}
  >
    Retirar
  </button>
</dialog>

<style>
  .audio97 {
    max-width: 1150px;
    margin: auto;
  }
  .top,
  .tools,
  .time,
  .track,
  .deck {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .top,
  .time,
  .track {
    justify-content: space-between;
  }
  .top h1 {
    font: 34px Georgia;
    letter-spacing: -0.04em;
  }
  .deck {
    border-radius: 22px;
    padding: clamp(20px, 4vw, 60px);
    background:
      radial-gradient(ellipse at 0% 100%, #956e4c, transparent 58%),
      linear-gradient(130deg, #355158, #122726);
    color: #fff9ee;
    gap: 6%;
    margin-bottom: 20px;
  }
  .record {
    width: 25%;
    aspect-ratio: 1;
    display: grid;
    place-items: center;
    border-radius: 50%;
    background:
      radial-gradient(circle, #b5744d 31%, transparent 32%),
      repeating-radial-gradient(circle, #202326 0 2px, #353539 3px 4px);
    box-shadow: 6px 20px 30px #0005;
  }
  .panel {
    flex: 1;
    min-width: 0;
  }
  .panel h2 {
    font: clamp(24px, 3vw, 44px)/1.12 Georgia;
    overflow-wrap: anywhere;
    margin: 10px 0 24px;
  }
  .panel input {
    width: 100%;
  }
  .time {
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    opacity: 0.85;
  }
  .tools {
    flex-wrap: wrap;
    margin-top: 14px;
    gap: 7px;
  }
  .tools button {
    padding: 8px;
    gap: 4px;
    font-size: 13px;
  }
  .tools .play {
    border-radius: 50%;
    background: #ffedce;
    color: #213831;
    padding: 13px;
  }
  .tools select {
    width: auto;
    border: 1px solid #fff4;
    padding: 8px;
    color: #fffbef;
    background: #263b3b;
    border-radius: 10px;
  }
  .track {
    border-bottom: 1px solid var(--line);
    padding: 6px 0;
  }
  .track button:first-child {
    flex: 1;
    min-width: 0;
    text-align: left;
  }
  .track span {
    flex: 1;
    overflow-wrap: anywhere;
  }
  .track button[aria-pressed="true"],
  .audio97 input[type="search"] {
    background: var(--panel);
  }
  .audio97 input[type="search"] {
    border-radius: 12px;
    padding: 12px 16px;
    margin-bottom: 12px;
    width: 100%;
  }
  @media (max-width: 940px) {
    .record {
      display: none;
    }
    .tools {
      justify-content: center;
    }
  }
</style>
