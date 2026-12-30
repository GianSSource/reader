// Keep font bytes in the current WebView profile, independent of the NAS.
export type ReaderFont = { family: string; label: string; bytes: ArrayBuffer };
const registered = new Map<string, FontFace>();
function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("folio-reader-fonts", 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore("faces", { keyPath: "family" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function storeFace(
  mode: "read" | "save" | "delete",
  face?: ReaderFont,
  key?: string,
) {
  const db = await database();
  try {
    return await new Promise<ReaderFont[]>((resolve, reject) => {
      const tx = db.transaction(
        "faces",
        mode === "read" ? "readonly" : "readwrite",
      );
      const store = tx.objectStore("faces");
      const read = mode === "read" ? store.getAll() : null;
      if (mode === "save") store.put(face);
      if (mode === "delete") store.delete(key!);
      tx.oncomplete = () => resolve(read?.result || []);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
async function activate(face: ReaderFont) {
  const font = await new FontFace(face.family, face.bytes).load();
  document.fonts.add(font);
  registered.set(face.family, font);
}
export type FontChoice = Pick<ReaderFont, "family" | "label">;
export async function loadFonts() {
  const choices: FontChoice[] = [];
  for (const face of await storeFace("read")) {
    try {
      await activate(face);
      choices.push({ family: face.family, label: face.label });
    } catch {
      continue;
    }
  }
  return choices;
}
export async function importFont(file: File) {
  if (!/\.(ttf|otf|woff2?)$/i.test(file.name) || file.size > 16 * 1024 * 1024)
    throw Error("Elige una fuente TTF, OTF, WOFF o WOFF2 de hasta 16 MB.");
  const label = file.name.replace(/\.[^.]+$/, "").slice(0, 90);
  const family = "Folio" + crypto.randomUUID().replaceAll("-", "");
  const face = { label, family, bytes: await file.arrayBuffer() };
  await activate(face);
  try {
    await storeFace("save", face);
  } catch (e) {
    document.fonts.delete(registered.get(family)!);
    registered.delete(family);
    throw e;
  }
  return { family, label };
}
export async function deleteFont(family: string) {
  await storeFace("delete", undefined, family);
  const face = registered.get(family);
  if (face) document.fonts.delete(face);
  registered.delete(family);
}

export type PageEffect = "curl" | "turn" | "slide" | "fade" | "none";

export function pageIntensity(value: unknown) {
  const n = Number(value);
  return n >= 25 && n <= 125 ? n : 100;
}

export function defaultPageMotion(format: "pdf" | "epub"): { effect: PageEffect; duration: number; intensity: number } {
  return format === "pdf" ? { effect: "fade", duration: 100, intensity: 100 } : { effect: "turn", duration: 300, intensity: 100 };
}

export function pagePreferences(format: "pdf" | "epub") {
  const defaults = defaultPageMotion(format);
  const name = localStorage.getItem(format + "PageEffect");
  const duration = Number(localStorage.getItem(format + "PageDuration"));
  const effect: PageEffect =
    name === "curl" || name === "slide" || name === "fade" || name === "none" || name === "turn"
      ? name
      : localStorage.turnAnimation === "false" ? "none" : defaults.effect;
  return {
    effect,
    intensity: pageIntensity(localStorage.getItem(format + "PageIntensity")),
    duration: duration >= 100 && duration <= 600 ? duration : defaults.duration,
  };
}

// Animate the live reader without taking snapshots or delaying the next input.
export function animatePage(view: HTMLElement, delta: number, effect: PageEffect, duration: number, intensity: number) {
  if (effect === "none" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const sign = Math.sign(delta);
  const amount = intensity / 100;
  const start = effect === "turn"
    ? { transform: "perspective(1500px) rotateY(" + sign * 32 * amount + "deg)", opacity: 1 - .65 * amount }
    : effect === "slide"
      ? { transform: "translateX(" + sign * 9 * amount + "%)", opacity: 1 - .6 * amount }
      : { transform: "none", opacity: 1 - .45 * amount };
  const transformOrigin = sign > 0 ? "left center" : "right center";
  return view.animate(
    [{ ...start, transformOrigin }, { transform: "none", opacity: 1, transformOrigin }],
    { duration, easing: "cubic-bezier(.2,.75,.2,1)", id: "folio-" + effect },
  );
}
