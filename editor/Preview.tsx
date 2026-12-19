import { useState } from 'react';
import type { Floor } from '../src/engine/data';
import { generateFloor, type Dungeon, type RoomShape } from '../src/engine/generate';
import type { EnemyType } from '../src/engine/types';
import type { Files } from './dataset';
import { HexPreview } from './Field';

const randomSeed = () => Math.floor(Math.random() * 1_000_000_000);

/**
 * Generates a floor of the dungeon being edited, from the data as it is now (saved or not), to see what its plan
 * makes without playing. The same seed always gives the same floor, as in the game.
 */
export function FloorPreview({ dungeon, files }: { dungeon: Dungeon; files: Files }) {
  const [index, setIndex] = useState(0);
  const [seed, setSeed] = useState(1);
  const floors = Array.isArray(dungeon?.floors) ? dungeon.floors : [];
  const plan = floors[Math.min(index, floors.length - 1)];
  if (!plan) return null;

  let floor: Floor | null = null;
  let rooms: string[] = [];
  let error = '';
  try {
    if (plan.layout) {
      floor = files[`${plan.layout}.json`] as Floor;
      if (!floor) error = `There is no floor file "${plan.layout}".`;
    } else {
      const made = generateFloor(plan, files['rooms.json'] as RoomShape[], files['enemies.json'] as EnemyType[], seed);
      floor = made.floor;
      rooms = made.rooms;
    }
  } catch (e) {
    error = (e as Error).message;
  }
  const shapes = files['rooms.json'] as RoomShape[];
  const nameOf = (id: string) => shapes.find((r) => r.id === id)?.name ?? id;

  return (
    <section className="floor-preview">
      <h3>Preview</h3>
      <div className="preview-controls">
        <label>Floor <select value={index} onChange={(e) => setIndex(Number(e.target.value))}>
          {floors.map((f, i) => <option key={i} value={i}>{i + 1}: {f.name}</option>)}
        </select></label>
        {!plan.layout && <>
          <label>Seed <input className="number" type="text" inputMode="numeric" value={seed} onChange={(e) => setSeed(Number(e.target.value.replace(/\D/g, '')) || 0)} /></label>
          <button onClick={() => setSeed(randomSeed())}>New seed</button>
          <button onClick={() => setSeed(seed + 1)} title="The next seed">→</button>
        </>}
      </div>
      <p className="about">{plan.layout ? `A fixed floor: ${plan.layout}.json.` : `${rooms.map(nameOf).join(' → ')}. "Show rooms" in the game gives the floor seed of any floor played.`}</p>
      {error ? <p className="bad">{error}</p> : floor && <HexPreview rows={floor.rows} legend={floor.legend} />}
    </section>
  );
}
