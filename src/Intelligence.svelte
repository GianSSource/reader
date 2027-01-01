<script lang="ts">
  import {onMount,onDestroy} from "svelte";
  import {config} from "./workspace";
  import {chapter,concepts,cards,engine,prompt,retrieve,type Mode,type Source,type Card,type Turn} from "./intelligence";
  import type {Hit,Mark} from "./reading";
  import type {Entry} from "./catalog";
  import {ArrowUpRight, BookOpen, SendHorizontal} from "lucide-svelte";
  let {book,pdf,source,entries,jump,explain,conversation=$bindable()}:{
    book:{id:number;pos:number;total:number};
    pdf:import("pdfjs-dist").PDFDocumentProxy|undefined;
    source:Awaited<ReturnType<typeof import("./epub").epub>>|undefined;
    entries:Entry[];jump:(hit:Hit)=>void; explain:Mark|null; conversation:Turn[]
  }=$props();
  const modes:Mode[]=["Conversar","Resumen","Tarjetas","Mapa"];
  let mode=$state<Mode>("Conversar"), input=$state(""), busy=$state(""), error=$state("");
  let ready=$state(false), first=$state(1), last=$state(1), whole=$state(true);
  let sources=$state.raw<Source[]>([]), saved=$state<Card[]>([]), center=$state(0);
  const nodes=$derived(concepts(sources)), node=$derived(nodes[center]);
  const deck=$derived([...saved,...cards(sources).filter(c=>!has(c))]);
  function answerParts(turn:Turn){
    return turn.answer.split(/(\[\d+\])/g).map(part=>({
      part, ref:part.startsWith("[")?turn.sources[Number(part.slice(1,-1))-1]:undefined
    }));
  }
  function go(s:Source){ jump({...s,context:s.text}) }
  const key=$derived("yachay.cards."+ $config.name+"."+book.id);
  const unit=$derived(pdf?"Página":"Capítulo");
  const scope=$derived(first===last?unit+" "+first:(pdf?"Páginas ":"Capítulos ")+first+"–"+last);
  let controller:AbortController|undefined, request=0;
  function current(){
    const range=chapter(book.pos,book.total,entries,!!pdf);
    first=range.first+1;last=range.last+1;
  }
  onMount(()=>{
    current();
    try{ const data=JSON.parse(localStorage.getItem(key)||"[]"); if(Array.isArray(data))saved=data.filter(c=>c?.source?.quote && c.front && c.back) }catch{error="No se pudieron leer las tarjetas guardadas."}
    void engine().then(status=>ready=status==="ready").catch(()=>{});
    if(explain) void run("Explicar");
  });
  function cancel(){
    controller?.abort();
    if(request) void engine(request,"",true).catch(()=>{});
  }
  onDestroy(cancel);
  function has(card:Card){return saved.some(c=>c.front===card.front && c.source.pos===card.source.pos)}
  function save(card:Card){
    const next=has(card)?saved.filter(c=>c.front!==card.front || c.source.pos!==card.source.pos):[card,...saved];
    try{localStorage.setItem(key,JSON.stringify(next)); saved=next}
    catch{error="No hay espacio para guardar las tarjetas."}
  }
  async function run(action:Mode){
    if(busy)return;
    error="";
    const question=action==="Conversar"?input.trim():action==="Explicar"?"Explicar fragmento":"Resumen · "+scope;
    if(!question)return;
    if(action==="Mapa"||action==="Tarjetas")sources=[];
    const all=whole && action==="Conversar";
    if(!all && action!=="Explicar" && !(Number.isInteger(first)&&Number.isInteger(last)&&first>0&&last>=first&&last<=book.total)){
      error="Elige un intervalo entre 1 y "+book.total;return;
    }
    controller=new AbortController();
    const {signal}=controller;
    busy="Leyendo el libro…";
    try{
      const found:Source[]=action==="Explicar" && explain ?
        [{pos:explain.pos,start:explain.start,quote:explain.quote.slice(0,1000),text:explain.quote.slice(0,1000),ocr:false}]
        :await retrieve(book.id,pdf,source,all?0:first-1,all?book.total-1:last-1,
          action==="Conversar"?question:"",signal,s=>busy=s);
      signal.throwIfAborted();
      if(action==="Tarjetas"||action==="Mapa"){sources=found;center=0;return}
      const refs=found.length<=6?found:Array.from({length:6},(_,i)=>found[Math.round(i*(found.length-1)/5)]);
      const previous=conversation.at(-1);
      if(action==="Conversar" && all && previous && question.split(/\s+/).length<=5){
        const prior=previous.sources[0];
        if(prior && !refs.some(r=>r.pos===prior.pos && r.start===prior.start)){
          refs.splice(5,1,prior);
        }
      }
      let answer="";
      busy="Redactando con Qwen en este equipo…";
      request=Date.now();
      try{
        answer=await engine(request,prompt(action,question,conversation,refs));
        ready=!!answer;
        answer=answer.replace(/\[(\d+)\]/g,(m,i)=>+i>=1&&+i<=refs.length?m:"");
      }catch(e){
        signal.throwIfAborted();
        error=String(e);
        answer="Modo extractivo · Consulta los pasajes originales debajo.";
      }
      signal.throwIfAborted();
      conversation=[...conversation.slice(-5),{question,answer,sources:refs}];
      input="";mode="Conversar";
    }catch(e){if(!signal.aborted)error=String(e)}
    finally{busy="";request=0;controller=undefined}
  }
</script>

