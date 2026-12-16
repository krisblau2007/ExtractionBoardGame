import { Application, Assets, Container, Graphics, Sprite, Text, type Texture } from 'pixi.js';
import exposedIcon from '../assets/exposed.png';
import { key, parseKey, round, type Hex } from '../engine/hex';
import type { Effect, GameEvent, GameState, PrepObject, Tile, Unit } from '../engine/types';

const SIZE = 44;
const COLORS = {
  floor: 0x33464c, line: 0x1a2529, rock: 0x6f7f82, rockDark: 0x4d5b5e, rubble: 0x5c6a5a, trap: 0xe0653a,
  door: 0xa8763e, exit: 0x58d6a9, coin: 0xf0c04e, move: 0x7fc4e8, attack: 0xf06a4a, use: 0xf0c04e,
  hero: 0xe9dfc7, husk: 0xb4583a, arbalist: 0x8b7bb5, hp: 0x4f9a5e, hpLow: 0xe0653a, shield: 0x2f6fb0, ink: 0x10181b,
};

export type Highlight = 'move' | 'trap' | 'attack' | 'use';

const toPixel = (h: Hex) => ({ x: SIZE * Math.sqrt(3) * (h.q + h.r / 2), y: SIZE * 1.5 * h.r });
const hexPoints = (cx: number, cy: number, radius: number) =>
  Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    return [cx + radius * Math.cos(a), cy + radius * Math.sin(a)];
  }).flat();

/** Draws the board and reports hex clicks. It knows nothing about the rules. */
export class Board {
  onHex: (h: Hex) => void = () => {};
  /** Called when the pointer reaches a different hex, or with null when it leaves the board. */
  onHover: (h: Hex | null) => void = () => {};
  private app = new Application();
  private world = new Container();
  private ground = new Graphics();
  private marks = new Graphics();
  private hover = new Graphics();
  private unitLayer = new Container();
  private fx = new Container();
  private units = new Map<string, Container>();
  private state: GameState | null = null;
  private fitted = false;
  private exposedIcon!: Texture;
  private alive = true;

  static async create(host: HTMLElement): Promise<Board> {
    const b = new Board();
    await b.app.init({ resizeTo: host, backgroundAlpha: 0, antialias: true, autoDensity: true, resolution: window.devicePixelRatio });
    b.exposedIcon = await Assets.load<Texture>(exposedIcon);
    host.appendChild(b.app.canvas);
    b.world.addChild(b.ground, b.marks, b.hover, b.unitLayer, b.fx);
    b.app.stage.addChild(b.world);
    const canvas = b.app.canvas;
    const hexAt = (e: PointerEvent): Hex => {
      const box = canvas.getBoundingClientRect();
      const x = (e.clientX - box.left - b.world.x) / b.world.scale.x;
      const y = (e.clientY - box.top - b.world.y) / b.world.scale.y;
      const r = y / (SIZE * 1.5);
      return round(x / (SIZE * Math.sqrt(3)) - r / 2, r);
    };
    let over: string | null = null;
    canvas.addEventListener('pointerdown', (e) => b.onHex(hexAt(e)));
    canvas.addEventListener('pointermove', (e) => {
      const at = hexAt(e);
      const h = b.state?.tiles[key(at)]?.revealed ? at : null;
      const k = h && key(h);
      if (k === over) return;
      over = k;
      b.onHover(h);
      b.hover.clear();
      if (!h) return;
      const p = toPixel(h);
      b.hover.poly(hexPoints(p.x, p.y, SIZE - 3)).stroke({ width: 2, color: 0xffffff, alpha: 0.5 });
    });
    canvas.addEventListener('pointerleave', () => {
      over = null;
      b.onHover(null);
      b.hover.clear();
    });
    b.app.ticker.add(() => b.fit());
    return b;
  }

  destroy() {
    this.alive = false;
    this.app.destroy({ removeView: true }, { children: true });
  }

  /** Where a hex is on screen, in page coordinates. */
  screenOf(h: Hex) {
    if (!this.alive) return { x: 0, y: 0 };
    const box = this.app.canvas.getBoundingClientRect();
    const p = toPixel(h);
    return { x: box.left + this.world.x + p.x * this.world.scale.x, y: box.top + this.world.y + p.y * this.world.scale.y };
  }

