<script lang="ts">
  import { revealOnChange } from "./sectionMotion.svelte";
  import { oppositeTheme } from "./themes";
  import { bookWheel } from "./bookWheel";
  import { watchLoading } from "./loading.svelte";
  import ShelfCard from "./ShelfCard.svelte";

  import type { Mark, Hit } from "./reading";
  import { untrack } from "svelte";
  import { NotebookPen, HardDrive } from "lucide-svelte";
  import {
    copies,
    copying,
    listCopies,
    changeCopy,
    size,
    resolveCover,
    cached,
    picture,
  } from "./cache";

  let downloadStatus = $state("");
  async function download(id: number, action: "save" | "remove") {
    downloadStatus = "";
    try {
      await changeCopy(id, action);
      downloadStatus =
        action === "save"
          ? "Copia local lista."
          : "Copia retirada. El original se conserva.";
    } catch (e) {
      downloadStatus = String(e);
    }
  }
  import SmartLibrary from "./SmartLibrary.svelte";
  import MangaShelf from "./MangaShelf.svelte";
  import { comics } from "./manga";
  import { PanelsTopLeft } from "lucide-svelte";

  import { Headphones } from "lucide-svelte";
  import Welcome from "./Welcome.svelte";
  import {release} from "./updates";
  let importer= $state<ImportButton>();
  async function welcomeChoice(next:"home"|"files"|"folder"){
    switchTo(next==="home"?"home":"all");
    await tick();
    if(next!=="home")await importer?.start(next==="folder");
  }
  import Discover from "./Discover.svelte";
  import { Discovery } from "./discovery.svelte";
  import { Compass } from "lucide-svelte";
  let discovery = $state.raw(new Discovery());
  import {downloads} from "./downloads.svelte";
  import Home from "./Home.svelte";
  import BookSheet from "./BookSheet.svelte";
  import "./folio96.css";
  import { LibraryBig, House } from "lucide-svelte";


  import Exhibit from "./Exhibit.svelte";
  import ViewPicker from "./ViewPicker.svelte";
  import ImportButton from "./ImportButton.svelte";
  import Dashboard from "./Dashboard.svelte";
  import { Clock3, Settings, Bookmark } from "lucide-svelte";
  import { invoke } from "@tauri-apps/api/core";
  import { onMount, tick } from "svelte";
  import {
    Library,
    BookOpen,
    Heart,
    Sun,
    Moon,
    ChartColumn,
    FolderOpen,
    Plus,
    Search,
    FileText,
    ArrowUpDown,
    ListRestart,
    Pencil,
    Trash2,
    ChevronRight,
    ChevronLeft,
    X,
    Tags,
  } from "lucide-svelte";
  import Metadata from "./Metadata.svelte";
  import type { Info } from "./catalog";
  type Entry = Info & { category?: string; collections?: string[] };
  type Book = {
    id: number;
    title: string;
    kind: string;
    pos: number;
    total: number;
    fav: boolean;
    seconds?: number;
    notes?: number;
  };
  type Report = { added: number; duplicates: number; skipped: number };
  let {
    books,
    fromNotebook,
    info = $bindable(),
    busy,
    indexing,
    covers,
    pending,
    dark,
    theme,
    setTheme,
    run,
    refresh,
    indexBooks,
    save,
    open,
    remove,
  }: {
    books: Book[];
    info: Record<number, Entry>;
    busy: boolean;
    indexing: boolean;
    covers: { done: number; total: number };
    pending: number;
    dark: boolean;
    theme: string;
    setTheme: (theme: string) => void;
    run: (fn: () => Promise<void>) => Promise<void>;
    refresh: () => Promise<void>;
    indexBooks: () => Promise<void>;
    save: (b: Book) => Promise<void>;
    fromNotebook: boolean;
    open: (b: Book, target?: Mark | Hit, notebook?: boolean, intelligence?: boolean) => Promise<void>;
    remove: (b: Book) => void;
  } = $props();
  import { sections,moduleById,titleOf,loadSidebar,saveSidebar,type Sidebar } from "./sidebar";
  import SidebarEditor from "./SidebarEditor.svelte";
  import { Pin, PinOff, SlidersHorizontal, Ellipsis, Sparkles } from "lucide-svelte";
  let owner = $state(untrack(()=>$config.name));
  let sidebar = $state(untrack(()=>loadSidebar(owner)));
  let preview = $state<Sidebar>();
  const prefs=$derived(preview??sidebar);
  let hovering=$state(false), keyboardRail=$state(false);
  let pop=$state<{x:number;y:number;name:string}>();
  let tools:HTMLDialogElement;
  let catalog=$state(false);
  let picker:HTMLDialogElement;
  let choosing=$state(false);
  let findBook=$state("");
  let rail: HTMLElement;
  function initial(s:Sidebar){
    if(fromNotebook)return "notebook";
    if(sessionStorage.folioStart)return sessionStorage.folioStart==="library"?"all":"home";
    discovery.manager=s.start==="downloads";if(discovery.manager)return "discover";
    return s.start;
  }
  $effect(()=>{
    const name=$config.name;
    if(name!==owner)untrack(()=>{
      owner=name;preview=undefined;sidebar=loadSidebar(name);
      if(!sessionStorage.folioStart)mode=initial(sidebar);
    });
  });
  function applySidebar(next:Sidebar){
    try{saveSidebar(owner,next);sidebar=next;return true}
    catch{message="No se pudo guardar la barra lateral.";return false}
  }
  function customize(){
    pop=undefined;tools?.close();hint=null;
    preview=structuredClone($state.snapshot(sidebar));
  }
  function finish(save:boolean){
    if(save && preview && !applySidebar(preview))return;
    preview=undefined;hovering=keyboardRail=false;
  }
  function menu(event:MouseEvent,name=""){
    if(event.target instanceof HTMLInputElement)return;
    event.preventDefault();event.stopPropagation();hint=null;
    pop={x:Math.max(6,Math.min(innerWidth-260,event.clientX)),y:Math.max(6,Math.min(innerHeight-175,event.clientY)),name};
    void tick().then(()=>document.querySelector<HTMLButtonElement>(".sidePopup button")?.focus());
  }
  function pin(name:string){
    const id="pin:"+name;
    applySidebar({...sidebar,items:pins.includes(name)?sidebar.items.filter(x=>x!==id):[...sidebar.items,id]});
    pop=undefined;
  }
  function navigate(id:string){
    tools?.close();pop=undefined;hint=null;searching=false;
    if(id==="collections"){
      if(!order.includes(id)){openTools();return}
      collectionsOpen=true;
      rail.querySelector(".rail-group")?.scrollIntoView({block:"nearest"});
    }else if(id==="intelligence"){
      findBook="";choosing=true;picker.showModal();
    }else if(id==="downloads"||id==="discover"){
      if(id==="downloads" || order.includes("downloads") || mode==="discover")
        discovery.manager=id==="downloads";
      switchTo("discover");
    }else switchTo(id);
  }
  function collapse(value:boolean){
    applySidebar({...sidebar,mode:value?"compact":"expanded"});
    hint=null;
  }
  function openTools(){hint=null;catalog=true;tools.showModal()}
  function closePopup(event:Event){
    if(pop && !(event.target instanceof Element && event.target.closest(".sidePopup")))pop=undefined;
  }

  let mode = $state<string>(untrack(() => initial(sidebar))),
    shelf = $state(""),
    shelves = $state<string[]>([]),
    query = $state(""),
    category = $state(""),
    format = $state(""),
    progress = $state(""),
    sort = $state(localStorage.sort || "recent"),
    layout = $state(localStorage.folioPresentation || "gallery"),
    report = $state<Report | null>(null),
    adding = $state(false),
    newName = $state(""),
    message = $state(""),
    editing = $state<Book | null>(null),
    edit = $state<Entry>({
      title: "",
      author: "",
      cover: "",
      category: "",
      collections: [],
    }),
    editor: HTMLDialogElement,
    uploading = $state(false);
  const title = (b: Book) => info[b.id]?.title || b.title;
  const author = (b: Book) => info[b.id]?.author || "";
  const readingState = (b: Book) =>
    !b.total
      ? "Sin abrir"
      : b.pos + 1 >= b.total
        ? "Última página o capítulo"
        : "En lectura";
  const ratio = (b: Book) => (b.total ? (1 + b.pos) / b.total : 0);
  const normalize = (str: string) =>
    str
      .toLocaleLowerCase("es")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  let categories = $derived(
    [
      ...new Set(books.map((b) => info[b.id]?.category || "").filter(Boolean)),
    ].sort(),
  );
  let sectionTitle = $derived(
    shelf ||
      (mode === "offline"
        ? "Sin conexión"
        : mode === "fav"
          ? "Favoritos"
          : "Mi biblioteca"),
  );
  // The library is already sorted by last reading time, independently of grid sorting.
  const recents = $derived(books.filter((b) => b.total > 0).slice(0, 10));
  let recentId = $state<number>();
  const recentIndex = $derived(Math.max(0, recents.findIndex((b) => b.id === recentId)));
  const recent = $derived(recents[recentIndex]);

  let recentDirection = $state(0);
  const recentWheel = bookWheel(() => !busy && recents.length > 1, moveRecent);
  function moveRecent(delta: number) {
    if (busy || recents.length < 2) return;
    recentDirection = Math.sign(delta);
    recentId = recents[(recentIndex + delta + recents.length) % recents.length].id;
  }
  function recentKey(event: KeyboardEvent) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    moveRecent(event.key === "ArrowLeft" ? -1 : 1);
  }
  const needle = $derived(normalize(query.trim()));
  const compareNumeric = new Intl.Collator("es", { numeric: true }).compare;
  // Derived lazily, reused across keystrokes and invalidated by metadata edits.
  const searchTerms = $derived(books.map((b) => {
    const data = info[b.id];
    return normalize([title(b), b.title, author(b), data?.isbn, data?.publisher,
      data?.series, data?.year, data?.category,data?.artist,data?.genres].join(" "));
  }));
  let shown = $derived(
    books
      .filter((b, index) => {
        const data = info[b.id];
        return (
          (mode !== "fav" || b.fav) &&
          (mode !== "offline" || !!$copies[b.id]) &&
          (!shelf || data?.collections?.includes(shelf)) &&
          (!format || b.kind === format) &&
          (!category || data?.category === category) &&
          (!progress || progress === readingState(b)) &&
          (!needle || searchTerms[index].includes(needle))
        );
      })
      .sort((a, b) =>
        sort === "series"
          ? (info[a.id]?.series || "\uffff").localeCompare(
              info[b.id]?.series || "\uffff",
              "es",
            ) ||
            compareNumeric(info[a.id]?.volume || "", info[b.id]?.volume || "")
          : sort === "title"
            ? compareNumeric(title(a), title(b))
            : sort === "author"
              ? author(a).localeCompare(author(b), "es")
              : sort === "progress"
                ? ratio(b) - ratio(a)
                : sort === "new"
                  ? b.id - a.id
                  : 0,
      ),
  );
  let totalTime = $derived(books.reduce((s, b) => s + (b.seconds || 0), 0));
  function duration(t: number) {
    return t < 60
      ? t + " s"
      : t < 3600
        ? Math.floor(t / 60) + " min"
        : Math.floor(t / 3600) + " h " + Math.floor((t % 3600) / 60) + " min";
  }
  function reset() {
    query = "";
    format = "";
    category = "";
    progress = "";
  }
  let currentCopy = $derived(editing?.id ?? -1);
  function switchTo(next: string, collection = "") {
    sessionStorage.folioStart = next === "home" ? "home" : "library";
    mode = next;
    shelf = collection;
    reset();
    message = "";
  }
  async function reload() {
    shelves = await invoke<string[]>("shelves");
  }
  let viewport: HTMLElement;
  let smart = $state<SmartLibrary>();
  let home = $state<Home>();
  let exhibit = $state<Exhibit>();
  export function snapshot() {
    return { mode, shelf, query, category, format, progress, recentId, discovery,
      hero: home?.currentHero(), selection: exhibit?.currentId(),
      top: viewport.scrollTop, smart: smart?.snapshot() };
  }
  export async function restore(state: ReturnType<typeof snapshot>) {
    ({ mode, shelf, query, category, format, progress, recentId, discovery } = state);
    await tick();
    if (state.smart) smart?.restore(state.smart);
    if (state.hero != null) home?.restoreHero(state.hero);
    if (state.selection != null) exhibit?.restoreSelection(state.selection);
    await tick();
    viewport.scrollTop = state.top;
  }
  let revision = $state(0);
  onMount(()=>{
    const renew=()=>{revision++;void reload()};
    window.addEventListener("folio-refresh",renew);
    return ()=>window.removeEventListener("folio-refresh",renew);
  });
  onMount(() => {
    void listCopies().catch(() => {});
    void reload().catch((e) => (message = String(e)));
  });
  $effect(() => {
    localStorage.folioPresentation = layout;
    localStorage.sort = sort;
  });
  let deleteDialog: HTMLDialogElement;
  let deletingShelf = $state("");
  const collectionSize = $derived(deletingShelf
    ? books.filter((book) => info[book.id]?.collections?.includes(deletingShelf)).length
    : 0);
  function askDelete(name: string) {
    deletingShelf = name;
    deleteDialog.showModal();
    deleteDialog.querySelector("button")?.focus();
  }
  async function deleteCollection() {
    const name = deletingShelf;
    deleteDialog.close();
    await invoke("delete_shelf", { name });
    for (const entry of Object.values(info)) {
      if (entry.collections?.includes(name))
        entry.collections = entry.collections.filter((item) => item !== name);
    }
    if (shelf === name) switchTo("all");
    if(pins.includes(name))pin(name);
    await reload();
    message = "Colección eliminada. Se conservaron los libros.";
  }
  async function create() {
    const name = newName.trim();
    if (!name) return;
    await invoke("create_shelf", { name });
    if(catalog)tools.close();
    await reload();
    adding = false;
    newName = "";
    if (editing)
      edit.collections = [...new Set([...(edit.collections || []), name])];
    else switchTo("collection", name);
  }
  async function imported(summary: Report) {
    report = summary;
    if(mode!=="manga")switchTo("all");
    await refresh();
    void indexBooks();
  }
  async function modify(b: Book) {
    downloadStatus = "";
    let cover = "";
    try {
      cover = await resolveCover(info[b.id]?.cover || "");
    } catch (e) {
      message = String(e);
      return;
    }
    editing = b;
    message = "";
    adding = false;
    newName = "";
    edit = {
      ...info[b.id],
      indexed8: true,
      title: title(b),
      author: author(b),
      category: info[b.id]?.category || "",
      collections: [...(info[b.id]?.collections || [])],
      cover,
    };
    editor.showModal();
    editor.querySelector(".formBody")?.scrollTo(0, 0);
  }
  async function bulkUpdate(ids: number[], fields: Record<string,string>) {
    if (indexing || busy) throw Error("Espera a que termine la operación actual.");
    await invoke("batch_catalog", { ids, fields });
    for (const id of ids) info[id] = { ...info[id], ...fields };
  }
  async function commit() {
    if (!editing || !edit.title.trim()) return;
    const id = editing.id;
    edit.title = edit.title.trim();
    edit.author = edit.author.trim();
    edit.category = edit.category?.trim();
    try {
      await invoke("catalog", { id, data: JSON.stringify(edit) });
      info[id] = cached(id, { ...edit });
      category = "";
      editor.close();
      editing = null;
    } catch (e) {
      message = String(e);
    }
  }
  async function choose(file?: File) {
    if (!file) return;
    uploading = true;
    try {
      if (file.size > 16777216) throw Error("Elige una imagen de hasta 16 MB");
      const image = await createImageBitmap(file);
      const canvas = document.createElement("canvas"),
        scale = Math.min(360 / image.width, 520 / image.height, 1);
      canvas.width = image.width * scale;
      canvas.height = image.height * scale;
      canvas
        .getContext("2d")!
        .drawImage(image, 0, 0, canvas.width, canvas.height);
      image.close();
      edit.cover = canvas.toDataURL("image/jpeg", 0.86);
      message = "";
    } catch {
      message = "Usa una imagen JPG, PNG o WebP válida de hasta 16 MB.";
    } finally {
      uploading = false;
    }
  }
  import "./sidebar.css";
  import { config } from "./workspace";
  let searchField = $state<HTMLInputElement>();
  let collectionsOpen = $state(true);
  async function focusSearch() {
    startSearch();
    hint = null;
    await tick();
    searchField?.focus();
    searchField?.select();
  }
  function railKey(event: KeyboardEvent) {
    if(event.key==="Escape"){pop=undefined;keyboardRail=false}
    if(event.key==="F6"&&!document.querySelector("dialog[open]")){
      event.preventDefault();
      keyboardRail=!rail.contains(document.activeElement);
      const target=rail.contains(document.activeElement)?document.querySelector<HTMLElement>(mode === "notebook" ? ".journalContent" : ".shelf"):rail.querySelector<HTMLElement>('[aria-current="page"]') ?? rail.querySelector<HTMLElement>(".rail-brand");
      target?.focus({preventScroll:true});
      return;
    }
    if (
      event.ctrlKey &&
      event.key.toLowerCase() === "k" &&
      !document.querySelector("dialog[open]")
    ) {
      event.preventDefault();
      void focusSearch();
    }
  }
  let searching = $state(false);
  const transient=$derived(["auto","hidden"].includes(prefs.mode));
  const exposed=$derived(hovering||keyboardRail||!!pop||adding||searching);
  const compact=$derived((prefs.mode==="compact" && (!adding || catalog || editing))||(prefs.mode==="auto"&&!exposed));
  const activeId=$derived(mode==="discover"&&discovery.manager&&prefs.items.includes("downloads")?"downloads":mode);
  const pins=$derived(prefs.items.filter(id=>id.startsWith("pin:")).map(id=>id.slice(4)));
  const order=$derived(prefs.items.filter(id=>!id.startsWith("pin:")||shelves.includes(id.slice(4))));
  const matches=$derived(searching && needle ? sections.filter(item=>normalize(item.label).includes(needle)) : []);

  function startSearch() {
    searching=true;
    if (["manga","profile", "prefs", "history", "stats", "notebook", "smart", "home", "audio", "discover"].includes(mode))
      switchTo("all");
  }

  let hint = $state<{ text: string; x: number; y: number } | null>(null);
  let sheet: BookSheet;
  function context(node: HTMLElement) {
    function handle(e: MouseEvent) {
      const el = e.target instanceof Element && e.target.closest<HTMLElement>("[data-book]");
      if (!el) return;
      const b = books.find(b => b.id === Number(el.dataset.book));
      if (!b) return;
      e.preventDefault();
      void sheet.show(b, e);
    }
    function keyboard(e:KeyboardEvent){
      if(!(e.key==="ContextMenu"||e.shiftKey&&e.key==="F10")||!(e.target instanceof HTMLElement)||!e.target.closest("[data-book]"))return;
      e.preventDefault();
      const r=e.target.getBoundingClientRect();
      e.target.dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true,clientX:r.left+16,clientY:r.top+16}));
    }
    node.addEventListener("contextmenu",handle);
    node.addEventListener("keydown",keyboard);
    return () => {node.removeEventListener("contextmenu",handle);node.removeEventListener("keydown",keyboard)};
  }
  function showHint(el: HTMLButtonElement) {
    if (!compact) return;
    const rect = el.getBoundingClientRect();
    hint = {
      text: el.getAttribute("aria-label") || "",
      x: rail.getBoundingClientRect().right + 8,
      y: Math.max(24, Math.min(window.innerHeight - 24, rect.top + rect.height / 2)),
    };
  }
  function syncHint(event: Event) {
    const area = event.currentTarget as HTMLElement;
    const hovered = area.querySelector<HTMLButtonElement>("button:hover");
    if (hovered && compact) showHint(hovered);
    else hint = null;
  }
  function hintFor(el: HTMLButtonElement) {
    // A focused sidebar button may disappear during a Svelte update.
    const hide = () => {
      const current = untrack(() => hint);
      if (current) queueMicrotask(() => {
        if (hint === current) hint = null;
      });
    };
    const show = () => showHint(el);
    el.addEventListener("mouseenter", show);
    el.addEventListener("focus", show);
    el.addEventListener("mouseleave", hide);
    el.addEventListener("blur", hide);
    return () => {
      el.removeEventListener("mouseenter", show);
      el.removeEventListener("focus", show);
      el.removeEventListener("mouseleave", hide);
      el.removeEventListener("blur", hide);
    };
  }
  function initials(name: string) {
    const parts = name.trim().split(/\s+/);
    return (
      parts.length === 1
        ? Array.from(name).slice(0, 2).join("")
        : parts
            .slice(0, 2)
            .map((p) => Array.from(p)[0])
            .join("")
    ).toUpperCase();
  }
  watchLoading(() =>
    uploading ? "Cargando portada…" : $copying !== null && "Preparando copia…",
  );
