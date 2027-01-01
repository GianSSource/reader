<script lang="ts">
  import {onMount} from "svelte";
  import {ArrowUp,ArrowDown,GripVertical,LockKeyhole,Minus,Plus,X,Pin,PanelLeft,Check,RotateCcw} from "lucide-svelte";
  import {defaults,modes,permanent,presetName,presets,sections,titleOf,moduleById,type Sidebar} from "./sidebar";
  let {draft=$bindable(),shelves,profile,finish}:{
    draft:Sidebar;shelves:string[];profile:string;finish:(commit:boolean)=>void;
  }=$props();
  const sliders=[["width","Ancho expandido",182,300],["size","Tamaño de iconos",16,22],["gap","Espacio entre módulos",0,9]] as const;
  let dialog:HTMLDialogElement;
  let design=$state(false), group=$state(""), dragging=$state(""), over=$state("");
  const selected=$derived(presetName(draft.items));
  const choices=$derived([...sections.map(s=>s.id),...shelves.map(s=>"pin:"+s)].filter(id=>!draft.items.includes(id)));
  onMount(()=>dialog.showModal());
  function move(id:string,to:number){
    const index=draft.items.indexOf(id);
    if(index<0||to<0||to>=draft.items.length||index===to)return;
    draft.items.splice(index,1);
    draft.items.splice(to,0,id);
  }
  function insert(id:string){
    if(!draft.items.includes(id))draft.items.push(id);
  }
  function groupTitle(){
    const name=group.trim();
    if(name){insert("group:"+name);group=""}
  }
  function draggableRow(el:HTMLElement,id:string){
    el.draggable=true;
    el.ondragstart=e=>{
      dragging=id;
      e.dataTransfer?.setData("text/plain",id);
      if(e.dataTransfer)e.dataTransfer.effectAllowed="move";
    };
    el.ondragover=e=>{if(dragging){e.preventDefault();over=id}};
    el.ondrop=e=>{if(dragging){e.preventDefault();move(dragging,draft.items.indexOf(id));dragging=over=""}};
    el.ondragend=()=>{dragging=over=""};
  }
</script>