  highlight(hexes: Map<string, Highlight>) {
    // After a live code reload, React can still hold the old, destroyed board for a moment.
    if (!this.alive) return;
    this.marks.clear();
    for (const [k, kind] of hexes) {
      const p = toPixel(parseKey(k));
      const color = COLORS[kind];
      this.marks.poly(hexPoints(p.x, p.y, SIZE - 4)).fill({ color, alpha: 0.22 }).stroke({ width: 3, color, alpha: 0.9 });
    }
  }

  /** Draws a state immediately. */
  show(s: GameState) {
    if (!this.alive) return;
    this.state = s;
    this.drawGround(s);
    const now = [s.hero, ...s.enemies].filter((u) => u.hp > 0);
    for (const [id, c] of this.units) {
      if (now.some((u) => u.id === id)) continue;
      c.destroy({ children: true });
      this.units.delete(id);
    }
    for (const u of now) {
      let c = this.units.get(u.id);
      if (!c) {
        c = drawUnit(u);
        this.units.set(u.id, c);
        this.unitLayer.addChild(c);
      }
      c.position.copyFrom(toPixel(u.at));
      c.alpha = 1;
      drawHp(c, u.hp, u.maxHp);
      this.drawEffects(c, u.effects);
    }
  }

  /** Animates from the state on screen to `next`, reporting turn order changes as they come up. */
  async play(events: GameEvent[], next: GameState, onTurn: (e: GameEvent) => void) {
    for (const e of events) {
      if (!this.alive) return;
      if (e.t === 'order' || e.t === 'turn') {
        onTurn(e);
        await this.tween(400, () => {});
        continue;
      }
      if (e.t === 'reveal') {
        this.show(next);
        continue;
      }
      const c = this.units.get(e.id);
      if (!c) continue;
      if (e.t === 'move') {
        for (const h of e.path) {
          const from = { x: c.x, y: c.y };
          const to = toPixel(h);
          await this.tween(110, (t) => c.position.set(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t));
        }
      } else if (e.t === 'attack') {
        const target = this.units.get(e.target);
        if (target) await this.strike(c, target);
      } else if (e.t === 'hit') {
        const m = meta.get(c)!;
        drawHp(c, Math.max(0, m.hp - e.amount), m.max);
        const label = e.mod === 'miss' ? 'Miss' : e.amount === 0 ? 'Blocked' : `-${e.amount}`;
        void this.float(c, e.mod === 'x2' ? `${label}!` : label, e.amount ? 0xff9a7a : 0xd5dde0);
        const x = c.x;
        await this.tween(260, (t) => { c.x = x + (e.amount ? Math.sin(t * 25) * 5 * (1 - t) : 0); });
      } else if (e.t === 'effects') {
        this.drawEffects(c, e.effects);
      } else if (e.t === 'heal') {
        const m = meta.get(c)!;
        drawHp(c, Math.min(m.max, m.hp + e.amount), m.max);
        void this.float(c, `+${e.amount}`, 0x9be8a8);
        await this.tween(260, () => {});
      } else {
        await this.tween(260, (t) => { c.alpha = 1 - t; });
      }
    }
    if (this.alive) this.show(next);
  }

