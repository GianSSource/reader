import { captureSpread } from "./spreadCurl";

// Freeze only the outgoing view. The live page remains selectable and can
// immediately receive another wheel event while the curved back is in flight.
export function captureLeaf(view: HTMLElement, delta: number, double: boolean) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (double) return captureSpread(view, delta);
  const host = document.createElement("div");
  host.className = "leafScene";
  host.inert = true;
  host.setAttribute("aria-hidden", "true");
  const front = view.cloneNode(true) as HTMLElement;
  front.querySelectorAll(".textLayer").forEach((el) => el.remove());
  const originals = view.querySelectorAll("canvas");
  front.querySelectorAll("canvas").forEach((canvas, i) => {
    const source = originals[i];
    const scale = Math.min(
      1,
      (devicePixelRatio * view.clientHeight) / source.height,
    );
    canvas.width = Math.ceil(source.width * scale);
    canvas.height = Math.ceil(source.height * scale);
    canvas
      .getContext("2d")
      ?.drawImage(source, 0, 0, canvas.width, canvas.height);
  });
  const shadow = document.createElement("div");
  const fold = document.createElement("div");
  shadow.className = "leafShadow";
  fold.className = "leafFold";
  const strips = Array.from({ length: 20 }, () => {
    const panel = document.createElement("i");
    fold.append(panel);
    return panel;
  });
  host.append(front, shadow, fold);
  view.after(host);
  front.scrollLeft = view.scrollLeft;
  front.scrollTop = view.scrollTop;
  const w = view.clientWidth,
    h = view.clientHeight;
  const direction = Math.sign(delta);
  const origin = direction > 0 ? w : 0;
  shadow.style.background =
    "linear-gradient(" + (direction > 0 ? 90 : 270) + "deg, #0006, #0000)";
  let frame = 0;
  function cancel() {
    cancelAnimationFrame(frame);
    host.remove();
    for (const canvas of front.querySelectorAll("canvas")) canvas.width = 0;
    front.replaceChildren();
    host.replaceChildren();
  }
  function play(duration: number, intensity: number) {
    const amount = intensity / 100;
    const start = performance.now();
    function draw(now: number) {
      const t = Math.min(1, Math.max(0, (now - start) / duration));
      if (t === 1 || !host.isConnected) return cancel();
      const progress = (1 - Math.cos(Math.PI * t)) / 2;
      const lift = Math.sin(Math.PI * progress) * amount;
      const edge = origin - direction * progress * w;
      const tilt = direction * lift * Math.min(0.115, (w / h) * 0.15);
      const top = edge + (h * tilt) / 2,
        bottom = edge - (h * tilt) / 2;
      const fixed = direction > 0 ? 0 : w;
      front.style.clipPath =
        "polygon(" +
        fixed +
        "px 0," +
        top +
        "px 0," +
        bottom +
        "px 100%," +
        fixed +
        "px 100%)";
      fold.style.transform =
        "translateX(" + edge + "px) rotateZ(" + Math.atan(tilt) + "rad)";
      const shade = Math.max(1, lift * w * 0.16);
      shadow.style.width = shade + "px";
      shadow.style.transform =
        "translateX(" +
        (direction > 0 ? edge : edge - shade) +
        "px) rotateZ(" +
        Math.atan(tilt) +
        "rad)";
      // Integrate connected tangents across the bent sheet. Projecting the
      // shared endpoints keeps neighboring strips joined at every angle.
      const length = (progress * w) / strips.length;
      let x = 0,
        z = 0;
      const light = (u: number) => {
        const shade =
          0.32 * Math.exp(-14 * u) +
          0.14 * u * u -
          0.14 * Math.sin(Math.PI * u);
        return shade > 0
          ? "rgba(0,0,0," + shade + ")"
          : "rgba(255,255,255," + -shade + ")";
      };
      for (let i = 0; i < strips.length; i++) {
        const u = (i + 0.5) / strips.length;
        const angle = Math.min(Math.PI / 2, lift * (1.42 * Math.exp(-5 * u) + 0.08 - 0.43 * u));

        const panel = strips[i];
        panel.style.width = length + 0.75 + "px";
        panel.style.backgroundImage =
          "linear-gradient(90deg," +
          light(i / strips.length) +
          "," +
          light((i + 1) / strips.length) +
          ")";
        panel.style.transform =
          "translate3d(" +
          x +
          "px,0," +
          z +
          "px) rotateY(" +
          (direction === 1 ? Math.PI + angle : -angle) +
          "rad)";
        x -= direction * Math.cos(angle) * length;
        z += Math.sin(angle) * length;
      }
      frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
  }
  return { play, cancel };
}
