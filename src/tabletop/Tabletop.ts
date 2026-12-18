import { key, type Hex } from '../engine/hex';
import type { Edge, GameEvent, GameState } from '../engine/types';
import { Board, type Highlight } from './board/Board';
import { TableCamera } from './camera';
import { Clock } from './clock';
import { Pieces } from './pieces/Pieces';
import { Stage } from './render/stage';
import { TAG_HEIGHT, toWorld } from './world';

export type { Highlight };

/** How long play pauses on events shown in the interface, in milliseconds. A draw waits for its cards to flip. */
const PANEL_PAUSE = { order: 400, turn: 400, draw: 950, shuffle: 600 };

/**
 * The game table in 3D: the board (the map) and the pieces (the miniatures), seen from a fixed angled camera.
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
  private state: GameState | null = null;
  private alive = true;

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

  /** Draws a state immediately. */
  show(s: GameState) {
    if (!this.alive) return;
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

  /** Turns pointer events on the canvas into hexes, for clicks and hovering. */
  private listen(canvas: HTMLCanvasElement) {
    let over: string | null = null;
    canvas.addEventListener('pointerdown', (e) => this.onHex(this.camera.hexAt(e.clientX, e.clientY, canvas)));
    canvas.addEventListener('pointermove', (e) => {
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