  private async strike(c: Container, target: Container) {
    const from = { x: c.x, y: c.y };
    const dx = target.x - from.x, dy = target.y - from.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d > SIZE * 2) {
      const bolt = new Graphics().circle(0, 0, 6).fill(COLORS.coin);
      this.fx.addChild(bolt);
      await this.tween(180, (t) => bolt.position.set(from.x + dx * t, from.y + dy * t));
      bolt.destroy();
    } else {
      await this.tween(170, (t) => {
        const k = (Math.sin(t * Math.PI) * SIZE * 0.6) / d;
        c.position.set(from.x + dx * k, from.y + dy * k);
      });
    }
  }

  private tween(ms: number, step: (t: number) => void): Promise<void> {
    return new Promise((done) => {
      let spent = 0;
      const tick = () => {
        spent += this.app.ticker.deltaMS;
        const t = Math.min(1, spent / ms);
        step(t);
        if (t < 1) return;
        this.app.ticker.remove(tick);
        done();
      };
      if (this.alive) this.app.ticker.add(tick);
    });
  }

  private async float(c: Container, text: string, color: number) {
    const t = new Text({ text, style: { fontFamily: 'Georgia, serif', fontSize: 30, fontWeight: 'bold', fill: color, stroke: { color: COLORS.ink, width: 5 } } });
    t.anchor.set(0.5);
    const { x, y } = c;
    this.fx.addChild(t);
    await this.tween(800, (k) => {
      t.position.set(x, y - 26 - 34 * k);
      t.alpha = k < 0.6 ? 1 : (1 - k) / 0.4;
    });
    t.destroy();
  }

  /** Eases the camera to frame every revealed hex. */
  private fit() {
    if (!this.state) return;
    const pts = Object.entries(this.state.tiles).filter(([, t]) => t.revealed).map(([k]) => toPixel(parseKey(k)));
    const x0 = Math.min(...pts.map((p) => p.x)) - SIZE, x1 = Math.max(...pts.map((p) => p.x)) + SIZE;
    const y0 = Math.min(...pts.map((p) => p.y)) - SIZE, y1 = Math.max(...pts.map((p) => p.y)) + SIZE;
    const { width, height } = this.app.screen;
    const scale = Math.max(0.1, Math.min(1.4, (width - 24) / (x1 - x0), (height - 24) / (y1 - y0)));
    const x = width / 2 - ((x0 + x1) / 2) * scale, y = height / 2 - ((y0 + y1) / 2) * scale;
    const k = this.fitted ? 0.12 : 1;
    this.fitted = true;
    this.world.scale.set(this.world.scale.x + (scale - this.world.scale.x) * k);
    this.world.position.set(this.world.x + (x - this.world.x) * k, this.world.y + (y - this.world.y) * k);
  }

  /** One icon per kind of effect, either side of the health bar, with its total. */
  private drawEffects(c: Container, effects: Effect[]) {
    const { badges } = meta.get(c)!;
    for (const old of badges.removeChildren()) old.destroy({ children: true });
    const total = (kind: Effect['kind']) => effects.filter((e) => e.kind === kind).reduce((n, e) => n + e.amount, 0);
    const shield = total('shield'), exposed = total('exposed');
    if (shield) {
      const icon = new Graphics()
        .moveTo(-13, -13).lineTo(0, -17).lineTo(13, -13).quadraticCurveTo(14, 9, 0, 16).quadraticCurveTo(-14, 9, -13, -13).closePath()
        .fill(COLORS.shield).stroke({ width: 2.5, color: 0xffffff });
      icon.position.set(-29, 20);
      badges.addChild(icon, badgeText(`${shield}x`, -29, 19));
    }
    if (exposed) {
      const icon = new Sprite({ texture: this.exposedIcon, anchor: 0.5, position: { x: 31, y: 19 } });
      icon.scale.set(28 / icon.texture.height);
      badges.addChild(icon);
      if (exposed > 1) badges.addChild(badgeText(`${exposed}x`, 36, 32));
    }
  }

  private drawGround(s: GameState) {
    const g = this.ground.clear();
    const sacks = new Map(Object.values(s.containers).filter((c) => c.kind !== 'chest').map((c) => [c.at, c.kind]));
    for (const [k, t] of Object.entries(s.tiles)) {
      if (!t.revealed) continue;
      const p = toPixel(parseKey(k));
      drawTile(g, p.x, p.y, t);
      if (s.objects[k]) drawObject(g, p.x, p.y, s.objects[k]);
      const sack = sacks.get(k);
      if (sack) drawSack(g, p.x, p.y, sack === 'cache');
    }
  }
}

