import { describe, expect, it } from 'vitest';
import { key, type Hex } from '../../src/engine/hex';
import type { Tile } from '../../src/engine/types';
import { TableCamera } from '../../src/tabletop/camera';
import { toWorld } from '../../src/tabletop/world';

/** A stand-in for the canvas: 800 by 600 pixels at the top left of the page. */
const canvas = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }), clientWidth: 800, clientHeight: 600 } as unknown as HTMLElement;

/** A long diagonal strip of revealed hexes, like several halls in a row. */
function strip(n = 30): Record<string, Tile> {
  const tiles: Record<string, Tile> = {};
  for (let i = 0; i < n; i++) for (let w = 0; w < 3; w++) tiles[key({ q: i, r: w - i })] = { kind: 'floor', revealed: true };
  return tiles;
}

function camera(tiles = strip()) {
  const cam = new TableCamera();
  cam.view.aspect = 800 / 600;
  cam.view.updateProjectionMatrix();
  cam.show(tiles);
  cam.fit(0);
  return cam;
}
/** Lets the camera finish easing. */
const settle = (cam: TableCamera) => { for (let i = 0; i < 20; i++) cam.fit(1000); };
const onScreen = (cam: TableCamera, h: Hex) => {
  const p = cam.toScreen(toWorld(h), canvas);
  return p.x >= 0 && p.x <= 800 && p.y >= 0 && p.y <= 600;
};

describe('the camera', () => {
  it('frames every revealed hex, at every turn', () => {
    const tiles = strip();
    const cam = camera(tiles);
    for (let turn = 0; turn < 6; turn++) {
      settle(cam);
      for (const k of Object.keys(tiles)) {
        const [q, r] = k.split(',').map(Number);
        expect(onScreen(cam, { q, r }), `turn ${turn}, hex ${k}`).toBe(true);
      }
      cam.rotate(1);
    }
  });

  it('zooms toward the pointer, keeping the hex under it in place', () => {
    const cam = camera();
    settle(cam);
    const before = cam.hexAt(600, 200, canvas);
    cam.zoomAt(-5, 600, 200, canvas);
    settle(cam);
    expect(cam.hexAt(600, 200, canvas)).toEqual(before);
    // Zoomed in, the far end of the strip is off the screen.
    expect(onScreen(cam, { q: 0, r: 0 }) && onScreen(cam, { q: 29, r: -29 })).toBe(false);
  });

  it('drags the table with the pointer', () => {
    const cam = camera();
    settle(cam);
    const grabbed = cam.hexAt(400, 300, canvas);
    cam.drag(400, 300, 250, 350, canvas);
    settle(cam);
    expect(cam.hexAt(250, 350, canvas)).toEqual(grabbed);
  });

  it('turns around the middle of the screen', () => {
    const cam = camera();
    cam.zoomAt(-4, 300, 300, canvas);
    settle(cam);
    const middle = cam.hexAt(400, 300, canvas);
    cam.rotate(1);
    settle(cam);
    expect(cam.hexAt(400, 300, canvas)).toEqual(middle);
  });

  it('turns freely around the middle of the screen, as when dragging with the right button', () => {
    const cam = camera();
    settle(cam);
    const middle = cam.hexAt(400, 300, canvas);
    for (let i = 0; i < 10; i++) cam.turnBy(0.13);
    settle(cam);
    expect(cam.hexAt(400, 300, canvas)).toEqual(middle);
    expect(cam.hexAt(700, 100, canvas)).not.toEqual(camera().hexAt(700, 100, canvas));
  });

  it('shows a newly revealed room whole, and says when the view is moved or reset', () => {
    const moved: boolean[] = [];
    const tiles = strip(10);
    const cam = camera(tiles);
    cam.onMoved = (framed) => moved.push(framed);
    cam.zoomAt(-4, 400, 300, canvas);
    expect(moved.at(-1)).toBe(false);
    cam.show(strip(20));
    cam.fit(16);
    expect(moved.at(-1)).toBe(true);
    cam.rotate(-1);
    expect(moved.at(-1)).toBe(false);
    cam.reset();
    expect(moved.at(-1)).toBe(true);
  });
});
