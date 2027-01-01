<script lang="ts">
  import { backgrounded } from "./visibility";
  import {downloads as transferQueue} from "./downloads.svelte";
  import { startBookOpening, bookOrigin, canAnimateBook, type Origin } from "./bookOpening";
  import { animateTheme, uiMotion } from "./uiMotion";
  import ThemePicker from "./ThemePicker.svelte";
  import { paletteFor } from "./themes";
  import "./reader-bars.css";
  import "./stability.css";
  import {readObject} from "./recovery";
  import { rangeFill } from "./slider";
  import { watchLoading } from "./loading.svelte";
  import MangaReader from "./MangaReader.svelte";
  import { manga, series, inspectManga } from "./manga";
  import { monitor } from "./performance";
  onMount(monitor);
  import { cached, resolveCover, listCopies } from "./cache";
  let ready = false,
    rerun = false;
  import LoadingStatus from "./LoadingStatus.svelte";
  import {
    colors as palette,
    expanded,
    reload,
    review,
    message,
    working,
  } from "./workspace";
  onMount(() => {
    const check = () => {
      if (ready && !busy && !book && !indexing && !document.querySelector("dialog[open], .audio97, .journal textarea")) void review();
    };
    const updateList = () => {
      void loadLibrary().catch(reportLibraryError);
    };
    const applySynced = () => {
      if (book) return;
      const s=localStorage;
      setTheme(s.theme || "light");
      if (s.folioColors) palette.set(JSON.parse(s.folioColors));
      font=s.font||"Georgia"; leading=Number(s.leading)||1.7; width=Number(s.width)||700;
      margin=Number(s.readerMargin)||36; speed=Number(s.readerSpeed)||28; warmth=Number(s.warmth)||0;
      texture=s.stock||"plain"; strength=Number(s.stockStrength)||35; pace=Number(s.folioPace)||220;
      line=s.focusLine!=="false"; layout=s.epubMode||"scroll"; flow=s.flow==="true"; pairMode=s.pdfPair==="true";
      preferences.epub=pagePreferences("epub"); preferences.pdf=pagePreferences("pdf");
    };
    window.addEventListener("folio-preferences",applySynced);
    window.addEventListener("folio-refresh", updateList);
    void reload()
      .then(() => {
        if (ready && !book && !backgrounded()) void review();
      })
      .catch((e) => message.set(String(e)));
    let timer = 0;
    function schedule() {
      clearInterval(timer);
      if (backgrounded()) return;
      timer = window.setInterval(check, 60000);
    }
    function resume() {
      schedule();
      if (!backgrounded() && ready && !book) {
        if (!indexing) void indexBooks();
        check();
      }
    }
    document.addEventListener("yachay-visibility", resume);
    schedule();
    return () => {
      clearInterval(timer);
      document.removeEventListener("yachay-visibility", resume);
      window.removeEventListener("folio-preferences",applySynced);
      window.removeEventListener("folio-refresh", updateList);
    };
  });
  let squareFrame = $state(false);
  onMount(() => {
    let generation = 0;
    async function checkFrame() {
      const ticket = ++generation;
      try {
        const square = await invoke<boolean>("square_frame");
        if (ticket === generation) squareFrame = !!square;
      } catch {
        /* Keep the previous shape while the window is closing. */
      }
    }
    window.addEventListener("resize", checkFrame);
    void checkFrame();
    return () => window.removeEventListener("resize", checkFrame);
  });
  import "./advanced.css";
  import {
    animatePage,
    pagePreferences,
    pageIntensity,
    loadFonts,
    importFont,
    deleteFont,
    type FontChoice,
  } from "./advanced";
  import { Pause, Play } from "lucide-svelte";
  import { effects, preferences } from "./pageMotion.svelte";
  let customFonts = $state<FontChoice[]>([]),
    fontMessage = $state(""),
    importing = $state(false);
  let auto = $state(false),
    speed = $state(Number(localStorage.readerSpeed) || 28),
    warmth = $state(Number(localStorage.warmth) || 0),
    margin = $state(Number(localStorage.readerMargin) || 36);
  let animation: {cancel: () => void} | undefined;
  let pairMode = $state(localStorage.pdfPair === "true");

  let pairSlots: HTMLElement[] = [];
  $effect(() => {
    localStorage.readerSpeed = speed;
    localStorage.warmth = warmth;
    localStorage.readerMargin = margin;
    for (const format of ["epub", "pdf"] as const) {
      localStorage.setItem(format + "PageEffect", preferences[format].effect);
      localStorage.setItem(format + "PageIntensity", String(preferences[format].intensity));
      localStorage.setItem(format + "PageDuration", String(preferences[format].duration));
    }
  });
  let fontsReady: Promise<void> | undefined;
  function readerFonts() {
    return fontsReady ??= loadFonts()
      .then((loaded) => {
        customFonts = loaded;
        reflow();
      })
      .catch(() => {
        fontsReady = undefined;
        fontMessage = "No se pudieron recuperar las fuentes locales.";
      });
  }
  onMount(() => {
    const pause = () => {
      auto = false;
      flushScroll();
      if (backgrounded()) {
        animation?.cancel();
        buffer.trimNeighbors();
        text?.trim();
      }
    };
    const trim = () => { buffer.trimNeighbors(); text?.trim(); };
    window.addEventListener("yachay-budget",trim);
    window.addEventListener("pagehide", flushScroll);
    window.addEventListener("blur", pause);
    document.addEventListener("yachay-visibility", pause);
    return () => {
      window.removeEventListener("yachay-budget",trim);
      window.removeEventListener("pagehide", flushScroll);
      window.removeEventListener("blur", pause);
      document.removeEventListener("yachay-visibility", pause);
    };
  });
  async function addTypeface(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (!file) return;
    importing = true;
    fontMessage = "";
    try {
      const face = await importFont(file);
      customFonts = [...customFonts, face];
      font = face.family;
      fontMessage = "Fuente guardada en este perfil.";
    } catch (e) {
      fontMessage =
        e instanceof Error ? e.message : "No se pudo cargar la fuente.";
    } finally {
      importing = false;
      input.value = "";
    }
  }
  async function discardTypeface() {
    const family = font;
    try {
      await deleteFont(family);
      customFonts = customFonts.filter((x) => x.family !== family);
      font = "Georgia";
      fontMessage = "Fuente retirada.";
    } catch {
      fontMessage = "No se pudo retirar la fuente.";
    }
  }
  function playScroll() {
    panel = "";
    draft = null;
    if (pdf && !flow && view.scrollHeight <= view.clientHeight) mode("fit");
    auto = true;
  }
  $effect(() => {
    if (!auto) return;
    if (!book || panel || draft || paged || pair) {
      auto = false;
      return;
    }
    let last = performance.now(),
      fraction = 0,
      frame = 0;
    function advance(now: number) {
      if (!auto || !book || !view) return;
      const dt = Math.min(90, now - last);
      last = now;
      if (!busy) {
        fraction += (speed * dt) / 1000;
        const move = Math.floor(fraction);
        fraction -= move;
        if (view.scrollHeight - view.clientHeight - view.scrollTop <= 1) {
          if (
            strip ||
            book.pos + 1 >= book.total ||
            (pdf && view.scrollHeight <= view.clientHeight)
          ) {
            auto = false;
            return;
          }
          void run(async () => {
            await display(book!.pos + 1);
            setScroll(0);
          });
        } else if (move) view.scrollTop += move;
      }
      frame = requestAnimationFrame(advance);
    }
    frame = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(frame);
  });
  const buffer = new PageBuffer();

  import WindowBar from "./WindowBar.svelte";
  import Intelligence from "./Intelligence.svelte";
  import { Sparkles } from "lucide-svelte";
  import type {Turn} from "./intelligence";
  let conversation = $state<Turn[]>([]);
  let explain = $state<Mark | null>(null);
  import ReaderTools from "./ReaderTools.svelte";
  import { speech } from "./access";
  import { AudioLines, Clock3, Minus } from "lucide-svelte";
  const panelTitles: Record<string, string> = {
    intelligence: "Yachay Intelligence", toc: "Índice", thumbs: "Páginas", access: "Herramientas",
    options: "Lectura", studio: "Papel y lectura", theme: "Apariencia",
    search: "Buscar en el libro", marks: "Mis anotaciones", style: "Tipografía",
  };
  let chosenText = $state("");
  function toolsPanel(text = "") {
    chosenText = text;
    panel = panel === "access" ? "" : "access";
    draft = null;
  }
  function spokenText() {
    if (!book) return "";
    const node = rootAt(book.pos);
    return pdf
      ? [...node.querySelectorAll(".textLayer span")]
          .map((x) => x.textContent)
          .join(" ")
      : node.innerText;
  }
  import Bookshelf from "./Bookshelf.svelte";
  import { invoke } from "@tauri-apps/api/core";
  import {
    Library,
    Settings2,
    Fullscreen,
    Images,
    Download,
    NotebookPen,
    Pencil,
    Bookmark,
    Palette,
    X,
    List,
    SlidersHorizontal,
    Maximize2,
    Minimize2,
    Heart,
    Plus,
    Search,
    BookOpen,
    ArrowLeft,
    ChevronLeft,
    ChevronRight,
    Trash2,
    Sun,
    Moon,
  } from "lucide-svelte";
  import { tick, onMount } from "svelte";
  import type { epub } from "./epub";
  import type { PDFDocumentProxy } from "pdfjs-dist";
  import { inspect, outline, type Info, type Entry } from "./catalog";
  let info = $state<Record<number, Info>>({}),
    covers = $state({ done: 0, total: 0 }),
    indexing = $state(false),
    pending = $state(0);
  let entries = $state<Entry[]>([]),
    panel = $state(""),
    focus = $state(false);
  let font = $state(localStorage.font || "Georgia"),
    leading = $state(Number(localStorage.leading) || 1.7),
    width = $state(Number(localStorage.width) || 700);
  let current = $derived(
    entries.filter((e) => e.pos <= (book?.pos ?? 0)).at(-1)?.label,
  );
  $effect(() => {
    localStorage.font = font;
    localStorage.leading = leading;
    localStorage.width = width;
  });
  async function indexBooks() {
    if (indexing) {
      rerun = true;
      return;
    }
    if (!ready || book || backgrounded()) return;
    const queue = books.filter((b) => !info[b.id]?.indexed8);
    if (!queue.length) return;
    covers = { done: 0, total: queue.length };
    indexing = true;
    pending = 0;
    try {
      for (const b of queue) {
        if (book || backgrounded()) break;
        await new Promise<void>((done) =>
          window.requestIdleCallback(() => done(), { timeout: 250 }),
        );
        if (book || backgrounded()) break;
        if (info[b.id]?.indexed8) continue;
        try {
          const scanned = manga(b.kind) ? await inspectManga(b.id,b.title) : await inspect(b.id, b.kind);
          if (info[b.id]?.indexed8) continue;
          const details = { ...scanned, ...info[b.id], indexed8: true };
          details.cover = await resolveCover(details.cover);
          await invoke("catalog", { id: b.id, data: JSON.stringify(details) });
          info[b.id] = cached(b.id, details);
        } catch {
          pending++;
        } finally {
          covers.done++;
        }
      }
    } finally {
      indexing = false;
      if (rerun) {
        rerun = false;
        void indexBooks();
      }
    }
  }
  type Book = {
    id: number;
    title: string;
    kind: string;
    pos: number;
    total: number;
    fav: boolean;
  };
  let books = $state<Book[]>([]),
    book = $state<Book | null>(null),
    busy = $state(false),
    error = $state("");
  let pdf = $state.raw<PDFDocumentProxy>(),
    text = $state.raw<Awaited<ReturnType<typeof epub>>>(),
    view = $state<HTMLElement>()!,
    zoom = $state(1);
  const pageMotion = $derived(pdf ? preferences.pdf : preferences.epub);
  let removing = $state<Book | null>(null);
  let confirmation: HTMLDialogElement;
  async function run(action: () => Promise<void>) {
    if (busy) return;
    busy = true;
    error = "";
    const retrying = action === retry;
    retry = undefined;
    try {
      await action();
    } catch (e) {
      if (retrying && !retry) retry = action;
      error = String(e);
    } finally {
      busy = false;
    }
  }
  async function refresh() {
    books = await invoke<Book[]>("library");
  }
  let retry = $state<(() => Promise<void>) | undefined>();
  async function retryLibrary(){try{await loadLibrary()}catch(e){reportLibraryError(e)}}
  function reportLibraryError(e:unknown){
    error="No se pudo actualizar la biblioteca. "+String(e);
    retry=retryLibrary;
  }
  async function loadLibrary(){
    const [rows,cache]=await Promise.all([invoke<Book[]>("library"),invoke<Record<string,string>>("details")]);
    const next:Record<number,Info>={};
    let invalid=0;
    for(const [id,json] of Object.entries(cache)){
      try{
        const entry=JSON.parse(json);
        if(!entry||typeof entry!=="object"||Array.isArray(entry)||
          ["artist","genres","publication","title","cover","author","category","summary","series","volume","year","language","publisher","isbn"].some(k=>entry[k]!=null&&typeof entry[k]!=="string")||
          (entry.collections!=null&&(!Array.isArray(entry.collections)||entry.collections.some((n:unknown)=>typeof n!=="string"))))throw Error();
        next[+id]=entry;
      }catch{
        // Skip background indexing of damaged records to preserve the original metadata.
        next[+id]={indexed8:true,title:"",author:"",cover:""};
        invalid++;
      }
    }
    info=next;
    books=rows;
    if(invalid)error="Fichas que no se pudieron cargar: "+invalid+". Se conservan los datos originales.";
    if(!ready){ready=true;if(!backgrounded())void review()}
    if(!book)void indexBooks();
  }
  onMount(()=>{void run(retryLibrary)});
  async function save(b: Book) {
    await invoke("update", { ...b });
    await refresh();
  }
  let snippet = $state("");
  function clear() {
    flushScroll();
    snippet = "";
    strip?.stop();
    pairSlots = [];
    strip = undefined;
    clearTimeout(saveTimer);
    view?.querySelectorAll("img").forEach((i) => URL.revokeObjectURL(i.src));
    view?.replaceChildren();
    draft = null;
    CSS.highlights.clear();
  }
  async function display(pos: number) {
    if (!book) return;
    pos = Math.max(0, Math.min(book.total - 1, pos));
    if (pos !== book.pos) hideControls();
    await tick();
    if (!book) return;
    if (pdf && flow) clear();
    if (pdf) {
      renderedWidth = view.clientWidth;
      renderedHeight = view.clientHeight;
      const style = getComputedStyle(view);
      const width = Math.max(
        1,
        renderedWidth -
          parseFloat(style.paddingLeft) -
          parseFloat(style.paddingRight),
      );
      const height = Math.max(
        1,
        renderedHeight -
          parseFloat(style.paddingTop) -
          parseFloat(style.paddingBottom),
      );
      if (flow) {
        buffer.reset();
        strip = await continuousPages(pdf, view, pos, width * zoom, repaint);
      } else {
        const column = pair ? (width - parseFloat(style.columnGap)) / 2 : width;
        const sheets = await buffer.render(
          pdf, pos, column * zoom, fitWidth ? Infinity : height * zoom,
          pair ? 2 : 1,
        );
        clear();
        if (pair) {
          pairSlots = sheets.map((sheet, i) => {
            const slot = document.createElement("div");
            slot.className = "slot";
            slot.dataset.index = String(pos + i);
            slot.append(sheet);
            return slot;
          });
          view.append(...pairSlots);
        } else {
          view.append(...sheets);
        }
      }
    } else {
      const body = document.createElement("div");
      body.className = "prose";
      const source = text;
      if (!source) return;
      source.cancel();
      await source.render(pos, body);
      if (text !== source || !book) {
        body.querySelectorAll<HTMLImageElement>("img[src]").forEach(img => URL.revokeObjectURL(img.src));
        return;
      }
      lengths = source.times(pos, body);
      source.predict(pos);
      const heading = body.querySelector("h1,h2")?.textContent?.trim();
      if (heading && entries[pos]?.label === "Capítulo " + (pos + 1)) entries[pos].label = heading;
      clear();
      view.append(body);
      if (paged)
        await Promise.all(
          [...body.querySelectorAll("img")].map((i) =>
            i.decode().catch(() => {}),
          ),
        );
    }
    if (!book) return;
    view.scrollLeft = 0;
    book.pos = pos;
    setScroll(Number(localStorage.getItem(scrollKey(pos)) || 0));

    scrollFraction();
    repaint();
    // The library is refreshed on return to the shelf.
    await invoke("update", { ...book });
  }
  let fromNotebook = $state(false);
  let library = $state<Bookshelf>();
  let returnState: ReturnType<Bookshelf["snapshot"]> | undefined;
  let origin: Origin | undefined;
  let opening: ReturnType<typeof startBookOpening>;
  const nextManga=$derived.by(()=>{
    if(!book||!manga(book.kind))return;
    const id=book.id;
    const items=series(books,info).find(g=>g.items.some(b=>b.id===id))?.items;
    return items?.[items.findIndex(b=>b.id===id)+1];
  });
  function startManga(b:Book){
    countTime();
    book={...b,title:info[b.id]?.title||b.title};
    clockStart=document.hasFocus()&&!backgrounded()?performance.now():0;
    void invoke("reading_time",{id:b.id,seconds:0}).catch(e=>error=String(e));
  }
  async function open(b: Book, target?: Mark | Hit, notebook = false, intelligence = false) {
    opening?.cancel();
    if(manga(b.kind)){
      origin=undefined;
      returnState=library?.snapshot();
      fromNotebook=notebook;
      startManga(b);
      return;
    }
    origin = target || notebook ? undefined : bookOrigin(b.id);
    const state = library?.snapshot();
    returnState = origin || state?.mode === "discover" ? state : undefined;
    opening = origin && startBookOpening(origin, info[b.id]?.title || b.title, () => {
      opening = undefined;
    });
    try{
      await openDocument({...b},target,notebook);
      if(intelligence && book?.id===b.id){explain=null;panel="intelligence"}
      if (book?.id === b.id) opening?.reveal?.();
      else opening?.cancel();
    }catch(e){
      disposeReader();
      origin = returnState = undefined;
      retry=()=>open(b,target,notebook,intelligence);
      throw new Error("No se pudo abrir «"+(info[b.id]?.title||b.title)+"». "+String(e));
    }
  }
  async function openDocument(b:Book,target?:Mark|Hit,notebook=false){
    wheelTime = -Infinity;
    controlsIdle = true;
    fromNotebook = notebook || !!target;

    marks=[];
    for(const raw of await invoke<string[]>("marks",{id:b.id})){
      try{
        const m=JSON.parse(raw);
        if(typeof m?.uid!=="string"||typeof m.note!=="string"||typeof m.quote!=="string"||!Number.isInteger(m.pos))throw Error();
        marks.push(m);
      }catch{error="Hay anotaciones que no se pudieron leer. Se conservan en la biblioteca."}
    }
    zoom = b.kind === "pdf" ? 1 : Number(localStorage.scale) || 1;
    entries = [];
    if (b.kind === "pdf") {
      fitWidth = false;
      const { openPdf } = await import("./pdfRuntime");
      pdf = await openPdf(b.id, (message) => {
        if (book?.id !== b.id) return;
        const position = book.pos;
        disposeReader();
        retry = () => open({...b,pos:position});
        error = message;
      });
      b.total = pdf.numPages;
      entries = await outline(pdf).catch(() => []);
    } else {
      const { epub } = await import("./epub");
      await readerFonts();
      text = await epub(b.id);
      entries = await text.contents();
      b.total = text.chapters.length;
    }
    opening?.coverReader?.();
    book = { ...b, title: info[b.id]?.title || b.title };
    await display(target?.pos ?? b.pos);
    if (text && !target && $expanded && book) {
      const spot = await invoke<number|null>("epub_spot",{id:b.id,pos:book.pos,fraction:null}).catch(()=>null);
      if (spot !== null && book?.id===b.id) {
        setScroll(paged ? Math.round(spot*(spreads-1)) : spot*Math.max(0,view.scrollHeight-view.clientHeight));
        scrollFraction();
      }
    }
    if (target) reveal(target);
    void invoke("reading_time", { id: b.id, seconds: 0 }).catch(
      (e) => (error = String(e)),
    );
    clockStart =
      document.hasFocus() && !backgrounded() ? performance.now() : 0;
  }
  // Keep the latest position per chapter even if navigation follows a scroll.
  const pendingScroll = new Map<string, string>();
  let scrollTimer = 0;
  function flushScroll() {
    clearTimeout(scrollTimer);
    scrollTimer = 0;
    for (const [key, value] of pendingScroll) localStorage.setItem(key, value);
    pendingScroll.clear();
  }
  function remember() {
    flushScroll();
    if (book && view && !busy)
      localStorage.setItem(
        scrollKey(book.pos),
        String(paged ? spread : localScroll()),
      );
  }
  let clockStart = 0;
  function countTime() {
    const now = performance.now();
    if (book && clockStart) {
      const seconds = Math.min(60, Math.floor((now - clockStart) / 1000));
      if (seconds > 0) {
        const id = book.id;
        void invoke("reading_time", { id, seconds })
          .catch((e) => (error = String(e)));
      }
    }
    clockStart = book && document.hasFocus() && !backgrounded() ? now : 0;
  }
  onMount(() => {
    let interval = 0;
    function updateClock() {
      countTime();
      clearInterval(interval);
      if (!backgrounded() && document.hasFocus()) interval = window.setInterval(countTime, 15000);
    }
    updateClock();
    window.addEventListener("blur", updateClock);
    window.addEventListener("focus", updateClock);
    document.addEventListener("yachay-visibility", updateClock);
    return () => {
      clearInterval(interval);
      window.removeEventListener("blur", updateClock);
      window.removeEventListener("focus", updateClock);
      document.removeEventListener("yachay-visibility", updateClock);
    };
  });
  let closing = false;
  function close() {
    if (closing || !book) return;
    closing = true;
    const destination = origin;
    const title = book.title;
    const state = returnState;
    origin = returnState = undefined;
    const restore = async () => {
      try {
        const refreshed = leaveReader();
        // Recent sorting and the progress filter can move the destination on close.
        if (destination && canAnimateBook(true)) {
          await Promise.race([refreshed, new Promise(resolve => setTimeout(resolve, 90))]);
        }
        await tick();
        if (state) await library?.restore(state);
        if (destination && !book) {
          opening = startBookOpening(destination, title, () => { opening = undefined; }, true);
        }
      } finally {
        closing = false;
      }
    };
    // Fade the last rendered page into the closing jacket without retaining PDF canvases.
    if (destination && canAnimateBook(true) && document.startViewTransition) {
      const transition = document.startViewTransition(restore);
      void transition.ready.catch(() => {});
    } else void restore();
  }
  function leaveReader() {
    animation?.cancel();
    auto = false;
    void speech("stop").catch(() => {});
    if (full) void fullscreen();
    exported = "";
    const refreshed = (strip && book ? save(book) : refresh()).catch(reportLibraryError);
    if ($expanded && book && text && view) {
      scrollFraction();
      void invoke("epub_spot",{id:book.id,pos:book.pos,fraction:paged?spread/Math.max(1,spreads-1):fraction})
        .catch(e=>message.set(String(e)));
    }
    countTime();
    clockStart = 0;
    remember();
    disposeReader();
    void indexBooks();
    setTimeout(() => {
      if (ready && !book && !backgrounded()) void review();
    }, 500);
    error = "";
    retry=undefined;
    return refreshed;
  }
  function disposeReader(){
    conversation=[]; explain=null;
    opening?.cancel();
    opening = undefined;
    clear();
    generation++;
    results = [];
    term = "";
    status = "";
    searching = false;
    marks = [];
    buffer.reset();
    void pdf?.destroy().catch(()=>{});
    pdf = undefined;
    text?.cancel();
    lengths = [];
    immersive = false;
    text = undefined;
    panel = "";
    focus = false;
    book = null;
    entries=[];
  }
  let wheelDelta = 0,
    wheelTime = -Infinity,
    wheelTurned = false;
  function readerWheel(event: WheelEvent) {
    auto = false;
    if (
      flowOrScroll() ||
      !book ||
      draft ||
      event.defaultPrevented ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey ||
      !event.deltaY ||
      Math.abs(event.deltaX) >= Math.abs(event.deltaY)
    )
      return;

    const direction = Math.sign(event.deltaY);
    // Group momentum events into one turn, but allow an immediate reversal.
    if (event.timeStamp - wheelTime > 150 || wheelDelta * direction < 0) {
      wheelDelta = 0;
      wheelTurned = false;
    }
    wheelTime = event.timeStamp;
    if (busy || wheelTurned) {
      event.preventDefault();
      return;
    }

    const remaining =
      direction > 0
        ? view.scrollHeight - view.clientHeight - view.scrollTop
        : view.scrollTop;
    if (pdf && remaining > 1) {
      wheelDelta = 0;
      return;
    }

    event.preventDefault();
    const unit =
      event.deltaMode === WheelEvent.DOM_DELTA_LINE
        ? 40
        : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
          ? view.clientHeight
          : 1;
    wheelDelta += event.deltaY * unit;
    if (Math.abs(wheelDelta) < 24) return;
    wheelTurned = true;
    step(direction, "wheel");
  }
  function step(
    n: number,
    source: "relative" | "direct" | "wheel" = "relative",
  ) {
    const direct = source === "direct";
    if (!book || busy) return;
    auto = false;
    const within =
      !direct && paged && n && spread + n >= 0 && spread + n < spreads;
    let next = book.pos + n;
    if (pair && !direct && n)
      next = n < 0 ? Math.max(0, book.pos - 2) : book.pos + 2;
    if (!within && (next < 0 || next >= book.total)) return;
    animation?.cancel();
    if (n) hideControls();
    remember();
    void run(async () => {
      if (!book) return;
      const animate = n && !direct && !flowOrScroll();
      const sheet = animate && pageMotion.effect === "curl" ? captureLeaf(view, n, pdf ? pair : layout === "double") : undefined;
      animation = sheet;
      try {
        if (within) {
          turn(spread + n);
          localStorage.setItem(scrollKey(book.pos), String(spread));
        } else {
          await display(next);
          if (pdf && source === "wheel") {
            setScroll(n < 0 ? view.scrollHeight : 0);
          } else if (paged && !direct && n) {
            turn(n < 0 ? spreads - 1 : 0);
            localStorage.setItem(scrollKey(book.pos), String(spread));
          } else if ((strip || pair) && n) setScroll(0);
        }
        await tick();
        if (sheet) sheet.play(pageMotion.duration, pageMotion.intensity);
        else if (animate) animation = animatePage(view, n, pageMotion.effect, pageMotion.duration, pageMotion.intensity);
      } catch (err) {
        sheet?.cancel();
        retry=()=>display(next);
        throw err;
      }
    });
  }
  function flowOrScroll() {
    return pdf ? flow : !paged;
  }
  function resize(f: number) {
    zoom = Math.min(3, Math.max(0.6, zoom * f));
    if (pdf) {
      step(0);
    } else {
      localStorage.scale = zoom;
      reflow();
    }
  }
  import {
    colors,
    selected,
    locate,
    paint,
    hits,
    type Hit,
    type Mark,
  } from "./reading";
  let marks = $state<Mark[]>([]),
    draft = $state<Mark | null>(null),
    results = $state<Hit[]>([]),
    term = $state(""),
    searching = $state(false),
    status = $state(""),
    generation = 0;
  let theme = $state(localStorage.theme || "light");
  const scheme = $derived(paletteFor(theme));
  const dark = $derived(scheme?.dark ?? (theme === "dark" || theme === "amoled"));
  let themeRevision = 0;
  function chooseTheme(value: string) {
    const revision = ++themeRevision;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    if (theme === value || uiMotion.themes.effect === "none" || reduced.matches || !document.startViewTransition) {
      setTheme(value);
      return;
    }
    animateTheme(async () => {
      if (revision !== themeRevision) return;
      setTheme(value);
      await tick();
    });
  }
  function setTheme(value: string) {
    themeRevision++;
    theme = value;
    localStorage.theme = value;
  }
  function toggle(name: string) {
    panel = panel === name ? "" : name;
    draft = null;
  }
  function newMark() {
    exported = "";
    return {
      uid: crypto.randomUUID(),
      pos: book!.pos,
      start: 0,
      quote: "",
      note: "",
      color: 0,
      scroll: paged ? spread : localScroll(),
    };
  }
  function capture() {
    if (!book || busy || panel) return;
    translation = "";
    const slot = getSelection()?.anchorNode?.parentElement?.closest(
      ".slot",
    ) as HTMLElement | null;
    const s = selected(slot || view);
    draft = s
      ? { ...newMark(), pos: Number(slot?.dataset.index ?? book.pos), ...s }
      : null;
  }
  function repaint() {
    if (strip || pair) {
      colors.forEach((_, i) => {
        const ranges = marks
          .filter(
            (m) =>
              m.color === i &&
              m.quote &&
              (strip?.slots[m.pos]?.firstChild ||
                pairSlots.some((s) => Number(s.dataset.index) === m.pos)),
          )
          .map((m) => locate(rootAt(m.pos), m.start, m.quote))
          .filter((r): r is Range => !!r);
        CSS.highlights.set("ink" + i, new Highlight(...ranges));
      });
      return;
    }
    if (book)
      paint(
        view,
        marks.filter((m) => m.pos === book!.pos),
      );
  }
  async function persist(m: Mark, remove = false) {
    if (!book) return;
    await invoke("mark", {
      id: book.id,
      uid: m.uid,
      body: remove ? null : JSON.stringify(m),
    });
    marks = marks.filter((x) => x.uid !== m.uid);
    if (!remove) marks.push(m);
    marks.sort((a, b) => a.pos - b.pos || a.start - b.start);
    draft = null;
    getSelection()?.removeAllRanges();
    repaint();
  }
  function jump(item: Hit | Mark) {
    remember();
    panel = "";
    draft = null;
    void run(async () => {
      await display(item.pos);
      reveal(item);
    });
  }
  function reveal(item: Hit | Mark) {
    const range = locate(rootAt(item.pos), item.start, item.quote);
    if (range) {
      CSS.highlights.set("found", new Highlight(range));
      const rect = range.getBoundingClientRect();
      if (paged) {
        turn(
          Math.floor(
            (rect.left - view.getBoundingClientRect().left + view.scrollLeft) /
              view.clientWidth,
          ),
        );
        return;
      }
      view.scrollBy({
        top:
          rect.top -
          view.getBoundingClientRect().top -
          view.clientHeight * 0.35,
        left:
          rect.left < 0 || rect.right > view.clientWidth
            ? rect.left - view.clientWidth * 0.25
            : 0,
      });
    } else if ("scroll" in item) setScroll(item.scroll);
    else snippet = (item.ocr ? "OCR · " : "Fragmento · ") + item.quote;
  }
  async function searchBook() {
    if (!book || !term.trim()) return;
    const token = ++generation,
      needle = term,
      doc = pdf,
      source = text,
      total = book.total;
    searching = true;
    results = [];
    status = "";
    try {
      for (let pos = 0; pos < total && token === generation; pos++) {
        let raw = "";
        if (doc) {
          const page = await doc.getPage(pos + 1);
          raw = (await page.getTextContent()).items
            .map((x) => ("str" in x ? x.str : ""))
            .join("");
        } else if (source) {
          const el = document.createElement("div");
          await source.render(pos, el, false);
          raw = el.textContent || "";
        }
        if (token !== generation) return;
        results.push(...hits(raw, needle, pos, 200 - results.length));
        status = "Buscando · " + (pos + 1) + " / " + total;
        if (results.length >= 200) break;
        if (pos % 4 === 0)
          await new Promise((resolve) => setTimeout(resolve, 0));
      }
      if (token === generation)
        status =
          results.length === 200
            ? "Primeras 200 coincidencias"
            : results.length + " coincidencias";
    } catch (e) {
      if (token === generation) status = String(e);
    } finally {
      if (token === generation) searching = false;
    }
  }
  import { PageBuffer, continuousPages, thumbnail } from "./pages";
  let layout = $state(localStorage.epubMode || "scroll"),
    flow = $state(localStorage.flow === "true"),
    fitWidth = $state(false),
    full = $state(false);
  let pair = $derived(!!pdf && !flow && pairMode);
  let paged = $derived(!pdf && layout !== "scroll"),
    spread = $state(0),
    spreads = $state(1);
  let pairSlotsVisible = $derived(
    pair && book && book.pos + 1 < book.total ? 2 : 1,
  );
  let strip: Awaited<ReturnType<typeof continuousPages>> | undefined;
  let resizeTimer: number,
    saveTimer: number,
    translation = $state(""),
    translating = $state(false),
    exported = $state(""),
    shortcutError = $state("");
  const defaults = {
    next: "ArrowRight",
    prev: "ArrowLeft",
    search: "Ctrl+f",
    full: "F11",
    bookmark: "Ctrl+b",
  };
  type Action = keyof typeof defaults;
  let keys = $state<typeof defaults>(
    readObject(localStorage.readerKeys,defaults,v=>!!v&&v.length<50&&!["Tab","F6","Escape"].includes(v)),
  );
  const actions: Record<Action, string> = {
    next: "Avanzar",
    prev: "Retroceder",
    search: "Buscar",
    full: "Pantalla completa",
    bookmark: "Marcador",
  };
  function combo(e: KeyboardEvent) {
    return (
      (e.ctrlKey ? "Ctrl+" : "") +
      (e.altKey ? "Alt+" : "") +
      (e.shiftKey ? "Shift+" : "") +
      (e.key.length === 1 ? e.key.toLowerCase() : e.key)
    );
  }
  function assign(action: Action, e: KeyboardEvent) {
    if (["Tab", "F6", "Shift", "Alt", "Control", "Meta", "Escape"].includes(e.key))
      return;
    e.preventDefault();
    e.stopPropagation();
    const key = combo(e);
    if (Object.entries(keys).some(([a, v]) => v === key && a !== action)) {
      shortcutError = "Este atajo ya está asignado";
      return;
    }
    shortcutError = "";
    keys[action] = key;
    localStorage.readerKeys = JSON.stringify(keys);
  }
  async function fullscreen() {
    try {
      await invoke("fullscreen", { enabled: !full });
      full = !full;
      panel = "";
    } catch (e) {
      error = String(e);
    }
  }
  async function translateSelection() {
    const quote = draft?.quote.trim();
    if (!quote) return;
    if (quote.length > 500) {
      translation = "Selecciona hasta 500 caracteres.";
      return;
    }
    translating = true;
    translation = "";
    try {
      const { translate } = await import("./translate");
      const result = await translate(quote);
      if (draft?.quote.trim() === quote) translation = result;
    } catch (e) {
      translation = "No se pudo cargar la traducción local. " + String(e);
    } finally {
      translating = false;
    }
  }
  async function exportNotes() {
    if (!book) return;
    const md = [
      "# " + book.title,
      ...marks.map((m) =>
        [
          "## " +
            (pdf ? "Página " : "Capítulo ") +
            (m.pos + 1) +
            " · " +
            (m.quote ? colors[m.color] : "Marcador"),
          m.quote ? "> " + m.quote.replaceAll("\n", "\n> ") : "",
          m.note,
        ]
          .filter(Boolean)
          .join("\n\n"),
      ),
    ].join("\n\n");
    exported = (await invoke<boolean>("export_notes", { content: md + "\n" }))
      ? "Archivo guardado"
      : "";
  }
  function rootAt(n: number) {
    return (
      strip?.slots[n] ||
      pairSlots.find((s) => Number(s.dataset.index) === n) ||
      view
    );
  }
  function localScroll() {
    return strip && book
      ? view.scrollTop - strip.slots[book.pos].offsetTop
      : view.scrollTop;
  }
  function setScroll(n: number) {
    if (!book) return;
    if (paged) {
      turn(n);
      return;
    }
    view.scrollTop = strip ? strip.slots[book.pos].offsetTop + n : n;
  }
  function turn(n: number) {
    if (!view || !view.clientWidth) return;
    spreads = Math.max(
      1,
      Math.ceil(view.scrollWidth / view.clientWidth - 0.01),
    );
    spread = Math.max(0, Math.min(n, spreads - 1));
    view.scrollLeft = spread * view.clientWidth;
  }
  function track() {
    if (!book || busy || !view) return;
    if (strip) {
      const slots = strip.slots,
        anchor = view.scrollTop + view.clientHeight * 0.35;
      let lo = 0,
        hi = slots.length - 1;
      while (lo < hi) {
        const mid = Math.ceil((hi + lo) / 2);
        if (slots[mid].offsetTop <= anchor) lo = mid;
        else hi = mid - 1;
      }
      if (lo !== book.pos) {
        book.pos = lo;
        clearTimeout(saveTimer);
        saveTimer = window.setTimeout(() => {
          if (book) void save(book);
        }, 300);
      }
    }
    scrollFraction();
    if (!paged) {
      pendingScroll.set(scrollKey(book.pos), String(localScroll()));
      if (!scrollTimer) scrollTimer = window.setTimeout(flushScroll, 200);
    } else remember();
  }
  let readerWidth = $state(0),
    readerHeight = $state(0);
  let renderedWidth = 0,
    renderedHeight = 0;
  // Redraw only when the reading area itself changes size.
  $effect(() => {
    if (!pdf || !book || busy || draft || !readerWidth || !readerHeight) return;
    if (readerWidth === renderedWidth && readerHeight === renderedHeight)
      return;
    const timer = window.setTimeout(() => step(0), 180);
    return () => clearTimeout(timer);
  });
  function reflow() {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      if (!book || busy || !view) return;
      if (paged) turn(spread);
    }, 220);
  }
  function mode(value: string, scale = 1) {
    animation?.cancel();
    wheelTime = -Infinity;
    remember();
    if (pdf) {
      zoom = scale;
      fitWidth = value === "fit";
      flow = value === "flow";
      pairMode = value === "pair";
      localStorage.pdfPair = pairMode;
      localStorage.flow = flow;
    } else {
      zoom = Number(localStorage.scale) || 1;
      layout = value;
      localStorage.epubMode = value;
    }
    panel = "";
    void run(() => display(book!.pos));
  }
  $effect(() => {
    if (paged && book && [font, leading, zoom, focus, margin].length) reflow();
  });
  function scrollKey(pos: number) {
    return (
      (pair ? "pair:" : paged ? layout + ":" : "scroll:") + book!.id + ":" + pos
    );
  }
  import ReadingSetup from "./ReadingSetup.svelte";
  import { captureLeaf } from "./pageCurl";
  import "./immersive.css";
  let texture = $state(localStorage.stock || "plain");
  let strength = $state(Number(localStorage.stockStrength) || 35);
  let pace = $state(Number(localStorage.folioPace) || 220);
  let line = $state(localStorage.focusLine !== "false");
  let immersive = $state(false);
  let enteredFull = false;
  $effect(() => {
    localStorage.stock = texture;
    localStorage.stockStrength = strength;
    localStorage.folioPace = pace;
    localStorage.focusLine = line;
  });
  async function immerse() {
    enteredFull = !full;
    if (!full) await fullscreen();
    if (!full) return;
    hideControls();
    panel = "";
    immersive = focus = true;
  }
  function exitFocus() {
    if (immersive && enteredFull && full) void fullscreen();
    immersive = focus = false;
    enteredFull = false;
  }
  function snapshot() {
    return {
      font, leading, width, margin, warmth, theme, zoom, texture, strength, pace, line,
      effect: pageMotion.effect, duration: pageMotion.duration, intensity: pageMotion.intensity,
      layout: pdf ? flow ? "flow" : pair ? "pair" : fitWidth ? "fit" : "page" : layout,
    };
  }
  function applyStyle(p: ReturnType<typeof snapshot>) {
    if (busy) return;
    if (!pdf) {
      font = p.font;
      leading = p.leading;
      width = p.width;
      margin = p.margin;
      localStorage.scale = p.zoom;
    }
    setTheme(p.theme);
    warmth = p.warmth;
    texture = p.texture;
    strength = p.strength;
    pace = p.pace;
    line = p.line;
    pageMotion.effect = p.effect;
    pageMotion.duration = p.duration;
    pageMotion.intensity = pageIntensity(p.intensity);
    mode(p.layout, p.zoom);
  }

  let lengths = $state.raw<number[]>([]);
  let fraction = $state(0);
  function scrollFraction() {
    if (!view || paged || !book) return;
    const slot = strip?.slots[book.pos];
    const height = slot?.offsetHeight ?? view.scrollHeight;
    fraction = Math.max(0, Math.min(1, localScroll() / Math.max(1, height - view.clientHeight)));
  }
  function durationLabel(words: number) {
    const mins = Math.ceil(words / pace);
    if (mins === 0) return "0 min";
    return mins >= 60 ? Math.floor(mins / 60) + " h " + (mins % 60) + " min" :
      mins <= 1 ? "< 1 min" : mins + " min";
  }
  const reading = $derived.by(() => {
    if (!book) return { progress: 0, time: "", detail: "" };
    const i = book.pos;
    const start = paged ? spread / spreads : fraction;
    const end = paged ? (spread + 1) / spreads : pdf ? 1 : fraction;
    const progress = Math.min(1, (i + (pdf ? pairSlotsVisible : end)) / book.total);
    if (!pdf && lengths.length !== book.total + 1)
      return { progress, time: "Calculando…", detail: "Calculando…" };
    const chapter = pdf ? 250 : lengths[i + 1] - lengths[i];
    const remaining = pdf ? (book.total - i - start) * chapter :
      lengths[book.total] - lengths[i] - start * chapter;
    const time = (remaining > pace ? "≈ " : "") + durationLabel(remaining);
    return {
      progress: pdf ? progress : (lengths[i] + chapter * end) / lengths[book.total], time,
      detail: pdf ? time + " de libro" :
        durationLabel((1 - start) * chapter) + " de capítulo · " + time + " de libro",
    };
  });
  let controlsIdle = $state(true);
  function edgeControls(event: PointerEvent) {
    if (!book || focus || (event.buttons && event.pointerType === "mouse")) return;
    const y = event.clientY;
    const bottom = window.innerHeight - y;
    // Keep a path from the activation strip to the floating controls.
    if (y <= 28 || bottom <= 28) controlsIdle = false;
    else if (y > 100 && bottom > 84) controlsIdle = true;
  }
  function hideControls() {
    controlsIdle = true;
    const active = document.activeElement;
    if (active instanceof HTMLElement && active.closest(".readerBottom, .readerTop"))
      active.blur();
  }
  watchLoading(() =>
    busy
      ? "Cargando…"
      : translating
        ? "Traduciendo…"
        : importing
          ? "Cargando fuente…"
          : searching
            ? "Buscando en el libro…"
            : indexing
              ? "Preparando portadas…"
              : $working && "Revisando biblioteca…",
  );