function drawTile(g: Graphics, x: number, y: number, t: Tile) {
  g.poly(hexPoints(x, y, SIZE - 1)).fill(t.kind === 'difficult' ? 0x3d4a3f : COLORS.floor).stroke({ width: 2, color: COLORS.line });
  if (t.kind === 'obstacle') {
    g.poly(hexPoints(x, y + 3, SIZE * 0.68)).fill(COLORS.rockDark);
    g.poly(hexPoints(x, y - 5, SIZE * 0.6)).fill(COLORS.rock);
  } else if (t.kind === 'difficult') {
    for (const [dx, dy, r] of [[-15, -8, 7], [8, -14, 5], [16, 6, 8], [-5, 13, 6], [-20, 12, 4], [2, 0, 4]]) g.circle(x + dx, y + dy, r).fill(COLORS.rubble);
  } else if (t.kind === 'trap') {
    for (const dx of [-14, 0, 14]) g.poly([x + dx - 7, y + 12, x + dx, y - 14, x + dx + 7, y + 12]).fill(COLORS.trap);
  } else if (t.kind === 'extraction') {
    g.poly(hexPoints(x, y, SIZE - 5)).fill({ color: COLORS.exit, alpha: 0.18 }).stroke({ width: 4, color: COLORS.exit });
    g.poly([x - 11, y + 2, x, y - 18, x + 11, y + 2]).fill(COLORS.exit).rect(x - 4, y, 8, 16).fill(COLORS.exit);
  } else if (t.kind === 'stairs') {
    g.poly(hexPoints(x, y, SIZE - 5)).fill(0x22343b).stroke({ width: 4, color: COLORS.move });
    for (let i = 0; i < 4; i++) g.rect(x - 20 + i * 6, y - 16 + i * 9, 40 - i * 12, 6).fill({ color: COLORS.move, alpha: 1 - i * 0.2 });
  } else if (t.kind === 'door' && t.open) {
    g.poly(hexPoints(x, y, SIZE - 5)).stroke({ width: 4, color: COLORS.door, alpha: 0.6 });
  } else if (t.kind === 'door') {
    g.poly(hexPoints(x, y, SIZE - 5)).fill(COLORS.door);
    g.rect(x - 2, y - 28, 4, 56).fill(0x6e4a22).circle(x - 9, y, 4).circle(x + 9, y, 4).fill(0x3c2812);
  }
}

function drawObject(g: Graphics, x: number, y: number, o: PrepObject) {
  const edge = { width: 3, color: COLORS.ink };
  g.ellipse(x, y + 22, 26, 8).fill({ color: 0, alpha: 0.35 });
  if (o.kind === 'chest') {
    g.roundRect(x - 24, y - 4, 48, 26, 3).fill(COLORS.door).stroke(edge);
    if (o.used) g.rect(x - 24, y - 24, 48, 12).fill(0x6e4a22).stroke(edge).rect(x - 21, y - 11, 42, 7).fill(COLORS.ink);
    else g.roundRect(x - 26, y - 18, 52, 16, 6).fill(0xc08a4c).stroke(edge).rect(x - 5, y - 7, 10, 12).fill(COLORS.coin).stroke({ width: 2, color: COLORS.ink });
  } else if (o.kind === 'shop') {
    g.rect(x - 22, y - 6, 4, 28).rect(x + 18, y - 6, 4, 28).fill(0x6e4a22);
    g.rect(x - 26, y + 6, 52, 14).fill(COLORS.door).stroke(edge);
    for (let i = 0; i < 4; i++) g.poly([x - 28 + i * 14, y - 24, x - 14 + i * 14, y - 24, x - 14 + i * 14, y - 8, x - 21 + i * 14, y - 3, x - 28 + i * 14, y - 8]).fill(i % 2 ? COLORS.hero : COLORS.husk).stroke({ width: 2, color: COLORS.ink });
    g.circle(x, y + 2, 7).fill(COLORS.coin).stroke({ width: 2, color: COLORS.ink });
  } else if (o.kind === 'shrine') {
    const color = o.used ? COLORS.rock : COLORS.exit;
    g.poly([x - 22, y + 22, x - 16, y - 18, x, y - 28, x + 16, y - 18, x + 22, y + 22]).fill(COLORS.rockDark).stroke(edge);
    g.rect(x - 4, y - 14, 8, 28).rect(x - 13, y - 5, 26, 8).fill(color);
  } else {
    g.poly([x - 6, y - 14, x + 6, y - 14, x + 6, y - 6, x + 18, y + 14, x + 12, y + 22, x - 12, y + 22, x - 18, y + 14, x - 6, y - 6]).fill(0xc9455a).stroke(edge);
    g.rect(x - 8, y - 24, 16, 10).fill(COLORS.door).stroke(edge);
    g.rect(x - 3, y, 6, 16).rect(x - 8, y + 5, 16, 6).fill(0xffffff);
  }
}

