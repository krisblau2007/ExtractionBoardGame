/**
 * The frame loop, and the tweens it drives. The board and the pieces share one clock, so their animations keep time
 * together and all stop when the tabletop is taken down.
 */
export class Clock {
  private tickers = new Set<(ms: number) => void>();
  private frame = 0;
  private last = 0;
  private stopped = false;

  /** Calls `draw` every frame, after moving every tween along. `ms` is the time since the last frame. */
  start(draw: (ms: number, now: number) => void) {
    const loop = (now: number) => {
      if (this.stopped) return;
      const ms = this.last ? Math.min(100, now - this.last) : 16;
      this.last = now;
      for (const tick of [...this.tickers]) tick(ms);
      draw(ms, now);
      this.frame = requestAnimationFrame(loop);
    };
    this.frame = requestAnimationFrame(loop);
  }

  stop() {
    this.stopped = true;
    cancelAnimationFrame(this.frame);
    this.tickers.clear();
  }

  /** Calls `step` every frame for `ms` milliseconds, with t going from 0 to 1, and resolves after t reaches 1. */
  tween(ms: number, step: (t: number) => void): Promise<void> {
    return new Promise((done) => {
      let spent = 0;
      const tick = (dt: number) => {
        spent += dt;
        const t = Math.min(1, spent / ms);
        step(t);
        if (t < 1) return;
        this.tickers.delete(tick);
        done();
      };
      if (!this.stopped) this.tickers.add(tick);
    });
  }

  wait(ms: number) {
    return this.tween(ms, () => {});
  }
}
