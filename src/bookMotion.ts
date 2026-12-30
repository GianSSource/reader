export const effects = {
  fold: "Giro 3D",
  zoom: "Zoom suave",
  slide: "Deslizamiento",
  none: "Sin animación",
};
export type BookMotion = { effect: keyof typeof effects; speed: number; intensity: number };
export const defaults: BookMotion = { effect: "fold", speed: 1, intensity: 100 };

export function motionKey(returning: boolean) {
  return returning ? "yachay.bookClose" : "yachay.bookOpen";
}
export function readMotion(returning: boolean): BookMotion {
  try {
    const value = JSON.parse(localStorage.getItem(motionKey(returning)) || "{}");
    return {
      effect: typeof value.effect === "string" && Object.hasOwn(effects, value.effect) ? value.effect : defaults.effect,
      speed: Number.isFinite(value.speed) && value.speed >= .5 && value.speed <= 2
        ? value.speed : defaults.speed,
      intensity: Number.isFinite(value.intensity) && value.intensity >= 25 && value.intensity <= 125
        ? value.intensity : defaults.intensity,
    };
  } catch {
    return { ...defaults };
  }
}

// The preview and the reader use the same keyframes. Only the reader waits for the page.
export function animateCover(
  jacket: HTMLElement, veil: HTMLElement, start: string, center: string, width: number,
  returning: boolean, settings: BookMotion, cancel: () => void,
) {
  const strength = settings.intensity / 100;
  const ms = (duration: number) => duration / settings.speed;
  function pose(progress: number) {
    const amount = progress * strength;
    if (settings.effect === "slide") return `${center} translateX(${-80 * amount}%)`;
    if (settings.effect === "zoom") return `${center} translateX(${-20 * amount}%) scale(${1 + .4 * amount})`;
    const angle = -90 * progress * Math.min(1, strength);
    return `${center} perspective(${width * 3 / strength}px) rotateY(${angle}deg) scale(${1 + .16 * amount})`;
  }
  const middle = settings.effect === "fold" ? .96 : .62;
  const fold = [
    { transform: pose(0), opacity: 1 },
    { transform: pose(.55), opacity: middle, offset: .56 },
    { transform: pose(1), opacity: 0 },
  ];
  if (returning) {
    veil.animate({ opacity: [1, 0] }, { delay: ms(210), duration: ms(340), fill: "both" });
    const landing = jacket.animate([
      { ...fold[2], offset: 0, easing: "ease-in" },
      { ...fold[1], offset: .19, easing: "ease-out" },
      { ...fold[0], offset: .44, easing: "cubic-bezier(.32,0,.18,1)" },
      { transform: start, opacity: 1, offset: 1 },
    ], { duration: ms(610), fill: "both" });
    void landing.finished.then(cancel, cancel);
    return { cancel };
  }
  const approach = jacket.animate([{ transform: start }, { transform: center }],
    { duration: ms(340), easing: "cubic-bezier(.2,.72,.24,1)", fill: "forwards" });
  const dim = veil.animate({ opacity: [0, 1] }, { duration: ms(285), fill: "forwards" });
  async function reveal() {
    await approach.finished;
    if (!jacket.isConnected || approach.playState === "idle") return;
    veil.animate({ opacity: [1, 0] }, { duration: ms(320), easing: "ease-out", fill: "forwards" });
    await jacket.animate(fold, { duration: ms(370), easing: "cubic-bezier(.38,0,.2,1)", fill: "forwards" }).finished;
  }
  return { cancel, coverReader: () => dim.finish(), reveal: () => void reveal().then(cancel, cancel) };
}
