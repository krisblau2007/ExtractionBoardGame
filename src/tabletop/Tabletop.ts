import { key, type Hex } from '../engine/hex';
import type { Edge, GameEvent, GameState } from '../engine/types';
import { Board, type Highlight } from './board/Board';
import { TableCamera } from './camera';
import { Clock } from './clock';
import { Pieces } from './pieces/Pieces';
import { Stage } from './render/stage';
import { TAG_HEIGHT, toWorld } from './world';

export type { Highlight };

/** How far, in pixels, the pointer moves before a press becomes a drag. */
const DRAG_START = 6;
/** How much dragging with the right button turns the view: a full turn for about 1050 pixels. */
const TURN_PER_PIXEL = 0.006;

/** How long play pauses on events shown in the interface, in milliseconds. A draw waits for its cards to flip. */
const PANEL_PAUSE = { order: 400, turn: 400, draw: 950, shuffle: 600 };

/**
 * The game table in 3D: the board (the map) and the pieces (the miniatures), seen from an angled camera that the
 * player can zoom, move and turn.
 * This is what the interface talks to. It owns what both sides share (the renderer, the camera, the clock and the
 * HTML layer), hands each side the states and events it draws, and settles anything that needs both, such as loot
 * stepping aside for a miniature. The board and the pieces never talk to each other, and none of it knows the rules.
 */
export class Tabletop {
  onHex: (h: Hex) => void = () => {};
  /** Called when the pointer reaches a different hex, or with null when it leaves the board. */
  onHover: (h: Hex | null) => void = () => {};
  private clock = new Clock();
  private camera = new TableCamera();
  private stage: Stage;
  /** Health bars, badges and floating numbers, laid over the canvas. */
  private layer = document.createElement('div');
  private board = new Board();
  private pieces: Pieces;
  /** What is drawn: the game's state, or with `peek` on, the whole floor. */
  private state: GameState | null = null;
  private real: GameState | null = null;
  private peeking = false;
  private alive = true;
  /** Shown once the player has zoomed, moved or turned the view. */
  private resetButton = document.createElement('button');
  /** How to zoom, move and turn: a tutorial tip. */
  private hint = document.createElement('div');
  private keys = (e: KeyboardEvent) => this.onKey(e);

  static async create(host: HTMLElement): Promise<Tabletop> {
    return new Tabletop(host);
  }

  private constructor(host: HTMLElement) {
    this.stage = new Stage(host, this.camera.view);
    this.layer.className = 'board-overlay';
    host.appendChild(this.layer);
    this.pieces = new Pieces(this.layer, this.clock, (p) => this.camera.toScreen(p, this.stage.canvas));
    this.stage.scene.add(this.board.root, this.pieces.root);
    // The sun's shadows cover whatever the camera frames.
    this.camera.onFramed = (center, size) => this.stage.lightArea(center, size);
    this.resetButton.className = 'view-reset';
    this.resetButton.textContent = 'Reset view';
    this.resetButton.title = 'Show every revealed room again, facing north.';
    this.resetButton.hidden = true;
    this.resetButton.addEventListener('click', () => this.camera.reset());
    this.hint.className = 'view-hint';
    this.hint.textContent = 'Drag to move · Scroll to zoom · Right-drag (or Q and E) to turn';
    this.layer.append(this.resetButton, this.hint);
    this.camera.onMoved = (framed) => { this.resetButton.hidden = framed; };
    addEventListener('keydown', this.keys);
    this.listen(this.stage.canvas);
    this.clock.start((ms, now) => {
      this.camera.fit(ms);
      this.board.pulse(now);
      this.stage.render();
      this.pieces.placeOverlay();
    });
  }

  destroy() {
    this.alive = false;
    removeEventListener('keydown', this.keys);
    this.clock.stop();
    this.pieces.destroy();
    this.stage.destroy();
    this.layer.remove();
  }

  /** Where a hex is on screen, in page coordinates: the top of a miniature standing on it. */
  screenOf(h: Hex) {
    if (!this.alive) return { x: 0, y: 0 };
    const canvas = this.stage.canvas;
    const p = this.camera.toScreen(toWorld(h).setY(TAG_HEIGHT - 0.2), canvas);
    const box = canvas.getBoundingClientRect();
    return { x: box.left + p.x, y: box.top + p.y };
  }

  /** Several highlights can share a hex, such as an enemy's reach outline over its attack shade. */
  highlight(hexes: Iterable<readonly [string, Highlight]>) {
    // After a live code reload, React can still hold the old, destroyed tabletop for a moment.
    if (!this.alive) return;
    this.board.highlight(hexes);
  }

  /** Labels units over their health bars, such as the targets an attack would hit with disadvantage. */
  markEdges(edges: Map<string, Edge>) {
    if (!this.alive) return;
    this.pieces.markEdges(edges);
  }

