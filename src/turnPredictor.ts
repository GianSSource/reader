// Follow consecutive turns only. Jumps, changes of direction and rapid scrubbing
// must not issue speculative NAS reads.
export class TurnPredictor {
  private previous = -1;
  private time = 0;
  private direction = 0;
  private interval = 0;

  observe(position: number, stride: number, now = performance.now()) {
    const delta = position - this.previous;
    const elapsed = now - this.time;
    const step = Math.sign(delta);
    const adjacent = this.previous >= 0 && Math.abs(delta) === stride;
    this.previous = position;
    this.time = now;
    if (!adjacent || elapsed < 180 || step !== this.direction) {
      this.direction = adjacent ? step : 0;
      this.interval = 0;
      return;
    }
    this.interval = this.interval
      ? this.interval * 0.65 + elapsed * 0.35
      : elapsed;
    const delay = Math.round(
      Math.min(1200, Math.max(80, this.interval * 0.24)),
    );
    return { next: position + stride * step, delay };
  }
}
