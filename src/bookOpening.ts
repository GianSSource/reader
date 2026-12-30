import "./bookOpening.css";

// Keep only the visible artwork and its origin, never a reference to the library DOM.
const covers = ".cover, .jacket, .volume, .flowCover.front, .jacket96, .miniBook, .strip96 img, .picks96 img";
export function bookOrigin(id: number) {
  const key = `[data-book="${id}"]`;
  const scope = document.activeElement?.closest(key);
  const source = document.querySelector<HTMLElement>(`.sheet96[open] [data-jacket="${id}"]`)
    ?? scope?.querySelector<HTMLElement>(covers)
    ?? document.querySelector<HTMLElement>(`${key} :is(${covers})`);
  if (!source) return;
  const image = source.querySelector("img");
  return {
    id,
    recent: !!source.closest(".readingSlide"),
    image: image?.currentSrc || image?.src || "",
  };
}
export type Origin = NonNullable<ReturnType<typeof bookOrigin>>;

export function canAnimateBook() {
  return !matchMedia("(prefers-reduced-motion: reduce)").matches &&
    !document.hidden && !!Element.prototype.animate;
}

export function startBookOpening(origin: Origin, title: string, onEnd: () => void, returning = false) {
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  if (!canAnimateBook()) return;
  const key = `[data-book="${origin.id}"]`;
  const source = (!returning && document.querySelector<HTMLElement>(`.sheet96[open] [data-jacket="${origin.id}"]`))
    || document.querySelector<HTMLElement>(origin.recent ? `.readingSlide${key} .jacket` : `.card${key} .cover`)
    || document.querySelector<HTMLElement>(`${key} :is(${covers})`);
  if (!source) return;
  if (returning) {
    const shelf = source.closest<HTMLElement>(".shelf");
    if (shelf) {
      const bounds = source.getBoundingClientRect();
      const top = shelf.querySelector(".libraryHeading, .catalogHead")?.getBoundingClientRect().bottom
        ?? shelf.getBoundingClientRect().top;
      if (bounds.top < top || bounds.bottom > shelf.getBoundingClientRect().bottom)
        source.scrollIntoView({ block: "center", behavior: "instant" });
    }
  }
  const rect = source.getBoundingClientRect();
  const { innerWidth: w, innerHeight: h } = window;
  if (!rect.width || !rect.height || rect.bottom <= 0 || rect.right <= 0 ||
      rect.top >= h || rect.left >= w) return;

  const stage = document.createElement("div");
  stage.className = returning ? "bookOpening returning" : "bookOpening";
  stage.setAttribute("aria-hidden", "true");
  const veil = document.createElement("div");
  const jacket = document.createElement("div");
  veil.className = "openingVeil";
  jacket.className = "openingJacket";
  const art = source instanceof HTMLImageElement ? source : source.querySelector("img");
  const color = getComputedStyle(source).backgroundColor;
  if (color !== "rgba(0, 0, 0, 0)") jacket.style.backgroundColor = color;
  if (origin.image) {
    const image = new Image();
    image.alt = "";
    image.src = origin.image;
    image.style.objectFit = art ? getComputedStyle(art).objectFit : "contain";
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

  const turn = (angle: number, scale: number) =>
    `${center} perspective(${width * 3}px) rotateY(${angle}deg) scale(${scale})`;
  const fold = [
    { transform: turn(0, 1), opacity: 1 },
    { transform: turn(-49, 1.09), opacity: .96, offset: .56 },
    { transform: turn(-90, 1.16), opacity: 0 },
  ];
  if (returning) {
    stage.dataset.book = String(origin.id);
    veil.animate({ opacity: [1, 0] }, { delay: 210, duration: 340, fill: "both" });
    const landing = jacket.animate([
      { ...fold[2], offset: 0, easing: "ease-in" },
      { ...fold[1], offset: .19, easing: "ease-out" },
      { ...fold[0], offset: .44, easing: "cubic-bezier(.32,0,.18,1)" },
      { transform: start, opacity: 1, offset: 1 },
    ], { duration: 610, fill: "both" });
    void landing.finished.then(cancel, cancel);
    return { cancel };
  }

  const approach = jacket.animate([
    { transform: start },
    { transform: center },
  ], { duration: 340, easing: "cubic-bezier(.2,.72,.24,1)", fill: "forwards" });
  const dim = veil.animate({ opacity: [0, 1] }, { duration: 285, fill: "forwards" });

  async function reveal() {
    if (events.signal.aborted) return;
    await approach.finished;
    if (events.signal.aborted) return;
    veil.animate({ opacity: [1, 0] }, { duration: 320, easing: "ease-out", fill: "forwards" });
    await jacket.animate(fold, { duration: 370, easing: "cubic-bezier(.38,0,.2,1)", fill: "forwards" }).finished;
  }
  return { cancel, coverReader: () => dim.finish(), reveal: () => void reveal().then(cancel, cancel) };
}