  /**
   * For testing: draws every room as if its door were open, with the enemies in it, to see the whole floor at once.
   * Only the drawing changes. The game still knows nothing about rooms not yet revealed.
   */
  peek(on: boolean) {
    this.peeking = on;
    if (this.real) this.show(this.real);
  }

  /** Shows or hides the line explaining how to zoom, move and turn the view (the "Show tutorial tool tips" setting). */
  showHint(on: boolean) {
    this.hint.hidden = !on;
  }

  /** Draws a state immediately. */
  show(real: GameState) {
    if (!this.alive) return;
    this.real = real;
    const s = this.peeking ? wholeFloor(real) : real;
    this.state = s;
    this.board.show(s);
    this.camera.show(s.tiles);
    this.pieces.show(s);
    // Loot steps aside for a miniature standing on it, so it stays in sight.
    const standing = [s.hero, ...s.enemies].filter((u) => u.hp > 0);
    this.board.placeLoot(new Set(standing.map((u) => key(u.at))));
  }

  /**
   * Animates from the state on screen to `next`. Turn order, modifier draws and shuffles are not drawn on the table:
   * they go to `onPanel` as they come up, for the interface to show, with a pause to see them.
   */
  async play(events: GameEvent[], next: GameState, onPanel: (e: GameEvent) => void) {
    for (const e of events) {
      if (!this.alive) return;
      if (e.t === 'order' || e.t === 'turn' || e.t === 'draw' || e.t === 'shuffle') {
        onPanel(e);
        await this.clock.wait(PANEL_PAUSE[e.t]);
      } else if (e.t === 'reveal') {
        // A room opening changes both the map and who is on it.
        this.show(next);
      } else {
        await this.pieces.play(e);
      }
    }
    if (this.alive) this.show(next);
  }

  /** Q and E turn the view, unless the player is typing or a window is open. */
  private onKey(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || !this.alive) return;
    const el = e.target as HTMLElement | null;
    if (el?.closest('input, textarea, select') || document.querySelector('dialog[open]')) return;
    const k = e.key.toLowerCase();
    if (k === 'q') this.camera.rotate(-1);
    else if (k === 'e') this.camera.rotate(1);
  }

  /**
   * Turns pointer events on the canvas into hexes, for clicks and hovering, and moves the view:
   * - Dragging with the left (or middle) button moves the table. A left press that barely moves is a click on a hex,
   *   which happens on release, so a drag never clicks.
   * - Dragging with the right button turns the view around the middle of the screen.
   * - The scroll wheel zooms toward the pointer.
   */
  private listen(canvas: HTMLCanvasElement) {
    let over: string | null = null;
    let press: { button: number; x: number; y: number; lastX: number; lastY: number; moved: boolean } | null = null;
    canvas.addEventListener('pointerdown', (e) => {
      if (press || e.button > 2) return;
      press = { button: e.button, x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, moved: false };
      canvas.setPointerCapture(e.pointerId);
      if (e.button !== 0) e.preventDefault();
    });
    canvas.addEventListener('pointerup', (e) => {
      if (!press || e.button !== press.button) return;
      const click = press.button === 0 && !press.moved;
      press = null;
      canvas.releasePointerCapture(e.pointerId);
      if (click) this.onHex(this.camera.hexAt(e.clientX, e.clientY, canvas));
    });
    canvas.addEventListener('pointercancel', () => { press = null; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      // Lines (some mice) or pixels (most), as roughly one step per notch of the wheel.
      const steps = e.deltaY / (e.deltaMode === 1 ? 3 : 100);
      this.camera.zoomAt(Math.max(-3, Math.min(3, steps)), e.clientX, e.clientY, canvas);
    }, { passive: false });
    canvas.addEventListener('pointermove', (e) => {
      if (press) {
        // A few pixels of wobble while clicking is still a click.
        if (!press.moved && Math.hypot(e.clientX - press.x, e.clientY - press.y) > DRAG_START) press.moved = true;
        if (press.moved) {
          if (press.button === 2) this.camera.turnBy((e.clientX - press.lastX) * TURN_PER_PIXEL);
          else this.camera.drag(press.lastX, press.lastY, e.clientX, e.clientY, canvas);
          press.lastX = e.clientX;
          press.lastY = e.clientY;
        }
      }
      const at = this.camera.hexAt(e.clientX, e.clientY, canvas);
      const h = this.state?.tiles[key(at)]?.revealed ? at : null;
      const k = h && key(h);
      if (k === over) return;
      over = k;
      this.onHover(h);
      this.board.hover(h);
    });
    canvas.addEventListener('pointerleave', () => {
      over = null;
      this.onHover(null);
      this.board.hover(null);
    });
  }
}

/** The state with every tile revealed and every hidden enemy standing in its room. */
const wholeFloor = (s: GameState): GameState => ({
  ...s,
  tiles: Object.fromEntries(Object.entries(s.tiles).map(([k, t]) => [k, { ...t, revealed: true }])),
  enemies: [...s.enemies, ...s.hidden],
});
