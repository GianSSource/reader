// Los identificadores se guardan en el perfil de lectura y se sincronizan por NAS.
export const basics = [
  { id: "light", label: "Claro", bg: "#faf6ef", ink: "#140f09" },
  { id: "paper", label: "Papel", bg: "#f6f2e6", ink: "#35332b" },
  { id: "sepia", label: "Sepia", bg: "#f4e5c9", ink: "#523c29" },
  { id: "dark", label: "Oscuro", bg: "#140f09", ink: "#f6ebdc" },
  { id: "amoled", label: "AMOLED", bg: "#000000", ink: "#dedede" },
];

export const palettes = [
  {
    id: "arrakis",
    label: "Arrakis",
    deep: "#140f09",
    paper: "#faf6ef",
    detail: "#e4b994",
    brand: "#492d22",
    shade: "#504031",
    night: true,
  },
  {
    id: "caladan",
    label: "Caladan",
    deep: "#183630",
    paper: "#e3dac9",
    detail: "#e5c690",
    night: true,
  },
  {
    id: "cobre",
    label: "Cobre",
    deep: "#26303b",
    paper: "#ebebdd",
    detail: "#9a694e",
    night: true,
  },
  {
    id: "azafran",
    label: "Azafrán",
    deep: "#1f3b60",
    paper: "#f5ead8",
    detail: "#ffc24f",
    night: false,
  },
  {
    id: "venecia",
    label: "Venecia",
    deep: "#16587b",
    paper: "#f5eedd",
    detail: "#84b3ce",
    night: false,
  },
  {
    id: "pandora",
    label: "Pandora",
    deep: "#3c5662",
    paper: "#e9f1f2",
    detail: "#7ea9bc",
    shade: "#94b6be",
    panel: "#b6c9ca",
    night: false,
  },
];

export const themeIds = [
  ...basics.map((t) => t.id),
  "custom",
  ...palettes.flatMap((p) => [p.id, p.id + "-alt"]),
];

export function paletteFor(id: string) {
  const p = palettes.find((p) => p.id === id || p.id + "-alt" === id);
  if (!p) return;
  const dark = id === p.id ? p.night : !p.night;
  const bg = dark ? p.deep : p.paper;
  const ink = dark ? p.paper : p.deep;
  return {
    ...p,
    dark,
    bg,
    ink,
    panel:
      !dark && p.panel
        ? p.panel
        : `color-mix(in srgb, ${p.shade ?? p.detail} ${dark ? 14 : 17}%, ${bg})`,
    // El cobre y los azules claros necesitan más contraste en textos pequeños.
    accent: dark
      ? `color-mix(in srgb, ${p.detail} 22%, ${ink})`
      : (p.brand ?? p.deep),
  };
}

export function oppositeTheme(id: string) {
  const p = paletteFor(id);
  if (p) return p.id === id ? id + "-alt" : p.id;
  return id === "dark" || id === "amoled" ? "light" : "dark";
}
