import {
  BookOpen,
  ChartColumn,
  Heart,
  LibraryBig,
  Quote,
  Sparkles,
} from "lucide-svelte";

export const modules = [
  { id: "reading", label: "Continuar leyendo", icon: BookOpen },
  { id: "goal", label: "Meta de lectura", icon: ChartColumn },
  { id: "latest", label: "Añadidos recientemente", icon: LibraryBig },
  { id: "picks", label: "Recomendaciones", icon: Sparkles },
  { id: "quote", label: "Cita destacada", icon: Quote },
  { id: "favorites", label: "Favoritos", icon: Heart },
];
export const byId = Object.fromEntries(modules.map((m) => [m.id, m]));
export const titleOf = (id: string) => byId[id].label;
export const layouts: Record<string, string[]> = {
  Lector: ["reading", "goal", "latest", "picks", "quote"],
  Minimalista: ["reading", "latest"],
  Completo: modules.map((m) => m.id),
};
const key = (profile: string) => "yachay.home.1." + profile;
export function loadHome(profile: string): string[] {
  try {
    const ids = JSON.parse(localStorage.getItem(key(profile)) ?? "null");
    if (Array.isArray(ids)) {
      const valid = ids.filter(
        (id) => typeof id === "string" && Object.hasOwn(byId, id),
      );
      if (!ids.length || valid.length) return [...new Set<string>(valid)];
    }
  } catch {
    /* Fall back to Lector if local preferences are damaged. */
  }
  return [...layouts.Lector];
}
export function saveHome(profile: string, ids: string[]) {
  localStorage.setItem(key(profile), JSON.stringify(ids));
}

// Keep source order. Pair wide cards with compact ones and fill incomplete rows.
export function spans(ids: string[]) {
  const wide = (id: string) => ["reading", "latest", "favorites"].includes(id);
  const result: number[] = [];
  for (let i = 0; i < ids.length; i++) {
    const a = ids[i],
      b = ids[i + 1];
    if (
      !b ||
      a === "quote" ||
      b === "quote" ||
      (a === "reading" && wide(b)) ||
      (b === "reading" && wide(a))
    ) {
      result.push(6);
    } else {
      const size = wide(a) === wide(b) ? 3 : wide(a) ? 4 : 2;
      result.push(size, 6 - size);
      i++;
    }
  }
  return result;
}
