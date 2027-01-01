import {
  House, Library, Heart, Clock3, PanelsTopLeft, Headphones, FolderOpen,
  NotebookPen, ChartColumn, LibraryBig, Compass, Download, HardDrive, Sparkles
} from "lucide-svelte";

export const sections = [
  {id:"home", label:"Inicio", icon:House},
  {id:"all", label:"Biblioteca", icon:Library},
  {id:"fav", label:"Favoritos", icon:Heart},
  {id:"history", label:"Historial", icon:Clock3},
  {id:"manga", label:"Manga", icon:PanelsTopLeft},
  {id:"audio", label:"Audiolibros", icon:Headphones},
  {id:"notebook", label:"Cuaderno", icon:NotebookPen},
  {id:"stats", label:"Estadísticas", icon:ChartColumn},
  {id:"smart", label:"Biblioteca inteligente", icon:LibraryBig},
  {id:"discover", label:"Descubre", icon:Compass},
  {id:"downloads", label:"Descargas", icon:Download},
  {id:"offline", label:"Sin conexión", icon:HardDrive},
  {id:"intelligence", label:"Intelligence", icon:Sparkles},
  {id:"collections", label:"Colecciones", icon:FolderOpen}
];
export const moduleById = Object.fromEntries(sections.map(s=>[s.id,s]));
export const permanent = ["home","all"];
const basic = [...permanent,"fav"];
export const presets:Record<string,string[]> = {
  Minimalista:basic,
  Lector:[...basic,"history","manga","audio","collections"],
  Estudiante:[...basic,"history","notebook","stats","smart","intelligence","collections"],
  Completo:sections.map(s=>s.id)
};
export const modes:Record<string,string> = {
  expanded:"Expandido",compact:"Compacto",auto:"Automático",hidden:"Oculto"
};
export type Sidebar = {
  items:string[]; mode:string; width:number; size:number; gap:number;
  counts:boolean; motion:boolean; start:string;
};
export const defaults=():Sidebar=>({
  items:[...presets.Lector],mode:"expanded",width:202,size:18,gap:3,counts:true,motion:true,start:"home"
});
export function titleOf(id:string){
  if(id.startsWith("pin:"))return id.slice(4);
  if(id.startsWith("group:"))return id.slice(6);
  return moduleById[id]?.label ?? "Separador";
}
export function presetName(items:string[]){
  return Object.keys(presets).find(k=>presets[k].join("|")===items.join("|")) ?? "Personalizado";
}
const storageKey=(name:string)=>"yachay.sidebar.1."+name;
export function loadSidebar(name:string):Sidebar{
  const result=defaults();
  try {
    const raw=localStorage.getItem(storageKey(name));
    if(!raw){
      if(localStorage.folioSidebar==="compact")result.mode="compact";
      return result;
    }
    const s=JSON.parse(raw);
    const items=Array.isArray(s.items)?s.items.filter((id:unknown)=>typeof id==="string" &&
      (Object.hasOwn(moduleById,id)||/^(pin|group|line):.+/.test(id))):[];
    if(permanent.every(id=>items.includes(id)))result.items=[...new Set<string>(items)];
    if(Object.hasOwn(modes,s.mode))result.mode=s.mode;
    if(sections.some(item=>item.id===s.start && !["collections","intelligence"].includes(s.start)))result.start=s.start;
    for(const key of ["motion","counts"] as const)if(typeof s[key]==="boolean")result[key]=s[key];
    for(const [key,min,max] of [["width",182,300],["size",16,22],["gap",0,9]] as const){
      if(Number.isInteger(s[key]))result[key]=Math.min(max,Math.max(min,s[key]));
    }
  }catch{/* Recover damaged preferences without modifying other profiles. */}
  return result;
}
export function saveSidebar(name:string,settings:Sidebar){
  localStorage.setItem(storageKey(name),JSON.stringify(settings));
}
