import * as THREE from 'three';
import type { Edge, GameEvent, GameState } from '../../engine/types';
import type { Clock } from '../clock';
import { toWorld } from '../world';
import { flinch, strike, topple, walk } from './animations';
import { disposeFigure, dressHero, face, makeFigure, stand, type Figure } from './miniatures';
import { drawEffects, markEdge, Overlay, setHp, type Tag, type ToScreen } from './overlay';

/** The events about one unit: these are what the pieces animate. */
export type UnitEvent = Extract<GameEvent, { id: string }>;

interface Piece { figure: Figure; tag: Tag }

/**
 * The miniatures and everything that follows them around: health bars, effect badges, damage numbers and attacks.
 * It knows nothing about the map; the tabletop hands it states to show and events to play.
 */
export class Pieces {
  /** Every miniature and attack effect. The tabletop adds it to the scene. */
  readonly root = new THREE.Group();
  private fx = new THREE.Group();
  private pieces = new Map<string, Piece>();
  private overlay: Overlay;

  constructor(layer: HTMLElement, private clock: Clock, toScreen: ToScreen) {
    this.overlay = new Overlay(layer, clock, toScreen);
    this.root.add(this.fx);
  }

  /** Shows every living unit as it is in `s`, adding and removing miniatures as needed. */
  show(s: GameState) {
    const standing = [s.hero, ...s.enemies].filter((u) => u.hp > 0);
    for (const [id, p] of this.pieces) {
      if (standing.some((u) => u.id === id)) continue;
      this.root.remove(p.figure.root);
      this.dispose(p);
      this.pieces.delete(id);
    }
    for (const u of standing) {
      let p = this.pieces.get(u.id);
      if (!p) {
        p = { figure: makeFigure(u.type), tag: this.overlay.tag(u.hp, u.maxHp) };
        this.pieces.set(u.id, p);
        this.root.add(p.figure.root);
      }
      stand(p.figure, toWorld(u.at));
      p.tag.el.style.display = '';
      setHp(p.tag, u.hp, u.maxHp);
      drawEffects(p.tag, u.effects);
      // Enemies keep an eye on the hero.
      if (u.type !== 'hero') face(p.figure, toWorld(s.hero.at));
    }
    const hero = this.pieces.get(s.hero.id);
    if (hero) dressHero(hero.figure, s.inv);
  }

  /** Animates one event, and resolves when it has finished. */
  async play(e: UnitEvent) {
    const p = this.pieces.get(e.id);
    if (!p) return;
    const { figure: f, tag } = p;
    switch (e.t) {
      case 'move':
        await walk(this.clock, f, e.path);
        break;
      case 'attack': {
        const target = this.pieces.get(e.target);
        if (target) await strike(this.clock, this.fx, f, target.figure);
        break;
      }
      case 'hit': {
        setHp(tag, Math.max(0, tag.hp - e.amount), tag.max);
        const label = e.mod === 'miss' ? 'Miss' : e.amount === 0 ? 'Blocked' : `-${e.amount}`;
        void this.overlay.float(f.root.position, e.mod === 'x2' ? `${label}!` : label, e.amount ? '#ff9a7a' : '#d5dde0');
        await flinch(this.clock, f, e.amount > 0);
        break;
      }
      case 'effects':
        drawEffects(tag, e.effects);
        break;
      case 'heal':
        setHp(tag, Math.min(tag.max, tag.hp + e.amount), tag.max);
        void this.overlay.float(f.root.position, `+${e.amount}`, '#9be8a8');
        await this.clock.wait(260);
        break;
      case 'die':
        tag.el.style.display = 'none';
        await topple(this.clock, f);
        break;
    }
  }

  markEdges(edges: Map<string, Edge>) {
    for (const [id, p] of this.pieces) markEdge(p.tag, edges.get(id) ?? null);
  }

  /** Keeps health bars and damage numbers over their miniatures. Called every frame. */
  placeOverlay() {
    for (const p of this.pieces.values()) this.overlay.place(p.tag, p.figure.root.position);
    this.overlay.placeFloats();
  }

  destroy() {
    for (const p of this.pieces.values()) this.dispose(p);
    this.pieces.clear();
  }

  private dispose(p: Piece) {
    disposeFigure(p.figure);
    p.tag.el.remove();
  }
}
