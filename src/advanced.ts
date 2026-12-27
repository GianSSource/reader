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

// Animate the outgoing sheet using WebView2 snapshots so PDF canvases and
// the EPUB text layer remain untouched. No animation on reduced-motion systems.
export async function flip(
  direction: number,
  enabled: boolean,
  change: () => Promise<void>,
) {
  if (
    !enabled ||
    !direction ||
    !document.startViewTransition ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    await change();
    return;
  }
  const root = document.documentElement;
  root.dataset.leaf = direction > 0 ? "forward" : "back";
  const transition = document.startViewTransition(change);
  transition.ready.catch(() => {});
  try {
    await transition.finished;
  } finally {
    delete root.dataset.leaf;
  }
}