</script>

<svelte:document onpointerleave={() => (controlsIdle = true)} />
<svelte:window
  onresize={reflow}
  onpointermove={edgeControls}
  onpointerdown={edgeControls}
  onblur={() => (controlsIdle = true)}
  onpointerup={(e) => {
    if (view?.contains(e.target as Node)) capture();
  }}
  onkeydown={(e) => {
    if (!book || manga(book.kind) || busy || e.defaultPrevented || e.isComposing) return;
    if(e.key==="F6"){
      e.preventDefault();
      const controls=document.querySelector<HTMLElement>(".readerTop button:not(:disabled)");
      if(view.contains(document.activeElement)&&controls&&!focus)controls.focus();
      else view.focus({preventScroll:true});
      return;
    }
    if (
      auto &&
      !(
        e.target instanceof HTMLInputElement &&
        e.target.closest(".autoPause") &&
        e.key !== "Escape"
      )
    ) {
      auto = false;
      if (e.key === "Escape" || e.key === " ") {
        e.preventDefault();
        return;
      }
    }
    if (e.key === "Escape" && draft) {
      draft = null;
      return;
    }
    if (e.key === "Escape" && panel) {
      panel = "";
      return;
    }
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLTextAreaElement
    )
      return;
    if (e.target instanceof HTMLSelectElement) return;
    if (immersive && (e.key === "Escape" || combo(e) === keys.full)) {
      e.preventDefault();
      exitFocus();
      return;
    }
    if (e.key === "Escape" && full) {
      void fullscreen();
      return;
    }
    if (e.key === "Escape") {
      if (panel) panel = "";
      else if (focus) focus = false;
      else close();
    }
    if (draft) return;
    const key = combo(e);
    if (!Object.values(keys).includes(key)) return;
    e.preventDefault();
    if (key === keys.next) step(1);
    if (key === keys.prev) step(-1);
    if (key === keys.full) void fullscreen();
    if (key === keys.search) panel = "search";
    if (key === keys.bookmark) draft = newMark();
  }}
