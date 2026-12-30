import { ArrowRightLeft, Ban, BookOpen, Layers } from "lucide-svelte";
import { pagePreferences } from "./advanced";

export const effects = [
  { id: "curl", label: "Hoja 3D", icon: BookOpen },
  { id: "turn", label: "Giro", icon: BookOpen },
  { id: "slide", label: "Deslizar", icon: ArrowRightLeft },
  { id: "fade", label: "Fundido", icon: Layers },
  { id: "none", label: "Sin efecto", icon: Ban },
] as const;

// One live preference per format, including changes from reading profiles and NAS sync.
export const preferences = $state({
  epub: pagePreferences("epub"),
  pdf: pagePreferences("pdf"),
});
