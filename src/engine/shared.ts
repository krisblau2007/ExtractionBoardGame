/**
 * Small helpers every part of the engine uses: the log, failing the run, and checking an action is allowed.
 */

import type { GameState } from './types';

export function fail(s: GameState, reason: string) {
  s.phase = 'failed';
  s.failReason = reason;
  say(s, reason);
}

export const alive = (s: GameState) => s.phase !== 'failed';

export function say(s: GameState, line: string) {
  s.log.push(line);
  if (s.log.length > 60) s.log.shift();
}

export function need(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}
