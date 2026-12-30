export const groups = {
  sections: { name: "Secciones", effects: { fade: "Fundido", sweep: "Barrido vertical" } },
  themes: { name: "Temas", effects: { fade: "Fundido", sweep: "Barrido horizontal" } },
  micro: { name: "Microinteracciones", effects: { full: "Elevación y brillo", lift: "Solo elevación" } },
};
export type Group = keyof typeof groups;
export type Motion = { effect: string; speed: number; intensity: number };
export function defaults(group: Group): Motion {
  return { effect: group === "micro" ? "full" : "fade", speed: 1, intensity: 100 };
}
function read(group: Group) {
  const result = defaults(group);
  try {
    const data = JSON.parse(localStorage.getItem("yachay.motion." + group) || "{}");
    if (data.effect === "none" || (typeof data.effect === "string" && Object.hasOwn(groups[group].effects, data.effect)))
      result.effect = data.effect;
    if (Number.isFinite(data.speed) && data.speed >= .5 && data.speed <= 2) result.speed = data.speed;
    if (Number.isFinite(data.intensity) && data.intensity >= 25 && data.intensity <= 125) result.intensity = data.intensity;
  } catch { /* Use defaults when storage is unavailable or malformed. */ }
  return result;
}

// Keep reads outside Svelte tracking so adjusting a slider never restarts navigation.
export const uiMotion = { sections: read("sections"), themes: read("themes"), micro: read("micro") };
const root = document.documentElement;
function applyMicro({ effect, speed, intensity }: Motion) {
  root.dataset.micro = effect;
  root.style.setProperty("--micro-time", String(effect === "none" ? 0 : 1 / speed));
  root.style.setProperty("--micro-amount", String(effect === "none" ? 0 : intensity / 100));
}
applyMicro(uiMotion.micro);
export function saveMotion(group: Group, value: Motion) {
  uiMotion[group] = { ...value };
  if (group === "micro") applyMicro(value);
  try {
    localStorage.setItem("yachay.motion." + group, JSON.stringify(value));
    return true;
  } catch { return false; }
}

export const easing = "cubic-bezier(.22,.75,.25,1)";
export function themeEasing(value: Motion) {
  // For stronger fades hold the previous palette longer, without a midpoint jump.
  return value.effect === "fade" && value.intensity > 100
    ? `cubic-bezier(.22,${.75 - (value.intensity - 100) / 100},.25,1)` : easing;
}
export function sectionFrames(value: Motion) {
  const amount = value.intensity / 100;
  const opacity = 1 - .76 * amount;
  return value.effect === "sweep"
    ? [{ opacity, clipPath: `inset(0 0 ${72 * amount}% 0)` }, { opacity: 1, clipPath: "inset(0)" }]
    : [{ opacity }, { opacity: 1 }];
}

let current: ViewTransition | undefined;
export function animateTheme(update: () => Promise<void>) {
  const { speed, effect, intensity } = uiMotion.themes;
  root.dataset.themeMotion = effect;
  root.style.setProperty("--theme-easing", themeEasing(uiMotion.themes));
  root.style.setProperty("--theme-duration", 220 / speed + "ms");
  root.style.setProperty("--theme-strength", String(intensity / 100));
  const transition = document.startViewTransition(update);
  current = transition;
  const clear = () => {
    if (current !== transition) return;
    current = undefined;
    delete root.dataset.themeMotion;
    root.style.removeProperty("--theme-easing");
    root.style.removeProperty("--theme-strength");
    root.style.removeProperty("--theme-duration");
  };
  void transition.finished.then(clear, clear);
  void transition.ready.catch(() => {});
}
