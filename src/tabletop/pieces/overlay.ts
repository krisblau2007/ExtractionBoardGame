import * as THREE from 'three';
import exposedIcon from '../../assets/exposed.png';
import type { Edge, Effect } from '../../engine/types';
import type { Clock } from '../clock';
import { TAG_HEIGHT } from '../world';

/** Where a point in the scene is on the canvas, in pixels. */
export type ToScreen = (p: THREE.Vector3) => { x: number; y: number };

/** The health bar and effect badges over one miniature. */
export interface Tag {
  el: HTMLDivElement;
  bar: HTMLElement;
  num: HTMLElement;
  badges: HTMLElement;
  /** A label for an attack against this unit with advantage or disadvantage. */
  edge: HTMLElement;
  hp: number;
  max: number;
}

interface Float { el: HTMLDivElement; at: THREE.Vector3; rise: number }

/**
 * HTML laid over the canvas: health bars, effect badges and floating numbers. HTML stays sharp at any size and uses
 * the page's fonts. Every frame, each piece of it is moved over the point in the scene it belongs to.
 */
export class Overlay {
  private floats = new Set<Float>();
  private at = new THREE.Vector3();

  constructor(private layer: HTMLElement, private clock: Clock, private toScreen: ToScreen) {}

  /** A new health bar, added to the layer. */
  tag(hp: number, max: number): Tag {
    const el = document.createElement('div');
    el.className = 'unit-tag';
    el.innerHTML = '<div class="edge"></div><div class="badges"></div><div class="hp"><i></i><b></b></div>';
    this.layer.appendChild(el);
    return { el, hp, max, edge: el.querySelector('.edge')!, badges: el.querySelector('.badges')!, bar: el.querySelector('.hp i')!, num: el.querySelector('.hp b')! };
  }

  /** Puts a health bar over a miniature standing at `over`. */
  place(tag: Tag, over: THREE.Vector3) {
    const p = this.toScreen(this.at.copy(over).setY(TAG_HEIGHT));
    tag.el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%)`;
  }

  /** Text that rises from above a miniature standing at `over` and fades, such as damage taken. */
  async float(over: THREE.Vector3, text: string, color: string) {
    const el = document.createElement('div');
    el.className = 'float-text';
    el.textContent = text;
    el.style.color = color;
    this.layer.appendChild(el);
    const f: Float = { el, at: over.clone().setY(TAG_HEIGHT + 0.1), rise: 0 };
    this.floats.add(f);
    await this.clock.tween(800, (k) => {
      f.rise = 34 * k;
      el.style.opacity = String(k < 0.6 ? 1 : (1 - k) / 0.4);
    });
    this.floats.delete(f);
    el.remove();
  }

  placeFloats() {
    for (const f of this.floats) {
      const p = this.toScreen(f.at);
      f.el.style.transform = `translate(${p.x}px, ${p.y - f.rise}px) translate(-50%, -100%)`;
    }
  }
}

export function setHp(tag: Tag, hp: number, max: number) {
  tag.hp = hp;
  tag.max = max;
  tag.bar.style.width = `${Math.max(0, hp / max) * 100}%`;
  tag.bar.classList.toggle('low', hp / max <= 0.35);
  tag.num.textContent = String(hp);
}

export function markEdge(tag: Tag, edge: Edge | null) {
  tag.edge.className = `edge ${edge ?? ''}`;
  tag.edge.textContent = edge === 'advantage' ? '▲ Advantage' : edge === 'disadvantage' ? '▼ Disadvantage' : '';
}

/** One icon per kind of effect above the health bar, with its total. */
export function drawEffects(tag: Tag, effects: Effect[]) {
  const total = (kind: Effect['kind']) => effects.filter((e) => e.kind === kind).reduce((n, e) => n + e.amount, 0);
  const shield = total('shield'), exposed = total('exposed');
  tag.badges.innerHTML = '';
  if (shield) {
    const b = document.createElement('span');
    b.className = 'badge shield';
    b.innerHTML = `<svg viewBox="-16 -19 32 37" width="22" height="25"><path d="M-13-13L0-17L13-13Q14 9 0 16Q-14 9-13-13Z" fill="#2f6fb0" stroke="#fff" stroke-width="2.5"/></svg><b>${shield}x</b>`;
    tag.badges.appendChild(b);
  }
  if (exposed) {
    const b = document.createElement('span');
    b.className = 'badge exposed';
    b.innerHTML = `<img src="${exposedIcon}" alt="Exposed" height="24">${exposed > 1 ? `<b>${exposed}x</b>` : ''}`;
    tag.badges.appendChild(b);
  }
}