{#snippet cite(s:Source,label:string)}
  <button class="citation" onclick={()=>go(s)}>
    <span>{label} · {unit} {s.pos+1} {s.ocr?"· OCR":""} <ArrowUpRight size={14}/></span>
    <small>{s.text}</small>
  </button>
{/snippet}
<div class="intellect">
  <div class="tabs">
    {#each modes as item}
      <button disabled={!!busy} aria-pressed={mode===item} onclick={()=>{mode=item;error=""}}>{item}</button>
    {/each}
  </div>
  {#if mode==="Conversar"}
    <div class="ask">
      <input aria-label="Pregunta sobre el libro" placeholder="Pregunta sobre el libro…" maxlength="500" bind:value={input} disabled={!!busy}
        onkeydown={e=>{if(e.key==="Enter"&&!e.isComposing){e.preventDefault();void run(mode)}}}/>
      <button class="primary" aria-label="Enviar pregunta" disabled={!input.trim()||!!busy} onclick={()=>run(mode)}><SendHorizontal/></button>
    </div>
    <label><input type="checkbox" bind:checked={whole} disabled={!!busy}/> Buscar en todo el libro</label>
  {/if}
  {#if mode!=="Conversar"||!whole}
    <div class="range">
      <BookOpen size={16}/>{unit}
      <input type="number" aria-label="Desde" min="1" max={book.total} bind:value={first} disabled={!!busy}/>–
      <input type="number" aria-label="Hasta" min="1" max={book.total} bind:value={last} disabled={!!busy}/>
      <button onclick={current} disabled={!!busy}>Actual</button>
    </div>
    {#if mode!=="Conversar"}
      <button class="primary" disabled={!!busy} onclick={()=>run(mode)}>{mode==="Resumen"?"Resumir":mode==="Tarjetas"?"Crear tarjetas":"Crear mapa"} · {scope}</button>
    {/if}
  {/if}
  {#if busy}
    <div role="status">{busy} <button onclick={cancel}>Cancelar</button></div>
  {:else if error}<small role="alert">{error}</small>{/if}
  {#if mode==="Mapa"}
    <small>Explora términos que aparecen juntos en los mismos pasajes.</small>
    {#if node}
      <div class="chips">{#each nodes as n,i}<button aria-pressed={i===center} onclick={()=>center=i}>{n.term}</button>{/each}</div>
      <div class="root">{node.term}</div>
      <div class="branches">
        {#each node.related as link}
          {@render cite(link.shared[0],link.name+" × "+link.shared.length)}
        {:else}{@render cite(node.refs[0],node.term)}{/each}
      </div>
    {:else if sources.length}<small>Faltan términos para conectar.</small>{/if}
  {:else if mode==="Tarjetas"}
    <small>Completa la palabra que falta. Guarda las tarjetas que quieras repasar en este perfil.</small>
    {#each deck as card}
      <div class="studyBlock">
        {card.front}
        <details><summary>Ver respuesta</summary><b>{card.back}</b>{@render cite(card.source,"Original")}</details>
        <button onclick={()=>save(card)}>{has(card)?"Quitar de guardadas":"Guardar tarjeta"}</button>
      </div>
    {:else}{#if sources.length}<small>No hay suficientes palabras para crear tarjetas.</small>{/if}{/each}
  {:else}
    {#if mode==="Resumen"}<small>El resumen usa hasta seis pasajes distribuidos por el intervalo elegido.</small>{/if}
    <small>{ready?"Qwen local · Comprueba las respuestas con las fuentes.":"Activa Qwen en Configuración → Aplicación → Modelos locales. Puedes consultar pasajes sin el modelo."}</small>
    {#if conversation.length}<button disabled={!!busy} onclick={()=>conversation=[]}>Vaciar conversación</button>{/if}
    {#each [...conversation].reverse() as turn}
      <div class="studyBlock">
        <b>{turn.question}</b>
        <div class="answer">{#each answerParts(turn) as {part,ref}}
          {#if ref}<button class="inlineRef" title={unit+" "+(ref.pos+1)} onclick={()=>go(ref!)}>{part}</button>{:else}{part}{/if}
        {/each}</div>
        <small>Pasajes consultados</small>
        {#each turn.sources as s,i}{@render cite(s,"["+(i+1)+"]")}{/each}
      </div>
    {/each}
  {/if}
</div>
<style>
  .intellect,.studyBlock,.citation {display:grid;gap:10px;min-width:0}
  .intellect button {height:auto;padding:9px 11px;justify-content:center}
  .tabs,.chips,.ask,.range,label {display:flex;gap:6px;align-items:center;flex-wrap:wrap}
  .tabs,.studyBlock {background:var(--surface);border:1px solid var(--hair);border-radius:15px;padding:5px}
  .studyBlock {padding:14px}
  .tabs button {flex:1;padding:8px 4px}
  .intellect button[aria-pressed=true],.root {background:var(--ink);color:var(--bg)}
  .ask input {flex:1;min-width:100px}
  .range input {width:75px}
  .citation {text-align:left;width:100%;background:var(--bg);gap:4px}
  .citation span {display:flex;align-items:center;gap:5px;font-weight:600}
  small {font-size:12px;line-height:1.55;opacity:.8}
  .citation small {display:-webkit-box;line-clamp:3;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
  .answer button.inlineRef {display:inline;padding:1px 4px;background:var(--tint);font-weight:600;vertical-align:baseline}
  .answer {white-space:pre-line;line-height:1.6}
  summary {cursor:pointer;font-weight:600}
  .root {padding:10px 18px;margin:auto;border-radius:24px;font:20px Georgia,serif}
  .branches {margin:0 0 0 10%;padding-left:20px;border-left:1px solid var(--hair);display:grid;gap:10px}
  .branches .citation {position:relative;background:var(--surface)}
  .branches .citation:before {content:"";position:absolute;width:20px;left:-21px;top:50%;border-top:1px solid var(--hair)}
</style>