</script>

{#snippet creator()}
  {#if adding}
    <div class="creation">
      <input
        placeholder="Nombre de colección"
        maxlength="60"
        bind:value={newName}
        onkeydown={(e) => {
          if (e.key === "Enter") void run(create);
        }}
      />
      <button disabled={!newName.trim() || busy} onclick={() => run(create)}>
        Crear
      </button>
    </div>
  {:else}<button onclick={() => (adding = true)}>
      <Plus /> Nueva colección
    </button>{/if}
{/snippet}
<svelte:window onkeydown={railKey} onpointerdown={closePopup} onblur={()=>{pop=undefined;hovering=false}} />
<Welcome {busy} choose={welcomeChoice}/>
{#snippet librarySearch()}
    <label class={{ sideSearch: true, floating: compact }}>
      <Search size={16} /><input
        type="search"
        aria-label="Buscar título o autor"
        placeholder="Buscar…"
        aria-keyshortcuts="Control+k"
        bind:value={query}
        bind:this={searchField}
        onfocus={startSearch}
        onblur={() => (searching = false)}
        onkeydown={(e) => {
          if(e.key==="Enter" && matches.length){e.preventDefault();const id=matches[0].id;query="";searchField?.blur();navigate(id);return}
          if (e.key === "Escape") {
            e.preventDefault();
            query = "";
            searchField?.blur();
          }
        }}
      />
      {#if !query}<kbd>Ctrl K</kbd>{/if}
    </label>
{/snippet}

{#snippet link(item:typeof sections[number])}
        <button
          class={{ selected: activeId === item.id }}
          aria-label={item.id==="downloads"?"Gestor de descargas":item.label}
          aria-current={activeId === item.id ? "page" : undefined}
          {@attach hintFor}
          onclick={() => navigate(item.id)}
        >
          <item.icon /><span class="rail-text">{item.label}</span>
          {#if prefs.counts && item.id===(order.includes("downloads")?"downloads":"discover") && downloads.count}<span class="downloadCount" title="Descargas pendientes">{downloads.count}</span>{/if}
        </button>

{/snippet}
{#snippet collections()}
    <div class="rail-rule"></div>
    <button
      class={{ "rail-group": true, selected: !!shelf && !collectionsOpen }}
      aria-label="Colecciones"
      aria-expanded={collectionsOpen}
      {@attach hintFor}
      onclick={() => (collectionsOpen = !collectionsOpen)}
    >
      <FolderOpen /><span class="rail-text">Colecciones</span><ChevronRight />
    </button>
    {#if collectionsOpen}
      <div class="rail-box">
        <div class="rail-shelves">
          {#each shelves.filter(n=>!pins.includes(n)) as name, i}
            <button
              class={{ selected: shelf === name }}
              aria-current={shelf === name ? "page" : undefined}
              title={compact ? undefined : name}
              aria-label={name}
              {@attach hintFor}
              onclick={() => switchTo("collection", name)}
              oncontextmenu={(event) => { menu(event,name); }}
            >
              <span
                class="rail-monogram"
                style:background={["#75564e", "#45635b", "#60526b", "#455568"][
                  i % 4
                ]}
              >
                {initials(name)}
              </span>
              <span class="rail-text">{name}</span>
            </button>
          {:else}
            <div class="rail-empty">
              <FolderOpen /><span class="rail-text">Sin otras colecciones</span>
            </div>
          {/each}
        </div>
        {#if !editing}
          {#if adding && !compact && !catalog}
            <div class="rail-create">
              {@render creator()}<button
                aria-label="Cancelar nueva colección"
                onclick={() => {
                  adding = false;
                  newName = "";
                }}
              >
                <X />
              </button>
            </div>
          {:else}
            <button
              class="rail-add"
              aria-label="Nueva colección"
              {@attach hintFor}
              onclick={async () => {

                adding = true;
                await tick();
                rail
                  .querySelector<HTMLInputElement>(".rail-create input")
                  ?.focus();
              }}
            >
              <Plus /><span class="rail-text">Nueva colección</span>
            </button>
          {/if}
        {/if}
      </div>
    {/if}

{/snippet}
{#if preview}
  <SidebarEditor bind:draft={preview} {shelves} profile={owner} {finish}/>
{/if}
{#if pop}
  <div class="sidePopup" role="group" aria-label="Opciones de barra lateral" style:left={pop.x+"px"} style:top={pop.y+"px"}>
    {#if pop.name}
      <button onclick={()=>pin(pop!.name)}>{#if pins.includes(pop.name)}<PinOff size={16}/> Desanclar colección{:else}<Pin size={16}/> Anclar colección{/if}</button>
      <button onclick={()=>{askDelete(pop!.name);pop=undefined}}><Trash2 size={16}/> Eliminar colección</button>
    {/if}
    <button onclick={customize}><SlidersHorizontal size={16}/> Personalizar barra lateral</button>
    <button onclick={()=>{pop=undefined;openTools()}}><Ellipsis size={16}/> Todos los módulos</button>
  </div>
{/if}
{#if matches.length && searchField}
  <div class="sidePopup" role="group" aria-label="Secciones encontradas"
    style:left={Math.min(innerWidth-260,searchField.getBoundingClientRect().left)+"px"}
    style:top={searchField.getBoundingClientRect().bottom+10+"px"}>
    {#each matches as item}
      <button onmousedown={e=>e.preventDefault()} onclick={()=>{query="";searchField?.blur();navigate(item.id)}}><item.icon size={16}/>{item.label}</button>
    {/each}
  </div>
{/if}
<dialog bind:this={tools} class="sideTools" aria-label="Todos los módulos" onclose={()=>{catalog=false;adding=false;newName=""}}>
  {#if catalog}
  <div class="sideTitle"><h2>Todos los módulos</h2><button aria-label="Cerrar módulos" onclick={()=>tools.close()}><X size={18}/></button></div>
  <div class="sideCatalog">
    {#each sections.filter(s=>s.id!=="collections") as item}
      <button onclick={()=>navigate(item.id)}><item.icon size={17}/>{item.label}</button>
    {/each}
  </div>
  <h3>Colecciones</h3>
  <div class="sideCatalog">
    {#each shelves as name}
      <button onclick={()=>{tools.close();switchTo("collection",name)}} oncontextmenu={e=>{tools.close();menu(e,name)}}><FolderOpen size={16}/>{name}</button>
    {/each}
    {@render creator()}
  </div>
  <button class="editSide" onclick={customize}><SlidersHorizontal size={16}/>Personalizar barra lateral</button>
  {/if}
</dialog>
<dialog bind:this={picker} onclose={()=>choosing=false} class="sideTools" aria-label="Yachay Intelligence">
  <div class="sideTitle"><h2>Yachay Intelligence</h2><button aria-label="Cerrar selector" onclick={()=>picker.close()}><X size={18}/></button></div>
  <p>Elige un libro para abrir su asistente de lectura.</p>
  <input type="search" placeholder="Buscar un EPUB o PDF" aria-label="Elegir libro" bind:value={findBook}/>
  {#if choosing}
    {#each books.filter(b=>["epub","pdf"].includes(b.kind)&&normalize(title(b)+" "+author(b)).includes(normalize(findBook))) as b}
      <button onclick={()=>{picker.close();void run(()=>open(b,undefined,false,true))}}><Sparkles size={15}/>{title(b)} · {b.kind.toUpperCase()}</button>
    {:else}<p>No hay libros compatibles con la búsqueda.</p>{/each}
  {/if}
</dialog>

{#if prefs.mode==="hidden"}<button class="sideEdge" aria-label="Mostrar barra lateral" onpointerenter={()=>hovering=true} onclick={()=>keyboardRail=true}></button>{/if}
<aside
  class={{ rail: true, compact, transient, concealed:prefs.mode==="hidden" && !exposed, still:!prefs.motion }}
  data-display={prefs.mode}
  style:--wide={prefs.width+"px"} style:--symbol={prefs.size+"px"} style:--spacing={prefs.gap+"px"}
  onpointerenter={()=>hovering=true}
  onpointerleave={()=>{hovering=false;keyboardRail=false;hint=null}}
  onfocusin={e=>{if(e.target instanceof HTMLElement && e.target.matches(":focus-visible")) keyboardRail=true}}
  onfocusout={e=>{if(!rail.contains(e.relatedTarget as Node|null))keyboardRail=false}}
  oncontextmenu={e=>menu(e)}
  aria-label="Navegación principal"
  bind:this={rail}
>
  <button
    class="rail-brand"
    aria-expanded={!compact}
    aria-label={compact ? "Expandir barra lateral" : "Contraer barra lateral"}
    {@attach hintFor}
    onclick={() => collapse(!compact)}
  >
    <span class="rail-logo"><img src="/yachay.png" alt=""/></span><span class="rail-text">
      Yachay
    </span><span class="rail-fold"><ChevronLeft /></span>
  </button>
  {#if compact}
    <button
      class={{ "rail-find": true, selected: !!query }}
      aria-label="Buscar libros"
      aria-keyshortcuts="Control+k"
      {@attach hintFor}
      onclick={focusSearch}
    >
      <Search />
    </button>
  {/if}
  {#if !compact}{@render librarySearch()}{/if}
  <div class="rail-scroll" onscroll={syncHint}>
    <div class="rail-heading">General</div>
    <div class="rail-links">
      {#each order as id (id)}
        {#if id==="collections"}
          {@render collections()}
        {:else if id.startsWith("group:")}
          <div class="rail-heading">{titleOf(id)}</div>
        {:else if id.startsWith("line:")}
          <div class="rail-rule"></div>
        {:else if id.startsWith("pin:")}
          <button class={{selected:shelf===titleOf(id)}} aria-label={titleOf(id)} aria-current={shelf===titleOf(id)?"page":undefined}
            {@attach hintFor} onclick={()=>switchTo("collection",titleOf(id))} oncontextmenu={e=>menu(e,titleOf(id))}>
            <Pin/><span class="rail-text">{titleOf(id)}</span>
          </button>
        {:else}
          {@render link(moduleById[id])}
        {/if}
      {/each}
      <button aria-label="Más módulos" {@attach hintFor} onclick={openTools}>
        <Ellipsis/><span class="rail-text">Más módulos</span>
      </button>
    </div>
  </div>
  <div class="rail-utilities">
    <button
      class="rail-theme"
      title={compact ? undefined : dark ? "Tema claro" : "Tema oscuro"}
      aria-label={dark ? "Tema claro" : "Tema oscuro"}
      {@attach hintFor}
      onclick={() => setTheme(oppositeTheme(theme))}
    >
      {#if dark}<Sun />{:else}<Moon />{/if}
    </button>
    <button
      class={{ "rail-bottom": true, updateReady: $release?.available, selected: mode === "prefs" }}
      aria-label="Configuración"
      aria-current={mode === "prefs" ? "page" : undefined}
      {@attach hintFor}
      onclick={() => switchTo("prefs")}
    >
      <span class="rail-gear"><Settings /></span><span class="rail-text">
        Configuración
      </span>
    </button>
  </div>
  <button
    class={{ "rail-user": true, selected: mode === "profile" }}
    aria-current={mode === "profile" ? "page" : undefined}
    title={compact ? undefined : $config.name}
    aria-label={"Perfil · " + $config.name}
    {@attach hintFor}
    onclick={() => switchTo("profile")}
  >
    <span class="avatar">{initials($config.name)}</span><span class="rail-text">
      {$config.name}<small>Mi perfil</small>
    </span><ChevronRight />
  </button>
</aside>
{#if compact && hint}<div
    role="tooltip"
    class="rail-tip"
    style:left={hint.x + "px"}
    style:top={hint.y + "px"}
  >
    {hint.text}
  </div>{/if}
<BookSheet bind:this={sheet} {info} {books} {busy} {duration} {remove}
  read={b=>run(()=>open(b))} edit={modify} favorite={b=>run(()=>save({...b,fav:!b.fav}))}
  rate={(id,n)=>bulkUpdate([id],{rating:String(n)})}/>
<section
  tabindex="-1"
  aria-keyshortcuts="F6"
  aria-label={"Sección · "+(sections.find(s=>s.id===mode)?.label||shelf||(mode==="prefs"?"Configuración":"Perfil"))}
  bind:this={viewport} style:--wide={prefs.width+"px"}
  {@attach context}
  {@attach revealOnChange(() => [mode, shelf, layout])}
  class={{
    shelf: true,
    showroom:
      ["gallery", "cinema", "flow3d"].includes(layout) &&
      !["notebook", "stats", "history", "prefs", "profile", "smart", "home", "audio", "manga", "discover"].includes(mode),
  }}
>
  {#if mode === "discover"}
    <Discover session={discovery} {books} {info} read={(b)=>run(()=>open(b))}/>
  {:else if mode === "manga"}
    <MangaShelf books={shown} {info} read={b=>run(()=>open(b))} details={b=>sheet.show(b)}>
      {#snippet actions()}<ImportButton {busy} {run} complete={imported}/>{/snippet}
    </MangaShelf>
    {#if report}<div class="notice" role="status">{report.added} añadidos · {report.duplicates} duplicados · {report.skipped} omitidos<button aria-label="Cerrar resumen" onclick={()=>report=null}><X/></button></div>{/if}
  {:else if mode === "audio"}
    {#await import("./AudioShelf.svelte")}<p role="status">Cargando…</p>{:then Lazy}<Lazy.default/>{:catch}<p role="alert">No se pudo abrir la sección.</p>{/await}
  {:else if mode === "home"}
    {#key revision + ':' + $config.name}<Home bind:this={home} {books} {info} {busy} {duration} go={switchTo} show={b=>sheet.show(b)} read={b=>run(()=>open(b))}/>{/key}
  {:else if mode === "history"}
    {#await import("./History.svelte")}<p role="status">Cargando…</p>{:then Lazy}<Lazy.default {books} {info} {duration} open={(id) => {
      const b = books.find((item) => item.id === id);
      if (b) void run(() => open(b));
    }}/>{:catch}<p role="alert">No se pudo abrir la sección.</p>{/await}
  {:else if mode === "prefs" || mode === "profile"}
    {#key mode}<Dashboard
        profile={mode === "profile" && {
          count: books.length, time: duration(totalTime),
          notes: books.reduce((sum, book) => sum + (book.notes || 0), 0),
        }}
        openProfile={() => switchTo("profile")} {customize}
        {theme}
        {setTheme}
      />{/key}
  {:else if mode === "smart"}
    {#key revision}<SmartLibrary bind:this={smart} {books} {info} {busy} {indexing} edit={modify} read={(b) => run(() => open(b))} update={bulkUpdate}/>{/key}
  {:else if mode === "notebook"}
    {#key revision}{#await import("./Notebook.svelte")}<p role="status">Cargando…</p>{:then Lazy}<Lazy.default
      {books}
      {info}
      {busy}
      go={(id, m) => {
        const b = books.find((x) => x.id === id);
        if (b) void run(() => open(b, m, true));
      }}
    />{:catch}<p role="alert">No se pudo abrir la sección.</p>{/await}{/key}
  {:else if mode === "stats"}
    {#key revision}{#await import("./Stats.svelte")}<p role="status">Cargando…</p>{:then Lazy}<Lazy.default {books} {info} showHistory={() => switchTo("history")}
      items={books
        .filter((b) => b.total)
        .sort((a, b) => (b.seconds || 0) - (a.seconds || 0))
        .map((b) => ({
          id: b.id,
          title: title(b),
          cover: info[b.id]?.cover,
          seconds: b.seconds || 0,
        }))}
      count={books.length}
      notes={books.reduce((s, b) => s + (b.notes || 0), 0)}
      seconds={totalTime}
      {duration}
      open={(id) => {
        const b = books.find((b) => b.id === id);
        if (b) void run(() => open(b));
      }}
    />{:catch}<p role="alert">No se pudo abrir la sección.</p>{/await}{/key}
  {:else}
    <div class="heading libraryHeading">
      {#if compact && searching}
        <div class="librarySearch">{@render librarySearch()}</div>
      {:else}
        <h1><span title={sectionTitle}>{sectionTitle}</span></h1>
      {/if}
      <div class="searchDock">
        <header class="filters segmented" aria-label="Filtros de biblioteca">
          <button
            class={{
              clearAll: true,
              chosen: !query && !format && !progress && !category,
            }}
            aria-label={query || progress || category || format
              ? "Limpiar"
              : "Todos"}
            title="Limpiar búsqueda y filtros"
            onclick={reset}
          >
            <ListRestart aria-hidden="true" />
            <span>
              {query || progress || category || format ? "Limpiar" : "Todos"}
            </span>
          </button>
          <div class="filterField">
            <FileText aria-hidden="true" />
            <select
              aria-label="Formato"
              class={{ chosen: !!format }}
              title={format || "Formato"}
              bind:value={format}
            >
              <option value="">Formatos</option><option value="epub">
                EPUB
              </option><option value="pdf">PDF</option>
              {#each comics as code}<option value={code}>{code.toUpperCase()}</option>{/each}
            </select>
          </div>
          <div class="filterField">
            <BookOpen aria-hidden="true" />
            <select
              aria-label="Estado"
              class={{ chosen: !!progress }}
              title={progress || "Estado"}
              bind:value={progress}
            >
              <option value="">Estado</option><option>Sin abrir</option><option>
                En lectura
              </option><option>Última página o capítulo</option>
            </select>
          </div>
          <div class="filterField">
            <Tags aria-hidden="true" />
            <select
              aria-label="Categoría del filtro"
              class={{ chosen: !!category }}
              title={category || "Categoría del filtro"}
              bind:value={category}
            >
              <option value="">
                Categorías
              </option>{#each categories as c}<option>
                  {c}
                </option>{/each}
            </select>
          </div>
          <div class="filterField">
            <ArrowUpDown aria-hidden="true" />
            <select
              aria-label="Ordenar"
              class={{ chosen: sort !== "recent" }}
              title="Ordenar"
              bind:value={sort}
            >
              <option value="recent">Recientes</option><option value="new">
                Añadidos
              </option><option value="title">Título</option><option
                value="author"
              >
                Autor
              </option><option value="series">Saga y volumen</option><option
                value="progress"
              >
                Progreso
              </option>
            </select>
          </div>
        </header>
      </div>
      <div class="viewActions">
        {#if shelf}
          <button aria-label="Eliminar colección" title="Eliminar colección"
            disabled={busy || indexing} onclick={() => askDelete(shelf)}>
            <Trash2 />
          </button>
        {/if}
        <ViewPicker bind:layout />
        <ImportButton bind:this={importer} {busy} {run} complete={imported} />
      </div>
    </div>
    {#if report}<div class="notice" role="status">
        {report.added} añadidos · {report.duplicates} duplicados · {report.skipped}
        omitidos<button
          aria-label="Cerrar resumen"
          onclick={() => (report = null)}
        >
          <X />
        </button>
      </div>{/if}
    {#if indexing}<div class="cover-progress">
        <span>
          Preparando portadas · {covers.done} de {covers.total}
        </span><progress
          aria-label="Preparando portadas"
          max={Math.max(1, covers.total)}
          value={covers.done}
        ></progress>
      </div>{:else if pending}<button onclick={indexBooks}>
        Reintentar fichas pendientes ({pending})
      </button>{/if}
    {#if !editing && message}<p>{message}</p>{/if}
    {#if ["grid", "list"].includes(layout) && mode === "all" && !query && !format && !category && !progress && recent}
      <div
        class="readingCard"
        role="group"
        aria-roledescription="carrusel"
        aria-label="Continuar leyendo"
        {@attach recentWheel}
      >
        {#if recents.length > 1}
          <button class="recentArrow" disabled={busy} aria-label="Libro anterior"
            onkeydown={recentKey} onclick={() => moveRecent(-1)}>
            <ChevronLeft size={18} />
          </button>
        {/if}
        <button
          class="readingSlide" data-book={recent.id}
          style:--direction={recentDirection}
          disabled={busy}
          title={title(recent)}
          onkeydown={recentKey}
          onclick={() => run(() => open(recent))}
        >
          {#key recent.id}
            <span class="jacket">
              {#if info[recent.id]?.cover}
                <img {@attach picture(info[recent.id].cover)} alt="" />
              {:else}
                <BookOpen size={30} />
              {/if}
            </span>
            <span class="readingInfo" aria-live="polite" aria-atomic="true">
              <small>Continuar leyendo <em>{recent.kind.toUpperCase()}</em>
                {#if recents.length > 1}<span class="recentCount">{recentIndex + 1} / {recents.length}</span>{/if}
              </small>
              <strong>{title(recent)}</strong>
              {#if author(recent)}<span class="byline">{author(recent)}</span>{/if}
              <span class="readingPosition">
                {recent.kind === "epub" ? "Capítulo" : "Página"} {recent.pos + 1} de {recent.total}
                <b>{Math.round(ratio(recent) * 100)}%</b>
              </span>
              <progress aria-label="Progreso de lectura" max="1" value={ratio(recent)}></progress>
            </span>
          {/key}
          <span class="resumeAction"><BookOpen size={17} />Retomar</span>
        </button>
        {#if recents.length > 1}
          <button class="recentArrow" disabled={busy} aria-label="Libro siguiente"
            onkeydown={recentKey} onclick={() => moveRecent(1)}>
            <ChevronRight size={18} />
          </button>
        {/if}
      </div>
    {/if}
    {#if shown.length && ["gallery", "cinema", "flow3d"].includes(layout)}<Exhibit bind:this={exhibit}
        books={shown}
        {info}
        {busy}
        show={b=>sheet.show(b)}
        cinema={layout === "cinema"}
        flow3d={layout === "flow3d"}
        read={(b) => run(() => open(b))}
        edit={modify}
        {remove}
        favorite={(b) => run(() => save({ ...b, fav: !b.fav }))}
      />{:else}<div class={{ grid: true, rows: layout === "list", buffered: shown.length > 80 }}>
        {#each shown as b (b.id)}
          <ShelfCard id={b.id} lazy={shown.length > 80}>
            {#snippet children(ready)}
            <button
              class="cover"
              aria-label={"Abrir " + title(b)}
              style:background={["#27554f", "#934735", "#344969", "#75533f"][
                b.id % 4
              ]}
              disabled={busy}
              onclick={() => run(() => open(b))}
            >
              {#if ready}
              {#if info[b.id]?.cover}<img
                  loading="lazy"
                  {@attach picture(info[b.id].cover)}
                  alt={title(b)}
                />{:else}<small>{b.kind.toUpperCase()}</small><span>
                  {title(b)}
                </span><BookOpen />{/if}
              {/if}
            </button>
            {#if ready}
            <div class="metadata">
              <div class="bookLabel">
                {b.kind.toUpperCase()}
                {#if Number(info[b.id]?.rating) > 0}<span aria-label={"Valoración " + info[b.id].rating + " de 5"}>★ {info[b.id].rating}</span>{/if}
              </div>
              <button class="caption detail96" title={"Ver ficha de "+title(b)} onclick={()=>sheet.show(b)}>{title(b)}</button>
              <small class="byline">
                {[author(b), info[b.id]?.category].filter(Boolean).join(" · ") || "Autor desconocido"}
              </small>
              <progress aria-label="Progreso" value={ratio(b)} max="1"
              ></progress>
            </div>
            <div class="row">
              <span>{b.total ? Math.round(ratio(b) * 100) + "%" : "Sin abrir"}</span>
              <button
                aria-label="Favorito" aria-pressed={b.fav}
                disabled={busy}
                onclick={() => run(() => save({ ...b, fav: !b.fav }))}
              >
                <Heart fill={b.fav ? "currentColor" : "none"} />
              </button>
              <button
                aria-label="Editar ficha"
                title="Editar ficha y colecciones"
                disabled={busy}
                onclick={() => modify(b)}
              >
                <Pencil />
              </button>
              <button
                aria-label="Quitar de la biblioteca"
                disabled={busy}
                onclick={() => remove(b)}
              >
                <Trash2 />
              </button>
            </div>
            {:else}
              <div class="cardSpace"></div>
            {/if}
            {/snippet}
          </ShelfCard>
        {:else}<div class="empty">
            {#if mode === "fav"}<Heart size={40} />{:else}<BookOpen size={40} />{/if}
            <h2>
              {query || progress || category || format ? "Sin resultados"
                : shelf ? "Colección vacía"
                : mode === "fav" ? "Sin favoritos"
                : mode === "offline" ? "Sin libros descargados"
                : "Tu primera lectura"}
            </h2>
            {#if query || progress || category || format}
              <button onclick={reset}><ListRestart size={16}/> Limpiar filtros</button>
            {:else if mode === "offline"}
              Abre Editar ficha y pulsa Guardar sin conexión para llevar un libro contigo.
            {:else if mode === "fav"}
              Pulsa el corazón de un libro para encontrarlo aquí.
            {:else if shelf}
              Usa el lápiz de cada libro en Biblioteca para añadirlo a esta colección.
            {:else}
              Importa libros o una carpeta desde tu equipo o NAS.
            {/if}
          </div>{/each}
      </div>{/if}
  {/if}
</section>
<dialog
  class="confirmRemoval shelfRemoval"
  bind:this={deleteDialog}
  aria-labelledby="deleteShelfTitle"
  aria-describedby="deleteShelfDetails deleteShelfNotice"
  onclose={() => (deletingShelf = "")}
>
  <h2 id="deleteShelfTitle">¿Eliminar colección?</h2>
  <div id="deleteShelfDetails">
    <span class="folderIcon"><FolderOpen size={23} aria-hidden="true" /></span>
    <div>
      <strong>{deletingShelf}</strong>
      <small>{collectionSize === 1 ? "1 libro" : collectionSize + " libros"}</small>
    </div>
  </div>
  <p id="deleteShelfNotice">
    Solo se eliminará la colección. Tus libros, archivos y anotaciones se conservarán.
  </p>
  <div class="tools">
    <button onclick={() => deleteDialog.close()}>Cancelar</button>
    <button class="primary" disabled={busy || indexing} onclick={() => run(deleteCollection)}>
      <Trash2 size={16} aria-hidden="true" /> Eliminar
    </button>
  </div>
</dialog>
<dialog
  class="editorial folioForm" aria-labelledby="editHeading"
  bind:this={editor}
  onclose={() => {
    editing = null;
    adding = false;
    message = "";
  }}
>
  <header class="formHead">
    <Pencil size={19} />
    <h2 id="editHeading">Editar ficha</h2>
    <button aria-label="Cerrar editor" onclick={() => editor.close()}><X size={18}/></button>
  </header>
  <div class="formBody">
    <div class="fields">
      <div class="coverEdit">
        <div class="coverFrame">{#if edit.cover}<img src={edit.cover} alt="Portada" />{:else}<BookOpen
            size={60}
          />{/if}
        </div>
        <label class="coverUpload">
          Cambiar portada<input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onchange={(e) => choose(e.currentTarget.files?.[0])}
          />
        </label>
        {#if edit.cover}<button onclick={() => (edit.cover = "")}>
            Quitar portada
          </button>{/if}
      </div>
      <div class="bookBasics">
        <label>Título<input maxlength="500" bind:value={edit.title} /></label>
        <label>Autor<input maxlength="500" bind:value={edit.author} /></label>
        <label>
          Categoría<input
            maxlength="80"
            list="categories"
            bind:value={edit.category}
          />
        </label>
        <datalist id="categories">
          {#each categories as c}<option value={c}></option>{/each}
        </datalist>
      </div>
    </div>
    {#if editing}<Metadata bind:edit book={editing} />{/if}
    <h3>Colecciones</h3>
    <div class="checks">
      {#each shelves as name}<label>
          <input
            type="checkbox"
            checked={edit.collections?.includes(name)}
            onchange={(e) =>
              (edit.collections = e.currentTarget.checked
                ? [...(edit.collections || []), name]
                : edit.collections?.filter((n) => n !== name))}
          />{name}
        </label>{/each}
      {@render creator()}
    </div>
    <h3>Disponibilidad</h3>
    {#if editing}
      <div class="offlineActions">
        <HardDrive size={17} />
        {#if $copies[currentCopy]}
          <span>Sin conexión · {size($copies[currentCopy])}</span>
          <button
            disabled={$copying !== null}
            onclick={() => download(currentCopy, "save")}
          >
            Actualizar copia
          </button>
          <button
            disabled={$copying !== null}
            onclick={() => download(currentCopy, "remove")}
          >
            Quitar copia local
          </button>
        {:else}
          <button
            disabled={$copying !== null}
            onclick={() => download(currentCopy, "save")}
          >
            Guardar sin conexión
          </button>
        {/if}
      </div>
      <small role="status">
        {$copying === currentCopy
          ? "Preparando copia…"
          : downloadStatus ||
            "Los cambios de almacenamiento se aplican al instante."}
      </small>
    {/if}
  </div>
  <div class="formActions">
    {#if message}<small role="status">{message}</small>{/if}
    <button onclick={() => editor.close()}>Cancelar</button><button
      class="primary"
      disabled={busy || uploading || !edit.title.trim()}
      onclick={() => run(commit)}
    >
      Guardar ficha
    </button>
  </div>
</dialog>

<style>
  .downloadCount { font:600 11px/18px system-ui; min-width:18px; border-radius:10px; background:var(--ink);color:var(--bg);text-align:center }
  .rail-links button:has(.downloadCount) {position:relative}
  :global(.compact) .downloadCount {position:absolute;right:0;top:0}
  .offlineActions {
    display: flex;
    gap: 6px;
    align-items: center;
    flex-wrap: wrap;
    font-size: 13px;
  }
  .offlineActions button {
    font-size: 13px;
    background: var(--panel);
  }
  .cover-progress {
    margin: 15px 0;
    font-size: 14px;
  }
  .cover-progress progress {
    display: block;
    margin-top: 8px;
    height: 5px;
  }

  :global(main) > section.shelf.showroom {
    --shelf-inset: clamp(10px, 1.2vw, 22px);
    padding-bottom: 12px;
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
  .showroom > :global(*) {
    flex-shrink: 0;
  }
  .showroom > .heading.libraryHeading {
    padding-block: 10px;
  }
  .readingCard {
    position: relative;
    isolation: isolate;
    overflow: hidden;
    width: 100%;
    margin-block: 0 18px;
    display: flex;
    align-items: center;
    gap: clamp(8px, 1.5vw, 22px);
    padding: 0 clamp(10px, 1.5vw, 24px);
    text-align: left;
    color: var(--on-brand, #fffaf2);
    background:
      linear-gradient(100deg, var(--brand-base, #321f18), var(--brand, #492d22) 52%, var(--brand-mid, #38271eda) 78%, var(--brand-fade, #50403150)),
      url("/horizonte.svg") right center / 33% auto no-repeat, var(--brand-base, #321f18);
    border: 1px solid var(--brand-outline, #c69b6438);
    border-radius: 20px;
    box-shadow: 0 5px 18px #140f0910;
    container-type: inline-size;
  }
  .readingCard .readingSlide {
    flex: 1;
    min-width: 0;
    gap: clamp(16px, 2.5cqi, 38px);
    padding: 18px 6px;
    text-align: left;
    color: inherit;
    background: transparent;
  }
  .readingCard .recentArrow {
    flex: none;
    width: 34px;
    height: 34px;
    padding: 0;
    justify-content: center;
    border-radius: 50%;
    border: 1px solid #ffffff36;
    background: #ffffff0d;
    color: inherit;
    transition: background calc(150ms * var(--micro-time));
  }
  .readingCard .recentArrow:hover { background: #ffffff26; }
  .readingCard button:focus-visible { outline: 2px solid var(--brand-highlight, #f4d7ac); outline-offset: -3px; }
  .recentCount {
    font-size: 11px;
    letter-spacing: .03em;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    color: var(--on-brand, #eddcca);
  }
  .jacket {
    display: grid;
    place-items: center;
    background: var(--brand, #623d2c);
    color: var(--brand-highlight, #eed7ae);
    width: 84px;
    aspect-ratio: 2/3;
    flex: none;
    overflow: hidden;
    border-radius: 3px 7px 7px 3px;
    box-shadow: 2px 1px #efdfc4, 5px 6px 15px #03091c88;
    transform: rotate(-4deg);
    transition: transform calc(180ms * var(--micro-time)) ease;
  }
  .jacket img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    min-height: 0;
  }
  .readingInfo {
    display: grid;
    min-width: 0;
    flex: 1;
    gap: 4px;
  }
  .readingInfo small {
    display: flex;
    align-items: center;
    gap: 10px;
    font: 600 10px "Segoe UI";
    letter-spacing: .14em;
    text-transform: uppercase;
    color: var(--brand-highlight, #f4d7ac);
  }
  .readingInfo em {
    padding: 1px 5px;
    font: 600 10px "Segoe UI";
    letter-spacing: .06em;
    border: 1px solid #ffffff4d;
    border-radius: 4px;
    color: var(--on-brand, #e1eee5);
  }
  .readingInfo .byline, .readingInfo strong {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .readingInfo strong {
    font: 500 clamp(22px, 3cqi, 32px)/1.2 Georgia;
  }
  .readingInfo .byline {
    color: var(--on-brand, #eddcca);
    font-size: 14px;
  }
  .readingPosition, .readingInfo progress {
    width: min(100%, 460px);
  }
  .readingPosition {
    display: flex;
    justify-content: space-between;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    margin-top: 9px;
  }
  .readingPosition b { color: var(--brand-highlight, #f4d7ac); }
  .readingInfo progress {
    appearance: none;
    height: 4px;
    margin: 2px 0;
    border-radius: 8px;
    overflow: hidden;
  }
  .readingInfo progress::-webkit-progress-bar { background: #ffffff30; }
  .readingInfo progress::-webkit-progress-value { background: var(--brand-highlight, #f4d7ac); }
  .resumeAction {
    margin-left: auto;
    border-radius: 24px;
    display: flex;
    align-items: center;
    gap: 9px;
    color: var(--brand-base, #321f18);
    background: var(--on-brand, #f7ebd9);
    padding: 11px 18px;
    font: 600 14px "Segoe UI";
  }
  .readingSlide:hover .resumeAction { background: white; }
  @media (prefers-reduced-motion: no-preference) {
    .readingSlide:hover .jacket { transform: rotate(calc(-4deg + 4deg * var(--micro-amount))); }
  }
  @container (max-width: 600px) {
    .resumeAction { display: none; }
    .jacket { width: 70px; }
    .readingInfo small { gap: 6px; letter-spacing: .06em; }
  }
  @container (max-width: 455px) {
    .readingInfo em { display: none; }
  }
</style>