{#snippet symbol(Icon:typeof PanelLeft)}<Icon size={16}/>{/snippet}
<dialog bind:this={dialog} class="sidebarEditor" aria-labelledby="sidebarTitle" oncancel={(e)=>{e.preventDefault();finish(false)}}>
  <header>
    <div><small>PERFIL · {profile}</small><h2 id="sidebarTitle">Barra lateral</h2></div>
    <button aria-label="Cancelar personalización" onclick={()=>finish(false)}><X size={18}/></button>
  </header>
  <div class="switcher">
    <button aria-pressed={!design} onclick={()=>design=false}>Módulos</button>
    <button aria-pressed={design} onclick={()=>design=true}>Diseño</button>
  </div>
  <div class="body">
    {#if design}
      <h3>Visualización</h3>
      <div class="modes">
        {#each Object.entries(modes) as [key,label]}
          <button aria-pressed={draft.mode===key} onclick={()=>draft.mode=key}><PanelLeft size={16}/>{label}</button>
        {/each}
      </div>
      <p>{draft.mode==="hidden"?"Acerca el cursor al borde izquierdo o pulsa F6 para mostrar la barra.":draft.mode==="auto"?"La barra se expande al acercar el cursor y se recoge al salir.":draft.mode==="compact"?"Solo iconos. Pasa el cursor para ver cada nombre.":"Iconos y etiquetas siempre visibles."}</p>
      {#each sliders as [key,label,min,max]}
        <label class="slider">{label}<output>{draft[key]} px</output>
          <input type="range" aria-label={label} {min} {max} bind:value={draft[key]}/>
        </label>
      {/each}
      <label class="option"><input type="checkbox" bind:checked={draft.counts}/> Mostrar número de descargas pendientes</label>
      <label class="option"><input type="checkbox" bind:checked={draft.motion}/> Animar la barra lateral</label>
      <h3>Pantalla inicial</h3>
      <select aria-label="Pantalla inicial" bind:value={draft.start}>
        {#each sections.filter(s=>!["collections","intelligence"].includes(s.id)) as s}
          <option value={s.id}>{s.label}</option>
        {/each}
      </select>
    {:else}
      <h3>Distribución <small>{selected}</small></h3>
      <div class="presets">
        {#each Object.keys(presets) as name}
          <button aria-pressed={selected===name} onclick={()=>draft.items=[...presets[name]]}>{name}</button>
        {/each}
      </div>
      <p>Arrastra para ordenar o usa las flechas. La vista previa se actualiza en la barra lateral.</p>
      <h3>Visibles</h3>
      {#each draft.items as id,i (id)}
        <div {@attach el=>draggableRow(el,id)} class={{row:true,over:over===id && dragging!==id}}>
          <GripVertical size={15}/>
          {#if moduleById[id]}{@render symbol(moduleById[id].icon)}
          {:else if id.startsWith("pin:")}<Pin size={15}/>{/if}
          <span>{titleOf(id)}</span>
          <button aria-label={"Subir "+titleOf(id)} disabled={i===0} onclick={()=>move(id,i-1)}><ArrowUp size={15}/></button>
          <button aria-label={"Bajar "+titleOf(id)} disabled={i===draft.items.length-1} onclick={()=>move(id,i+1)}><ArrowDown size={15}/></button>
          {#if permanent.includes(id)}<i title="Acceso permanente"><LockKeyhole size={13}/></i>
          {:else}<button aria-label={"Ocultar "+titleOf(id)} onclick={()=>draft.items.splice(i,1)}><Minus size={15}/></button>{/if}
        </div>
      {/each}
      <div class="add">
        <input aria-label="Nombre del grupo" placeholder="Nombre del grupo" maxlength="32" bind:value={group} onkeydown={e=>{if(e.key==="Enter")groupTitle()}}/>
        <button disabled={!group.trim()||draft.items.includes("group:"+group.trim())} onclick={groupTitle}>Crear grupo</button>
        <button onclick={()=>insert("line:"+crypto.randomUUID())}>Separador</button>
      </div>
      {#if choices.length}<h3>Disponibles</h3>{/if}
      {#each choices as id}
        <button class="available" aria-label={(id.startsWith("pin:")?"Anclar ":"Añadir ")+titleOf(id)} onclick={()=>insert(id)}>
          {#if id.startsWith("pin:")}<Pin size={15}/>{/if}<span>{titleOf(id)}</span><Plus size={16}/>
        </button>
      {/each}
    {/if}
  </div>
  <div class="editorActions">
    <button onclick={()=>{draft=defaults();group=""}}><RotateCcw size={14}/> Restablecer</button>
    <button onclick={()=>finish(false)}>Cancelar</button>
    <button class="save" onclick={()=>finish(true)}><Check size={15}/> Guardar</button>
  </div>
</dialog>

<style>
  dialog.sidebarEditor {position:fixed;inset:12px 12px 12px auto;margin:0;width:min(482px,calc(100vw - 92px));max-width:none;height:calc(100dvh - 24px);max-height:none;padding:0;border:1px solid var(--hair);border-radius:22px;color:var(--ink);background:var(--bg);font:14px/1.45 "Segoe UI",sans-serif;overflow:hidden}
  .sidebarEditor[open]{display:flex;flex-direction:column}
  .sidebarEditor::backdrop{background:#10101829}
  header,.editorActions,.row,.available,.add,.option,h3,.slider{display:flex;align-items:center;gap:8px}
  header,.editorActions{padding:18px 22px;justify-content:space-between}
  header div,span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  h2{font:normal 30px/1.2 Georgia,serif;letter-spacing:-.04em;margin:4px 0 0}
  small{font:600 11px/1.3 "Segoe UI",sans-serif;letter-spacing:.08em;opacity:.72}
  h3{font:600 14px "Segoe UI",sans-serif;justify-content:space-between;margin:20px 0 10px}
  p{font-size:13px;opacity:.78;margin:10px 0}
  .body{flex:1;overflow:auto;min-height:0;scrollbar-width:thin;padding:0 22px 20px}
  .sidebarEditor button,i{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:7px 10px;border-radius:9px;color:inherit;font-size:13px;min-height:32px}
  .sidebarEditor button:hover:enabled,.row:hover {background:var(--tint)}
  .sidebarEditor button:disabled,i {opacity:.42}
  .sidebarEditor button[aria-pressed=true],.sidebarEditor .save,.sidebarEditor .save:hover:enabled{color:var(--bg);background:var(--ink)}
  .switcher,.presets,.modes{display:grid;grid-template-columns:repeat(2,1fr);gap:4px;background:var(--surface);padding:4px;border:1px solid var(--hair);border-radius:13px}
  .switcher{margin:0 22px}.presets{grid-template-columns:repeat(4,1fr)}
  .sidebarEditor .presets button{padding:5px 2px;font-size:12px}
  .row,.sidebarEditor .available {cursor:grab;border-radius:10px;padding:3px 6px;min-height:39px;width:100%;text-align:left;gap:6px}
  .row button,i{width:30px;flex:none;padding:0}
  .row span,.available span{flex:1}
  .sidebarEditor .available {cursor:pointer;padding:8px 12px}
  .over{box-shadow:inset 0 2px var(--ink)}
  .add{margin:14px 0;flex-wrap:wrap}.add input{width:130px;flex:1}
  .add button,select{background:var(--surface);border:1px solid var(--hair)}
  select{width:100%;padding:9px;border-radius:9px;color:inherit}
  .option,.slider{margin:18px 0}
  .slider{flex-wrap:wrap;justify-content:space-between}
  .slider input{width:100%}output{font-variant-numeric:tabular-nums}
  .editorActions{border-top:1px solid var(--hair);gap:5px}.editorActions button:first-child{margin-right:auto}
</style>