/>
<main
  class={{ dark, focus, immersive, controlsIdle: !!book && controlsIdle, rounded: !full && !squareFrame }}
  data-theme={theme}
  data-palette={scheme?.id}
  style:--accent={scheme?.accent}
  style:--brand={scheme && (scheme.brand ?? scheme.deep)}
  style:--gold={scheme?.detail}
  style:--shade={scheme?.shade ?? scheme?.detail}
  style:--bg={theme === "custom" ? $palette.bg : scheme?.bg}
  style:--ink={theme === "custom" ? $palette.ink : scheme?.ink}
  style:--panel={theme === "custom" ? $palette.panel : scheme?.panel}
>
  {#if !full}<WindowBar
      beforeClose={() => {
        remember();
        countTime();
        clockStart = 0;
        if (strip && book) void save(book).catch(reportLibraryError);
      }}
      failed={(message) => (error = message)}
    />{/if}
  {#if book && manga(book.kind)}
    {#key book.id}
      <MangaReader {book} {close} {full} {fullscreen} next={nextManga} advance={startManga}
        move={(pos,total)=>{if(book){book.pos=pos;book.total=total}}}/>
    {/key}
  {:else if book}
    <header class="readerTop">
      <button
        disabled={busy}
        onclick={close}
        aria-label="Biblioteca"
        title="Volver a la biblioteca"
      >
        <ArrowLeft aria-hidden="true" />
      </button>
      <div class="barGroup" role="group" aria-label="Navegación">
        <button
          aria-label="Índice"
          title="Índice"
          aria-expanded={panel === "toc"}
          onclick={() => toggle("toc")}
        >
          <List />
        </button>
        {#if pdf}<button
            aria-label="Miniaturas"
            title="Miniaturas"
            aria-expanded={panel === "thumbs"}
            onclick={() => toggle("thumbs")}
          >
            <Images />
          </button>{/if}
      </div>
      <span class="readerFormat">{book.kind.toUpperCase()}</span>
      <strong title={book.title}>{book.title}</strong>
      <div class="barGroup" role="group" aria-label="Herramientas del libro">
        <button aria-label="Yachay Intelligence" title="Yachay Intelligence" aria-expanded={panel==="intelligence"} onclick={()=>{explain=null;toggle("intelligence")}}><Sparkles /></button>
        <button
          aria-label="Buscar en el libro"
          title="Buscar en el libro"
          aria-expanded={panel === "search"}
          onclick={() => toggle("search")}
        >
          <Search />
        </button>
        <button
          aria-label="Anotaciones"
          title="Anotaciones"
          aria-expanded={panel === "marks"}
          onclick={() => toggle("marks")}
        >
          <NotebookPen />
        </button>
        <button
          aria-label="Voz, diccionario y OCR"
          title="Voz, diccionario y OCR"
          aria-expanded={panel === "access"}
          onclick={() => toolsPanel()}
        >
          <AudioLines />
        </button>
      </div>
      <div class="barGroup" role="group" aria-label="Presentación">
        <button
          aria-label="Opciones de lectura"
          title="Opciones de lectura"
          aria-expanded={panel === "options" || panel === "studio"}
          onclick={() => toggle(panel === "studio" ? "studio" : "options")}
        >
          <Settings2 />
        </button>
        {#if !pdf}<button
            aria-label="Tipografía"
            title="Tipografía"
            aria-expanded={panel === "style"}
            onclick={() => toggle("style")}
          >
            <SlidersHorizontal />
          </button>{/if}
        <button
          aria-label="Tema"
          title="Tema"
          aria-expanded={panel === "theme"}
          onclick={() => toggle("theme")}
        >
          <Palette />
        </button>
      </div>
      <div class="readerScale" role="group" aria-label={pdf ? "Zoom" : "Tamaño de letra"}>
        <button disabled={busy} title="Reducir" aria-label={pdf ? "Reducir zoom" : "Reducir letra"} onclick={() => resize(0.9)}>
          {#if pdf}<Minus />{:else}A−{/if}
        </button>
        <span title={pdf ? "Zoom relativo al ajuste" : "Tamaño de letra"}>
          {pdf ? Math.round(zoom * 100) + "%" : Math.round(zoom * 20) + " px"}
        </span>
        <button disabled={busy} onclick={() => resize(1.11)} title="Ampliar" aria-label={pdf ? "Ampliar zoom" : "Ampliar letra"}>
          {#if pdf}<Plus />{:else}A+{/if}
        </button>
      </div>
      <div class="barGroup" role="group" aria-label="Pantalla">
        <button
          aria-label="Lectura sin distracciones"
          title="Lectura sin distracciones"
          onclick={() => {
            focus = true;
            panel = "";
          }}
        >
          <Maximize2 />
        </button>
        <button
          aria-label="Pantalla completa"
          title="Pantalla completa"
          onclick={fullscreen}
        >
          <Fullscreen />
        </button>
      </div>
    </header>
    {#if focus}<button
        class="restore"
        aria-label="Mostrar controles"
        onclick={exitFocus}
      >
        <Minimize2 />
      </button>{/if}
    {#if panel}
      {#key panel}
      <nav
        aria-labelledby="readerMenuTitle"
        class={{
          readerMenu: true, intelligence: panel==="intelligence",
          settings:
            panel === "style" || panel === "theme" || panel === "options" || panel === "studio",
        }}
      >
        <div class="menuHead">
          <h3 id="readerMenuTitle">{panelTitles[panel]}</h3>
          <button aria-label="Cerrar menú de lectura" title="Cerrar (Esc)" onclick={() => (panel = "")}><X size={17} /></button>
        </div>
        {#if panel === "intelligence"}
          <Intelligence {book} {pdf} source={text} {entries} {jump} {explain} bind:conversation />
        {:else if panel === "access"}<ReaderTools
            doc={pdf}
            pos={book.pos}
            initial={chosenText}
            read={spokenText}
          />{:else if panel === "thumbs" && pdf}
          <div class="pageGrid">
          {#each Array(book.total) as _, pos}<button
              class={{ mini: true, active: pos === book.pos }}
              aria-label={"Ir a página "+(pos+1)} aria-current={pos===book.pos?"page":undefined}
              onclick={() => {
                panel = "";
                step(pos - book!.pos, "direct");
              }}
            >
              <span {@attach (el) => thumbnail(el, { doc: pdf!, pos }).destroy}
              ></span>{pos + 1}
            </button>{/each}
          </div>
        {:else if panel === "studio"}
          <ReadingSetup pdf={!!pdf} bind:texture bind:strength bind:pace bind:line
            {snapshot} apply={applyStyle} {immerse} back={() => toggle("options")} estimate={reading.detail} />
        {:else if panel === "options"}
          <button class="studioLink" onclick={() => toggle("studio")}>
            <BookOpen size={16} /> Papel, perfiles y modo inmersivo <ChevronRight size={15} />
          </button>
          <div class="layoutPicker" role="group" aria-label="Distribución">
            <button
              aria-pressed={pdf ? !pair && !flow : layout === "single"}
              disabled={busy}
              onclick={() => mode(pdf ? "page" : "single")}
            >
              <i class="singleLeaf"></i>{pdf
                ? "Página individual"
                : "Una página"}
            </button>
            <button
              aria-pressed={pdf ? pair : layout === "double"}
              disabled={busy}
              onclick={() => mode(pdf ? "pair" : "double")}
            >
              <i class="dualLeaf"></i>Doble página
            </button>
            <button
              aria-pressed={pdf ? flow : layout === "scroll"}
              disabled={busy}
              onclick={() => mode(pdf ? "flow" : "scroll")}
            >
              <i class="longLeaf"></i>{pdf
                ? "Desplazamiento continuo"
                : "Desplazamiento vertical"}
            </button>
          </div>
          {#if pdf}
            {#if !pair && !flow}<button
                disabled={busy}
                onclick={() => mode("page")}
              >
                Ajustar a la página
              </button>{/if}
            <button disabled={busy} onclick={() => mode(pair ? "pair" : flow ? "flow" : "fit")}>
              {pair ? "Ajustar ambas páginas" : "Ajustar al ancho"}
            </button>{/if}
          <div class="readerBlock">
            <label>
              Luz cálida · {warmth}%<input
                class="warmSlider"
                aria-label="Luz cálida"
                type="range"
                {@attach rangeFill(warmth)}
                min="0"
                max="100"
                step="5"
                bind:value={warmth}
              />
            </label>
            {#if !paged && !pair}
              <label>
                Velocidad · {speed} px/s<input
                  aria-label="Velocidad de desplazamiento"
                  type="range"
                  {@attach rangeFill(speed)}
                  min="8"
                  max="100"
                  step="2"
                  bind:value={speed}
                />
              </label>
              <button class="primary" disabled={busy} onclick={playScroll}>
                <Play size={16} />Desplazamiento automático
              </button>
              <small>
                Usa Esc, la rueda o un clic en el texto para pausar.
              </small>
            {:else}<small>
                Para avanzar automáticamente elige desplazamiento {pdf
                  ? "continuo"
                  : "vertical"}.
              </small>{/if}
          </div>
          <section class="pageEffects" aria-label="Efectos de página">
            <h3>Efectos de página <small>{pdf ? "PDF" : "EPUB"}</small></h3>
            <div class="effectPicker">
              {#each effects as effect}
                <button
                  aria-pressed={pageMotion.effect === effect.id}
                  onclick={() => (pageMotion.effect = effect.id)}
                >
                  <effect.icon size={16} aria-hidden="true" />{effect.label}
                </button>
              {/each}
            </div>
            {#if pageMotion.effect !== "none"}
              <label>
                Duración · {pageMotion.duration} ms
                <input type="range" min="100" max="600" step="50"
                  aria-label="Duración del efecto"
                  {@attach rangeFill(pageMotion.duration)}
                  bind:value={pageMotion.duration} />
              </label>
              <label>
                Intensidad · {pageMotion.intensity} %
                <input type="range" min="25" max="125" step="5"
                  aria-label="Intensidad del efecto" aria-valuetext={pageMotion.intensity + " %"}
                  {@attach rangeFill(pageMotion.intensity)}
                  bind:value={pageMotion.intensity} />
              </label>
            {/if}
            <small>{flowOrScroll()
              ? "Los efectos se aplican en una y dos páginas."
              : "Usa la rueda para avanzar o retroceder."}</small>
          </section>
          <h3>Atajos</h3>
          <small>F6 alterna entre el texto y los controles. Selecciona un campo para cambiar su atajo.</small>
          {#each Object.keys(actions) as action}
            <label class="shortcut">
              {actions[action as Action]}<input
                readonly
                value={keys[action as Action]}
                onkeydown={(e) => assign(action as Action, e)}
              />
            </label>
          {/each}
          {#if shortcutError}<small>{shortcutError}</small>{/if}
          <button
            onclick={() => {
              keys = { ...defaults };
              shortcutError = "";
              localStorage.removeItem("readerKeys");
            }}
          >
            Restablecer atajos
          </button>
        {:else if panel === "theme"}
          <ThemePicker {theme} setTheme={chooseTheme} reader />
        {:else if panel === "search"}
          <form
            onsubmit={(e) => {
              e.preventDefault();
              void searchBook();
            }}
          >
            <input
              aria-label="Texto a buscar"
              placeholder="Palabra o frase"
              maxlength="140"
              bind:value={term}
            />
            <button aria-label="Buscar coincidencias"><Search /></button>
          </form>
          <p>{status}</p>
          {#if searching}<button
              onclick={() => {
                generation++;
                searching = false;
                status = "Búsqueda detenida";
              }}
            >
              Detener
            </button>{/if}
          {#each results as hit}<button
              class="item"
              disabled={busy}
              onclick={() => jump(hit)}
            >
              <small>
                {pdf ? "Página" : "Capítulo"}
                {hit.pos + 1}
              </small>{hit.context}
            </button>{/each}
        {:else if panel === "marks"}
          <button
            disabled={!marks.length || busy}
            onclick={() => run(exportNotes)}
          >
            <Download /> Exportar Markdown
          </button>
          {#if exported}<small>{exported}</small>{/if}
          <button
            class="primary"
            disabled={busy}
            onclick={() => (draft = newMark())}
          >
            <Plus /> Añadir marcador
          </button>
          {#if !marks.length}<p>
              Selecciona texto en el libro para subrayarlo o añadir una nota.
            </p>{/if}
          {#each marks as m}
            <div class="record">
              <button class="item" disabled={busy} onclick={() => jump(m)}>
                <small>
                  {pdf ? "Página" : "Capítulo"}
                  {m.pos + 1} · {m.quote ? colors[m.color] : "Marcador"}
                </small>
                {#if m.quote}<em>{m.quote.slice(0, 140)}</em>{/if}{m.note ||
                  (!m.quote ? "Volver a esta posición" : "")}
              </button>
              <button
                aria-label="Editar anotación"
                onclick={() => (draft = { ...m })}
              >
                <Pencil />
              </button>
              <button
                aria-label="Eliminar anotación"
                onclick={() => run(() => persist(m, true))}
              >
                <Trash2 />
              </button>
            </div>
          {/each}
        {:else if panel === "toc"}
          {#each entries as entry}
            <button
              class="tocEntry"
              aria-current={entry.pos === book.pos ? "location" : undefined}
              disabled={busy}
              onclick={() => {
                remember();
                panel = "";
                void run(async () => {
                  await display(entry.pos);
                  setScroll(0);
                  if (entry.anchor)
                    view
                      .querySelector(
                        '[data-anchor="' + CSS.escape(entry.anchor) + '"]',
                      )
                      ?.scrollIntoView();
                });
              }}
            >
              <span aria-hidden="true">{entry.pos + 1}</span>{entry.label}
            </button>
          {:else}<p>
              Este PDF no incluye marcadores. Puedes ir a una página desde la
              barra inferior.
            </p>{/each}
        {:else}
          <div class="typePreview" style:font-family={font} style:font-size={Math.min(32, 20 * zoom) + "px"} style:line-height={leading}>
            {current || book.title}
          </div>
          <label>
            Fuente<select bind:value={font}>
              {#each ["Georgia", "Cambria", "Palatino Linotype", "Segoe UI", "Arial"] as family}<option>
                  {family}
                </option>{/each}{#each customFonts as face}<option
                  value={face.family}
                >
                  {face.label}
                </option>{/each}
            </select>
          </label>
          <div class="readerBlock">
            <label class="fontFile">
              Importar fuente<input
                type="file"
                accept=".ttf,.otf,.woff,.woff2"
                disabled={importing}
                onchange={(e) => addTypeface(e.currentTarget)}
              />
            </label>
            {#if customFonts.some((f) => f.family === font)}<button
                onclick={discardTypeface}
              >
                Retirar fuente del perfil
              </button>{/if}
            {#if fontMessage}<small role="status">{fontMessage}</small>{/if}
          </div>
          <label>
            Márgenes · {margin} px<input
              aria-label="Márgenes"
              type="range"
              {@attach rangeFill(margin)}
              min="12"
              max="96"
              step="4"
              bind:value={margin}
            />
          </label>
          <label>
            Interlineado · {leading}<input
              type="range"
              {@attach rangeFill(leading)}
              min="1.2"
              max="2.2"
              step="0.1"
              bind:value={leading}
            />
          </label>
          <label>
            Ancho máximo · {width} px<input
              disabled={paged}
              type="range"
              {@attach rangeFill(width)}
              min="440"
              max="960"
              step="20"
              bind:value={width}
            />
          </label>
          <button
            onclick={() => {
              font = "Georgia";
              leading = 1.7;
              width = 700;
              margin = 36;
              zoom = 1;
              localStorage.scale = 1;
            }}
          >
            Restablecer
          </button>
        {/if}
      </nav>
      {/key}
    {/if}
    {#if draft}
      <div class="editor">
        <div class="tools">
          {#if draft.quote}
            {#each colors as color, i}<button
                aria-label={color}
                aria-pressed={draft.color === i}
                class={{ chosen: draft.color === i }}
                onclick={() => {
                  if (draft) draft.color = i;
                }}
              >
                <i class={"ink" + i}></i>
              </button>{/each}
          {:else}<Bookmark /> Marcador{/if}
          <button aria-label="Cancelar" onclick={() => (draft = null)}>
            <X />
          </button>
        </div>
        {#if draft.quote}
          <button onclick={()=>{explain=draft; draft=null; panel="intelligence"}}>Explicar fragmento</button>
          <button onclick={() => toolsPanel(draft!.quote)}>
            Escuchar o consultar palabra
          </button><button disabled={translating} onclick={translateSelection}>
            {translating ? "Traduciendo…" : "Traducir inglés → español"}
          </button>
          {#if translation}<div class="translated">{translation}</div>{/if}
        {/if}
        <textarea
          aria-label="Nota"
          placeholder="Nota opcional y #etiquetas…"
          maxlength="5000"
          bind:value={draft.note}></textarea>
        <button
          class="primary"
          disabled={busy}
          onclick={() => run(() => persist(draft!))}
        >
          Guardar {draft.quote ? "subrayado" : "marcador"}
        </button>
      </div>
    {/if}
    <div class="sr99" role="status" aria-atomic="true">{book.title} · {pdf?"Página":"Capítulo"} {book.pos+1} de {book.total}</div>
    <article
      tabindex="-1"
      aria-label={"Lectura de "+book.title}
      aria-keyshortcuts="F6"
      style:background-color={warmth && !pdf ? "var(--bg)" : undefined}
      style:--margin={margin + "px"}
      style:filter={warmth
        ? "sepia(" + warmth * 0.006 + ") saturate(" + (1 + warmth * 0.002) + ")"
        : undefined}
      onwheel={readerWheel}
      onpointerdown={() => (auto = false)}
      style:font-family={font}
      style:line-height={leading}
      style:--width={width + "px"}
      onscroll={track}
      class={{
        pdf: !!pdf,
        paged,
        double: !pdf && layout === "double",
        bookSpread: pair && pageMotion.effect === "curl",
        pair,
        flow: !!pdf && flow,
      }}
      bind:this={view}
      bind:clientWidth={readerWidth}
      bind:clientHeight={readerHeight}
      style:font-size={20 * zoom + "px"}
    ></article>
    {#if texture !== "plain"}
      <div aria-hidden="true" class="paperLayer stockOverlay" data-stock={texture} style:opacity={strength / 100}></div>
    {/if}
    {#if focus && line}
      <div class="focusLine" role="progressbar" aria-label="Avance del libro"
        aria-valuenow={Math.round(reading.progress * 100)}><i style:width={reading.progress * 100 + "%"}></i></div>
    {/if}
    {#if auto}<div class="autoPause">
        <button
          onclick={() => (auto = false)}
          aria-label="Pausar desplazamiento"
        >
          <Pause size={17} />
        </button><input
          type="range"
          {@attach rangeFill(speed)}
          min="8"
          max="100"
          step="2"
          aria-label="Velocidad automática"
          bind:value={speed}
        />{speed} px/s
      </div>{/if}
    <footer class="readerBottom">
      <progress
        aria-label="Progreso de lectura"
        value={reading.progress}
        max={1}
      ></progress>
      <span class="chapter" title={current || book.title}>
        <BookOpen size={16} /><span>{current || book.kind.toUpperCase()}</span>
      </span>
      <span class="percent" title={reading.detail}>
        <Clock3 size={14} /><span>{reading.time}</span>
        <b>{Math.round(reading.progress * 100)}%</b>
      </span>
      <div class="readerPager">
        <button
          aria-label="Anterior"
          disabled={busy || (!book.pos && (!paged || !spread))}
          onclick={() => step(-1)}
        >
          <ChevronLeft />
        </button>
        <input
          aria-label={pdf ? "Página" : "Capítulo"}
          title={pdf ? "Ir a la página" : "Ir al capítulo"}
          type="number"
          min="1"
          max={book.total}
          value={book.pos + 1}
          disabled={busy}
          onchange={(e) =>
            step((+e.currentTarget.value || 1) - 1 - book!.pos, "direct")}
        />
        {#if pairSlotsVisible === 2}– {book.pos + 2}{/if}
        <span class="readerTotal">/ {book.total}</span>
        {#if paged}
          <span class="spreadLabel">Vista {spread + 1}/{spreads}</span>{/if}
        <button
          aria-label="Siguiente"
          disabled={busy ||
            (book.pos + pairSlotsVisible >= book.total &&
              (!paged || spread + 1 >= spreads))}
          onclick={() => step(1)}
        >
          <ChevronRight />
        </button>
      </div>
    </footer>
  {:else}
    <Bookshelf
      bind:this={library}
      {fromNotebook}
      {books}
      bind:info
      {busy}
      {indexing}
      {covers}
      {pending}
      {dark}
      {theme}
      setTheme={chooseTheme}
      {run}
      {refresh}
      {indexBooks}
      {save}
      {open}
      remove={(b) => {
        removing = b;
        confirmation.showModal();
      }}
    />
  {/if}
  <dialog class="confirmRemoval" bind:this={confirmation} aria-labelledby="remove-book">
    <h3 id="remove-book">¿Quitar de la biblioteca?</h3>
    {#if removing}<p>{info[removing.id]?.title || removing.title}</p>{/if}
    <p>
      Se borrarán el progreso, los marcadores, las notas y la copia local de
      este libro. El archivo original se conservará.
    </p>
    <div class="tools">
      <button onclick={() => confirmation.close()}>Cancelar</button>
      <button
        class="primary"
        onclick={() => {
          const id = removing!.id;
          confirmation.close();
          void run(async () => {
            await invoke("forget", { id });
            void listCopies().catch(() => {});
            delete info[id];
            await refresh();
          });
        }}
      >
        Quitar libro
      </button>
    </div>
  </dialog>
  {#if book && snippet}<div class="fragment-preview">
      <button aria-label="Cerrar fragmento" onclick={() => (snippet = "")}>
        ×
      </button>{snippet}
    </div>{/if}
  <LoadingStatus />
  {#if error}
    <div class="error99">
      <span role="alert">{error}</span>
      {#if retry}<button disabled={busy} onclick={()=>retry&&run(retry)}>Reintentar</button>{/if}
      <button aria-label="Cerrar aviso" onclick={()=>{error="";retry=undefined}}>×</button>
    </div>
  {/if}
</main>

{#if transferQueue.notice}
  <div class="transferNotice" role="status">
    {transferQueue.notice}
    <button aria-label="Cerrar notificación" onclick={()=>transferQueue.notice=""}>×</button>
  </div>
{/if}
<style>
  .transferNotice{position:fixed;z-index:9999;bottom:32px;right:24px;max-width:min(380px,85vw);background:var(--ink);color:var(--bg);box-shadow:0 8px 32px #0003;border-radius:16px;padding:12px 18px;font:500 14px/1.5 system-ui;overflow-wrap:anywhere;display:flex;align-items:center;gap:18px;pointer-events:none}
  .transferNotice button{pointer-events:auto;color:inherit;font-size:20px;background:none;border:0}

  .fragment-preview {
    position: fixed;
    bottom: 65px;
    left: 50%;
    transform: translateX(-50%);
    width: min(620px, 80vw);
    background: var(--panel);
    color: var(--ink);
    padding: 16px;
    border-radius: 12px;
    box-shadow: 0 8px 42px #0003;
    z-index: 55;
    line-height: 1.45;
    overflow-wrap: anywhere;
  }
  .fragment-preview button {
    float: right;
  }
</style>
