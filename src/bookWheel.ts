// Keep gesture state local to the mounted carousel.
export function bookWheel(enabled: () => boolean, move: (delta: number) => void) {
  return function attach(node: HTMLElement) {
    let last = -Infinity;
    let distance = 0;
    let turned = false;
    function wheel(event: WheelEvent) {
      if (!enabled() || event.defaultPrevented ||
          event.ctrlKey || event.metaKey || event.altKey) return;
      const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 32
        : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? node.clientWidth : 1;
      const delta = (Math.abs(event.deltaX) > Math.abs(event.deltaY)
        ? event.deltaX : event.deltaY) * unit;
      if (!delta) return;
      event.preventDefault();
      // Treat momentum as one gesture, but allow an immediate reversal.
      if (event.timeStamp - last > 150 || delta * distance < 0) {
        distance = 0;
        turned = false;
      }
      last = event.timeStamp;
      if (turned) return;
      distance += delta;
      if (Math.abs(distance) < 28) return;
      turned = true;
      move(Math.sign(distance));
    }
    node.addEventListener("wheel", wheel, { passive: false });
    return () => node.removeEventListener("wheel", wheel);
  };
}
