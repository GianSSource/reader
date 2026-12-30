import "./bookOpening.css";

// Use the visible jacket, never a second read from the NAS or a copy of the reader.
export function startBookOpening(id: number, title: string, onEnd: () => void) {
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  if (motion.matches || document.hidden || !Element.prototype.animate) return;

  const key = `[data-book="${id}"]`;
  const scope = document.activeElement?.closest(key);
  const selector = ".cover, .jacket, .volume, .flowCover.front, .jacket96, .miniBook";
  const source = document.querySelector<HTMLElement>(`.sheet96[open] [data-jacket="${id}"]`)
    ?? scope?.querySelector<HTMLElement>(selector)
    ?? document.querySelector<HTMLElement>(`${key} :is(${selector})`);
  if (!source) return;
  const rect = source.getBoundingClientRect();
  const { innerWidth: w, innerHeight: h } = window;
  if (!rect.width || !rect.height || rect.bottom <= 0 || rect.right <= 0 ||
      rect.top >= h || rect.left >= w) return;

  const stage = document.createElement("div");
  stage.className = "bookOpening";
  stage.setAttribute("aria-hidden", "true");
  const veil = document.createElement("div");
  const jacket = document.createElement("div");
  veil.className = "openingVeil";
  jacket.className = "openingJacket";
  const art = source.querySelector("img");
  const color = getComputedStyle(source).backgroundColor;
  if (color !== "rgba(0, 0, 0, 0)") jacket.style.backgroundColor = color;
  if (art?.naturalWidth) {
    const image = new Image();
    image.alt = "";
    image.src = art.currentSrc || art.src;
    image.style.objectFit = getComputedStyle(art).objectFit;
    jacket.append(image);
  } else {
    jacket.textContent = title;
  }
  const height = Math.min(h * .77, w * .84, 840);
  const width = height * Math.min(.85, Math.max(.55, rect.width / rect.height));
  jacket.style.width = width + "px";
  jacket.style.height = height + "px";
  stage.append(veil, jacket);
  document.body.append(stage);

  const hidden = source.animate({ opacity: [0, 0] }, { duration: 1, fill: "forwards" });
  const center = `translate(${(w-width)/2}px, ${(h-height)/2}px)`;
  const start = `translate(${rect.left}px, ${rect.top+(rect.height-height)/2}px) scale(${rect.width/width}, ${rect.height/height})`;
  const approach = jacket.animate([
    { transform: start },
    { transform: center },
  ], { duration: 340, easing: "cubic-bezier(.2,.72,.24,1)", fill: "forwards" });
  const dim = veil.animate({ opacity: [0, 1] }, { duration: 285, fill: "forwards" });

  const events = new AbortController();
  const cancel = () => {
    if (events.signal.aborted) return;
    events.abort();
    onEnd();
    hidden.cancel();
    for (const animation of stage.getAnimations({ subtree: true })) animation.cancel();
    stage.remove();
  };
  // Input always takes priority, including a quick return to the library.
  for (const type of ["pointerdown", "keydown", "wheel", "resize", "pagehide"]) {
    window.addEventListener(type, cancel, { capture: true, passive: true, signal: events.signal });
  }
  motion.addEventListener("change", cancel, { signal: events.signal });
  document.addEventListener("visibilitychange", cancel, { signal: events.signal });

  async function reveal() {
    if (events.signal.aborted) return;
    await approach.finished;
    if (events.signal.aborted) return;
    const turn = (angle: number, scale: number) =>
      `${center} perspective(${width * 3}px) rotateY(${angle}deg) scale(${scale})`;
    veil.animate({ opacity: [1, 0] }, { duration: 320, easing: "ease-out", fill: "forwards" });
    await jacket.animate([
      { transform: turn(0, 1), opacity: 1 },
      { transform: turn(-49, 1.09), opacity: .96, offset: .56 },
      { transform: turn(-90, 1.16), opacity: 0 },
    ], { duration: 370, easing: "cubic-bezier(.38,0,.2,1)", fill: "forwards" }).finished;
  }
  return { cancel, coverReader: () => dim.finish(), reveal: () => void reveal().then(cancel, cancel) };
}
