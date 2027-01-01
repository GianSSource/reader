<script module lang="ts">
  import { invoke } from "@tauri-apps/api/core";
  import { writable, get } from "svelte/store";
  const installed = writable<string[] | null>(null);
  const pending = writable("");
  const notice = writable("");
  async function update(group: string | null) {
    if (get(pending)) return;
    pending.set(group ?? "status");
    notice.set("");
    try {
      const list = await invoke<string[]>("ai_modules", {installGroup:group});
      installed.set(list);
      if (group) notice.set("Instalación verificada. Ya puedes usar el módulo.");
    } catch (error) {
      notice.set(String(error));
    } finally {
      pending.set("");
    }
  }
</script>
<script lang="ts">
  import { onMount } from "svelte";
  import { Download, Boxes, CircleCheck, RefreshCw } from "lucide-svelte";
  const items = [
    { id:"translation", title:"Traducción", detail:"Inglés a español · Opus MT", size:"119 MB" },
    { id:"semantic", title:"Búsqueda semántica", detail:"Índice y sugerencias · MiniLM", size:"135 MB" },
    { id:"chat", title:"Conversación y resúmenes", detail:"Qwen 2.5 · llama.cpp para CPU", size:"1,13 GB" },
  ];
  onMount(()=>{ void update(null) });
</script>
<section class="box6 optionalModels" aria-label="Modelos locales">
  <header>
    <h3><Boxes size={18}/> Modelos locales</h3>
    <button disabled={!!$pending} aria-label="Comprobar módulos" title="Comprobar módulos" onclick={()=>update(null)}><RefreshCw size={15}/></button>
  </header>
  <p>Descarga solo lo que uses. Traducción y búsqueda comparten un motor de 21,6 MB que se descarga una sola vez.</p>
  {#each items as item}
    <div class="modelRow">
      <div><strong>{item.title}</strong><small>{item.detail} · {item.size}</small></div>
      {#if $installed?.includes(item.id)}
        <span><CircleCheck size={15}/> Instalado</span>
      {:else}
        <button disabled={!$installed || !!$pending} aria-label={"Descargar "+item.title} onclick={()=>update(item.id)}>
          <Download size={15}/> {$pending===item.id?"Instalando…":"Descargar"}
        </button>
      {/if}
    </div>
  {/each}
  <small role="status">{$pending==="status"?"Comprobando archivos…":$pending?"Puedes seguir leyendo mientras se instala. Mantén Yachay abierto.":$notice || "Los módulos se guardan junto a Yachay y se comparten entre perfiles."}</small>
</section>
<style>
  .optionalModels {margin:14px 0;display:grid;gap:10px}
  header,.modelRow {display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
  .modelRow {border-top:1px solid var(--hair);padding-top:12px}
  h3,span,button {display:flex;align-items:center;gap:7px}
  small {display:block;opacity:.8;font-size:12px;line-height:1.6}
  p,h3 {margin:0}
  p,span,button {font-size:13px}
  button {background:var(--surface);border:1px solid var(--hair);border-radius:11px;padding:8px 12px}
  button:hover:enabled {background:var(--tint)}
</style>