/** A loot sack, or a supply cache as a small crate. */
function drawSack(g: Graphics, x: number, y: number, cache: boolean) {
  const edge = { width: 2, color: COLORS.ink };
  g.ellipse(x + 10, y + 20, 15, 5).fill({ color: 0, alpha: 0.35 });
  if (cache) {
    g.rect(x - 2, y + 2, 24, 18).fill(COLORS.door).stroke(edge).rect(x - 2, y + 9, 24, 3).fill(0x6e4a22);
    g.circle(x + 10, y + 10, 3).fill(COLORS.coin);
    return;
  }
  g.poly([x + 4, y + 20, x - 1, y + 10, x + 3, y + 1, x + 17, y + 1, x + 21, y + 10, x + 16, y + 20]).fill(0xb08d5b).stroke(edge);
  g.poly([x + 5, y + 1, x + 3, y - 6, x + 10, y - 2, x + 17, y - 6, x + 15, y + 1]).fill(0x8f6f42).stroke(edge);
  g.rect(x + 3, y, 14, 3).fill(0x5b4226);
  g.circle(x + 10, y + 11, 3.5).fill(COLORS.coin);
}

const meta = new WeakMap<Container, { hp: number; max: number; bar: Graphics; num: Text; badges: Container }>();

function badgeText(text: string, x: number, y: number): Text {
  const t = new Text({ text, resolution: 3, style: { fontFamily: 'Segoe UI, sans-serif', fontSize: 16, fontWeight: 'bold', fill: 0xffffff, stroke: { color: COLORS.ink, width: 3 } } });
  t.anchor.set(0.5);
  t.position.set(x, y);
  return t;
}

function drawUnit(u: Unit): Container {
  const c = new Container();
  const g = new Graphics();
  g.ellipse(0, 22, 22, 7).fill({ color: 0, alpha: 0.35 });
  const edge = { width: 3, color: COLORS.ink };
  if (u.type === 'hero') {
    g.poly([-20, -22, 0, -28, 20, -22, 20, 2, 0, 24, -20, 2]).fill(COLORS.hero).stroke(edge);
    g.rect(-13, -10, 26, 7).fill(COLORS.ink).rect(-9, -8, 18, 3).fill(COLORS.exit).rect(-2, -3, 4, 18).fill(COLORS.ink);
  } else if (u.type === 'arbalist') {
    g.poly([0, -26, 18, 0, 0, 24, -18, 0]).fill(COLORS.arbalist).stroke(edge);
    g.moveTo(8, -18).quadraticCurveTo(32, 0, 8, 18).stroke({ width: 4, color: COLORS.hero });
    g.rect(-7, -8, 14, 5).fill(COLORS.ink).rect(-4, -7, 8, 3).fill(COLORS.trap);
  } else {
    g.poly([-22, 18, -18, -8, -8, -20, 4, -16, 14, -24, 20, -6, 22, 18, 8, 12, -6, 20]).fill(COLORS.husk).stroke(edge);
    g.circle(-6, -5, 4).circle(8, -6, 3).fill(COLORS.coin);
  }
  const bar = new Graphics();
  const num = new Text({ text: '', resolution: 3, style: { fontFamily: 'Georgia, serif', fontSize: 14, fontWeight: 'bold', fill: 0xffffff, stroke: { color: COLORS.ink, width: 3 } } });
  num.anchor.set(0.5);
  num.position.set(0, 31);
  const badges = new Container();
  c.addChild(g, bar, num, badges);
  meta.set(c, { hp: u.hp, max: u.maxHp, bar, num, badges });
  return c;
}

function drawHp(c: Container, hp: number, max: number) {
  const m = meta.get(c)!;
  m.hp = hp;
  m.max = max;
  const w = 48;
  m.bar.clear().roundRect(-w / 2, 26, w, 10, 3).fill(COLORS.ink);
  if (hp > 0) m.bar.roundRect(-w / 2 + 1, 27, (w - 2) * (hp / max), 8, 2).fill(hp / max <= 0.35 ? COLORS.hpLow : COLORS.hp);
  m.num.text = String(hp);
}
