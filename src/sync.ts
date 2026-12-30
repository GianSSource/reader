import { themeIds } from "./themes";
import { invoke } from "@tauri-apps/api/core";
type Data = Record<string, unknown>;
const ranges: Record<string, number[]> = {
  readerSpeed: [8, 100],
  warmth: [0, 100],
  readerMargin: [12, 96],
  leading: [1.2, 2.2],
  width: [440, 960],
  scale: [0.6, 3],
  stockStrength: [5, 100],
  folioPace: [100, 500],
  pdfPageIntensity: [25, 125],
  epubPageIntensity: [25, 125],
  pdfPageDuration: [100, 600],
  epubPageDuration: [100, 600],
  rate: [-6, 6],
  listenSpeed: [0.5, 2],
  goal: [5, 120],
};
const effects = ["curl", "turn", "slide", "fade", "none"];
const choices: Record<string, string[]> = {
  font: ["Georgia", "Cambria", "Palatino Linotype", "Segoe UI", "Arial"],
  theme: themeIds,
  stock: ["plain", "fiber", "linen", "vellum"],
  epubMode: ["single", "double", "scroll"],
  focusLine: ["true", "false"],
  pdfPair: ["true", "false"],
  flow: ["true", "false"],
  pdfPageEffect: effects,
  epubPageEffect: effects,
};
const valid = (key: string, v: unknown) =>
  typeof v === "string" &&
  (Object.hasOwn(choices, key)
    ? choices[key].includes(v)
    : Object.hasOwn(ranges, key) &&
      v.trim() !== "" &&
      Number(v) >= ranges[key][0] &&
      Number(v) <= ranges[key][1]);
const settings = [...Object.keys(ranges), ...Object.keys(choices)];
function validItem(group: string, v: any) {
  if (!v || typeof v.name !== "string" || !v.name.trim() || v.name.length > 200)
    return false;
  if (group === "rule")
    return (
      [
        "title",
        "author",
        "category",
        "publisher",
        "year",
        "series",
        "language",
        "collection",
      ].includes(v.field) &&
      typeof v.term === "string" &&
      typeof v.state === "string" &&
      ["", "epub", "pdf"].includes(v.kind)
    );
  const p = v.style;
  return (
    p &&
    typeof p.line === "boolean" &&
    ["scroll", "single", "double", "page", "fit", "flow", "pair"].includes(
      p.layout,
    ) &&
    Object.entries({
      font: p.font,
      theme: p.theme,
      stock: p.texture,
      epubPageEffect: p.effect,
      epubPageDuration: p.duration,
      epubPageIntensity: p.intensity ?? 100,
      scale: p.zoom,
      leading: p.leading,
      width: p.width,
      readerMargin: p.margin,
      warmth: p.warmth,
      stockStrength: p.strength,
      folioPace: p.pace,
    }).every(([k, value]) => valid(k, String(value)))
  );
}
export function scope(name: string, folder: string) {
  return "folio.sync.full." + JSON.stringify([name, folder]);
}
export async function synchronize(name: string, folder: string) {
  const prefs: Data = {};
  const scalar = (k: string) => (k === "goal" ? "folio.daily." + name : k);
  const groups: Record<string, string> = {
    rule: "folio.rules." + name,
    epub: "folio.styles." + JSON.stringify([name, "epub"]),
    pdf: "folio.styles." + JSON.stringify([name, "pdf"]),
  };
  for (const key of settings) {
    const value = localStorage.getItem(scalar(key));
    if (valid(key, value)) prefs[key] = value;
  }
  const palette = localStorage.folioColors;
  const validColors = (v: any) =>
    v && ["bg", "panel", "ink"].every((k) => /^#[a-f0-9]{6}$/i.test(v[k]));
  if (palette && validColors(JSON.parse(palette)))
    prefs.palette = JSON.parse(palette);
  for (const [group, key] of Object.entries(groups)) {
    for (const item of JSON.parse(localStorage.getItem(key) || "[]"))
      if (validItem(group, item)) prefs[group + ":" + item.name] = item;
  }
  const [count, changes] = await invoke<[number, Data]>("sync_profile", {
    folder,
    prefs,
  });
  let applied = false;
  for (const [key, v] of Object.entries(changes)) {
    if (settings.includes(key) && valid(key, v)) {
      const field = scalar(key);
      if ((localStorage.getItem(field) ?? undefined) === prefs[key]) {
        localStorage.setItem(field, String(v));
        applied = true;
      }
    } else if (
      key === "palette" &&
      validColors(v) &&
      localStorage.folioColors === palette
    ) {
      localStorage.folioColors = JSON.stringify(v);
      applied = true;
    } else if (key.includes(":")) {
      const i = key.indexOf(":"),
        group = key.slice(0, i),
        label = key.slice(i + 1);
      if (!Object.hasOwn(groups, group)) continue;
      const field = groups[group],
        list: any[] = JSON.parse(localStorage.getItem(field) || "[]");
      if (
        JSON.stringify(list.find((x) => x.name === label)) !==
        JSON.stringify(prefs[key])
      )
        continue;
      if (
        v !== null &&
        (!validItem(group, v) || (v as { name: string }).name !== label)
      )
        continue;
      const next = list.filter((x) => x.name !== label);
      if (v) next.push(v);
      localStorage.setItem(field, JSON.stringify(next));
      applied = true;
    }
  }
  if (applied) window.dispatchEvent(new Event("folio-preferences"));
  return count;
}
