/** Plays a whole run with one of the bots, from start to extraction or failure. */

import { apply } from '../../src/engine/game';
import type { Action, GameState } from '../../src/engine/types';
import { botAction, type Style } from './exitbot';
import { done } from './lootbot';

export function playRun(start: GameState, check: (s: GameState) => void = () => {}, style: Style = 'exit'): { s: GameState; actions: Action[] } {
  let s = start;
  const actions: Action[] = [];
  done.clear();
  while (s.phase !== 'extracted' && s.phase !== 'failed') {
    if (actions.length > 3000) throw new Error('run did not end');
    const a = botAction(s, style);
    actions.push(a);
    s = apply(s, a);
    check(s);
  }
  return { s, actions };
}

