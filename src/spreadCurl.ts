// A spread changes from A | B to C | D. A stays down while B turns to reveal
// C on its reverse. D is already visible underneath, in the live reader.
export function captureSpread(view: HTMLElement, delta: number) {
  const direction = Math.sign(delta);
  const forward = direction > 0;
  const scene = document.createElement("div");
  scene.className = "leafScene spreadScene";
  scene.inert = true;
  scene.setAttribute("aria-hidden", "true");
  const width = view.clientWidth;
  const height = view.clientHeight;
  scene.style.perspective = Math.max(width * 2.4, height * 1.8) + "px";
  view.after(scene);

  function face(role: string, right: boolean) {
    const side = document.createElement("div");
    side.className = "spreadSide " + role;
    side.dataset.side = right ? "right" : "left";
    scene.append(side);

    if (view.classList.contains("pdf")) {
      // Copy only visible pixels. Do not clone PDF.js selection layers or
      // keep a zoomed canvas alive after the page buffer changes.
      const canvas = document.createElement("canvas");
      const ratio = Math.min(devicePixelRatio, 2);
      canvas.width = Math.ceil(width / 2 * ratio);
      canvas.height = Math.ceil(height * ratio);
      const context = canvas.getContext("2d")!;
      context.scale(canvas.width / (width / 2), canvas.height / height);
      const area = view.getBoundingClientRect();
      const start = area.left + (right ? width / 2 : 0);
      for (const page of view.querySelectorAll("canvas")) {
        const rect = page.getBoundingClientRect();
        if (rect.right <= start || rect.left >= start + width / 2) continue;
        context.drawImage(page, rect.left - start, rect.top - area.top, rect.width, rect.height);
      }
      side.classList.add("spreadPdf");
      canvas.style.filter = view.style.filter;
      side.append(canvas);
    } else {
      // Keep the original column width and scroll position. Each face clips
      // exactly one half of the spread, including in the settings preview.
      const copy = view.cloneNode(true) as HTMLElement;
      copy.style.width = "200%";
      copy.style.left = right ? "-100%" : "0";
      copy.style.right = "auto";
      side.append(copy);
      copy.scrollLeft = view.scrollLeft;
      copy.scrollTop = view.scrollTop;
    }
    return side;
  }

  const base = face("spreadBase", !forward);
  const front = face("spreadFront", forward);
  const shadow = document.createElement("div");
  shadow.className = "spreadShadow";
  scene.insertBefore(shadow, front);
  let frame = 0;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  function cancel() {
    cancelAnimationFrame(frame);
    motion.removeEventListener("change", cancel);
    window.removeEventListener("resize", cancel);
    scene.remove();
    // The reader can retain the cancel handle until the next turn.
    for (const canvas of scene.querySelectorAll("canvas")) canvas.width = 0;
    for (const side of scene.querySelectorAll(".spreadSide")) side.replaceChildren();
    scene.replaceChildren();
  }
  motion.addEventListener("change", cancel);
  window.addEventListener("resize", cancel);

  function play(duration: number, intensity: number) {
    if (!scene.isConnected || motion.matches) return cancel();
    const back = face("spreadBack", !forward);
    const amount = intensity / 100;
    const start = performance.now();
    function draw(now: number) {
      const t = Math.max(0, (now - start) / duration);
      if (t >= 1 || !scene.isConnected) return cancel();
      const progress = (1 - Math.cos(t * Math.PI)) / 2;
      const lift = Math.sin(progress * Math.PI) * amount;
      const reverse = progress >= .5;
      const visible = reverse ? back : front;
      const angle = direction * ((reverse ? 1 : 0) - progress) * 180;
      front.style.visibility = reverse ? "hidden" : "visible";
      back.style.visibility = reverse ? "visible" : "hidden";
      // The inner edge stays on the spine. Only the loose edge bends.
      visible.style.transform = `rotateY(${angle}deg) skewY(${direction * lift * 1.5}deg)`;
      visible.style.setProperty("--lift", String(lift));
      const bend = Math.min(width * .019, height * .025) * lift;
      const edge = visible.dataset.side === "right" ? width / 2 : 0;
      const inner = width / 2 - edge;
      const bow = edge + Math.sign(inner - edge) * bend;
      visible.style.clipPath = `path("M ${inner} 0 Q ${width/4} ${bend} ${edge} 0 Q ${bow} ${height/2} ${edge} ${height} Q ${width/4} ${height-bend} ${inner} ${height} Z")`;
      shadow.style.transform = `translateX(${direction * Math.cos(progress * Math.PI) * width * .42}px)`;
      shadow.style.opacity = String(.32 * lift);
      base.style.setProperty("--lift", String(lift));
      frame = requestAnimationFrame(draw);
    }
    draw(start);
  }
  return { play, cancel };
}
