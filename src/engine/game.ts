import { enemyPath, heroReach, heroTargets, inReach, tileAt } from './board';
import { CARDS, ENEMIES, FLOOR, HERO, MODIFIERS, RULES } from './data';
import { distance, fromOffset, key, neighbors, same, type Hex } from './hex';
import { pick, shuffle } from './rng';
import type { Action, AttackHalf, GameState, Modifier, ModifierDeck, MoveHalf, TileKind, Unit } from './types';

export function newRun(seed: number): GameState {
  const s: GameState = {
    seed, rng: seed | 0, round: 1, phase: 'choose',
    tiles: {}, hidden: [], enemies: [],
    hero: { id: 'hero', type: 'hero', at: { q: 0, r: 0 }, hp: HERO.hp, maxHp: HERO.hp },
    heroShield: 0, loot: {}, coins: 0, xp: 0,
    hand: [...HERO.deck], discard: [], lost: [], active: null,
    usedAttack: false, usedMove: false, activeLost: false, moving: null,
    heroMods: { draw: [], discard: [], reshuffle: false },
    enemyMods: { draw: [], discard: [], reshuffle: false },
    enemyDecks: {}, enemyActions: {}, log: [], events: [],
  };
  FLOOR.rows.forEach((row, r) => [...row].forEach((ch, c) => {
    const what = FLOOR.legend[ch];
    if (!what) throw new Error(`Unknown map symbol "${ch}" at row ${r}, column ${c}`);
    if (what === 'wall') return;
    const at = fromOffset(c, r);
    const kinds: string[] = ['obstacle', 'difficult', 'trap', 'door', 'extraction'];
    s.tiles[key(at)] = { kind: (kinds.includes(what) ? what : 'floor') as TileKind, revealed: false };
    if (what === 'door') s.tiles[key(at)].open = false;
    if (what === 'start') s.hero.at = at;
    if (what === 'cache') s.loot[key(at)] = RULES.coinsPerCache;
    const type = ENEMIES[what];
    if (type) s.hidden.push({ id: `${what}-${s.hidden.length + 1}`, type: what, at, hp: type.hp, maxHp: type.hp });
  }));
  s.heroMods.draw = shuffle(s, MODIFIERS);
  s.enemyMods.draw = shuffle(s, MODIFIERS);
  reveal(s, s.hero.at);
  say(s, `You enter ${FLOOR.name}.`);
  return s;
}

/** Applies one player action and returns the new state. Throws if the action is not allowed. */
export function apply(prev: GameState, action: Action): GameState {
  const s = structuredClone(prev);
  s.events = [];
  switch (action.type) {
    case 'playCard': playCard(s, action.card); break;
    case 'shortRest': shortRest(s); break;
    case 'longRest': longRest(s, action.lose); break;
    case 'attack': heroAttack(s, action.basic, action.target); break;
    case 'move': heroMove(s, action.basic, action.to); break;
    case 'endTurn': endTurn(s); break;
    case 'extract': extract(s); break;
  }
  return s;
}

// ---- What the player may do -------------------------------------------------

export const canRest = (s: GameState) => s.phase === 'choose' && s.discard.length >= 2;

export const canExtract = (s: GameState) => s.phase === 'act' && tileAt(s, s.hero.at)?.kind === 'extraction';

export const attackHalf = (s: GameState, basic: boolean): AttackHalf =>
  basic ? { amount: HERO.basicAttack, range: 1 } : CARDS[s.active!].attack;

export const moveHalf = (s: GameState, basic: boolean): MoveHalf =>
  basic ? { amount: HERO.basicMove } : CARDS[s.active!].move;

/** Experience kept if the run ended now. */
export const keptXp = (s: GameState) => (s.phase === 'failed' ? Math.floor(s.xp * RULES.failedRunXpShare) : s.xp);

// ---- Choosing a card or resting ---------------------------------------------

function playCard(s: GameState, id: string) {
  need(s.phase === 'choose', 'You have already played a card this turn.');
  need(s.hand.includes(id), 'That card is not in your hand.');
  s.hand = s.hand.filter((c) => c !== id);
  s.active = id;
  say(s, `Round ${s.round}: you play ${CARDS[id].name} (${CARDS[id].initiative}).`);
  drawEnemyActions(s);
  // On a tie the player goes first.
  enemiesAct(s, (i) => i < CARDS[id].initiative);
  if (alive(s)) s.phase = 'act';
}

function shortRest(s: GameState) {
  need(canRest(s), 'You need two discarded cards to rest.');
  const gone = s.discard[pick(s, s.discard.length)];
  recover(s, gone);
  say(s, `Short rest: ${CARDS[gone].name} is lost.`);
}

function longRest(s: GameState, gone: string) {
  need(canRest(s), 'You need two discarded cards to rest.');
  need(s.discard.includes(gone), 'Choose a discarded card to lose.');
  say(s, `Round ${s.round}: you take a long rest.`);
  drawEnemyActions(s);
  enemiesAct(s, () => true);
  if (!alive(s)) return;
  recover(s, gone);
  say(s, `${CARDS[gone].name} is lost.`);
  heal(s, HERO.longRestHeal);
  endRound(s);
}

function recover(s: GameState, gone: string) {
  s.hand.push(...s.discard.filter((c) => c !== gone));
  s.hand.sort((a, b) => HERO.deck.indexOf(a) - HERO.deck.indexOf(b));
  s.discard = [];
  s.lost.push(gone);
}

// ---- The player's turn ------------------------------------------------------

function heroAttack(s: GameState, basic: boolean, target: string | null) {
  need(s.phase === 'act' && !s.usedAttack, 'You have already attacked this turn.');
  const half = attackHalf(s, basic);
  const inRange = heroTargets(s, half.range);
  const chosen = inRange.find((e) => e.id === target);
  if (target === null) need(half.shield || half.heal, 'Choose an enemy to attack.');
  else need(chosen, 'That enemy is out of reach.');
  s.usedAttack = true;
  s.moving = null;
  useHalf(s, half);
  if (!chosen) return;
  for (const e of half.all ? inRange : [chosen]) {
    const adjacent = half.range > 1 && distance(s.hero.at, e.at) === 1;
    s.events.push({ t: 'attack', id: 'hero', target: e.id });
    const { amount, mod } = resolve(s, s.heroMods, half.amount, adjacent);
    say(s, `You hit ${ENEMIES[e.type].name} for ${amount} (${mod}).`);
    e.hp -= amount;
    s.events.push({ t: 'hit', id: e.id, amount, mod });
    if (e.hp <= 0) {
      s.events.push({ t: 'die', id: e.id });
      say(s, `${ENEMIES[e.type].name} is destroyed.`);
      s.loot[key(e.at)] = (s.loot[key(e.at)] ?? 0) + RULES.coinsPerKill;
      s.xp += RULES.xpPerKill;
    }
  }
  s.enemies = s.enemies.filter((e) => e.hp > 0);
}

function heroMove(s: GameState, basic: boolean, to: Hex) {
  need(s.phase === 'act', 'You cannot move now.');
  const fresh = !s.moving;
  if (fresh) need(!s.usedMove, 'You have already moved this turn.');
  const half = fresh ? moveHalf(s, basic) : null;
  const budget = s.moving ?? { left: half!.amount, jump: !!half!.jump };
  const stay = same(to, s.hero.at);
  const route = heroReach(s, budget.left, budget.jump).get(key(to));
  need(stay ? fresh && (half!.heal || half!.shield) : route, 'You cannot move there.');
  s.usedMove = true;
  s.moving = { ...budget };
  if (half) useHalf(s, half);
  if (!route) return;

  s.moving.left -= route.cost;
  s.events.push({ t: 'move', id: 'hero', path: route.path });
  route.path.forEach((h, i) => {
    if (!alive(s)) return;
    s.hero.at = h;
    if (!budget.jump || i === route.path.length - 1) enterHex(s, h);
  });
  if (s.moving.left <= 0) s.moving = null;
}

function enterHex(s: GameState, h: Hex) {
  const t = s.tiles[key(h)];
  const coins = s.loot[key(h)];
  if (coins) {
    s.coins += coins;
    delete s.loot[key(h)];
    say(s, `You pick up ${coins} ${coins === 1 ? 'coin' : 'coins'}.`);
  }
  if (t.kind === 'door' && !t.open) {
    t.open = true;
    say(s, 'You open the door.');
    for (const n of neighbors(h)) reveal(s, n);
    s.events.push({ t: 'reveal' });
  }
  if (t.kind === 'trap') {
    t.kind = 'floor';
    say(s, `A trap deals ${RULES.trapDamage} damage.`);
    hurtHero(s, RULES.trapDamage);
  }
}

function useHalf(s: GameState, half: AttackHalf | MoveHalf) {
  if (half.lost) s.activeLost = true;
  if (half.shield) {
    s.heroShield += half.shield;
    say(s, `You gain Shield ${half.shield} this round.`);
  }
  if (half.heal) heal(s, half.heal);
}

function endTurn(s: GameState) {
  need(s.phase === 'act', 'Play a card first.');
  const id = s.active!;
  (s.activeLost ? s.lost : s.discard).push(id);
  s.active = null;
  s.activeLost = false;
  s.usedAttack = s.usedMove = false;
  s.moving = null;
  enemiesAct(s, (i) => i >= CARDS[id].initiative);
  if (alive(s)) endRound(s);
}

function extract(s: GameState) {
  need(canExtract(s), 'You are not on the extraction point.');
  s.phase = 'extracted';
  say(s, 'You extract.');
}

function endRound(s: GameState) {
  for (const deck of [s.heroMods, s.enemyMods]) {
    if (!deck.reshuffle) continue;
    deck.draw = shuffle(s, [...deck.draw, ...deck.discard]);
    deck.discard = [];
    deck.reshuffle = false;
  }
  s.heroShield = 0;
  s.enemyActions = {};
  s.round++;
  s.phase = 'choose';
  if (!s.hand.length && s.discard.length < 2) fail(s, 'You ran out of cards.');
}

// ---- Enemies ----------------------------------------------------------------

/** Every type draws, so enemies revealed mid-round already have an action. */
function drawEnemyActions(s: GameState) {
  for (const type of Object.values(ENEMIES)) {
    if (!s.enemyDecks[type.id]?.length) s.enemyDecks[type.id] = shuffle(s, type.actions.map((_, i) => i));
    s.enemyActions[type.id] = s.enemyDecks[type.id].pop()!;
  }
}

function enemiesAct(s: GameState, when: (initiative: number) => boolean) {
  const action = (e: Unit) => ENEMIES[e.type].actions[s.enemyActions[e.type]];
  const acting = s.enemies.filter((e) => when(action(e).initiative)).sort((a, b) => action(a).initiative - action(b).initiative);
  for (const e of acting) {
    if (!alive(s)) return;
    const type = ENEMIES[e.type];
    const act = action(e);
    const path = enemyPath(s, e, Math.max(0, type.move + act.move));
    if (path.length) {
      s.events.push({ t: 'move', id: e.id, path });
      e.at = path[path.length - 1];
    }
    if (act.attack === null || !inReach(s, e.at, s.hero.at, type.range)) continue;
    s.events.push({ t: 'attack', id: e.id, target: 'hero' });
    const adjacent = type.range > 1 && distance(e.at, s.hero.at) === 1;
    const { amount, mod } = resolve(s, s.enemyMods, type.attack + act.attack, adjacent);
    const dealt = Math.max(0, amount - s.heroShield);
    say(s, `${type.name} hits you for ${dealt} (${mod}).`);
    hurtHero(s, dealt, mod);
  }
}

// ---- Shared -----------------------------------------------------------------

export function modified(base: number, mod: Modifier): number {
  if (mod === 'miss') return 0;
  return Math.max(0, mod === 'x2' ? base * 2 : base + Number(mod));
}

/** Draws a modifier. With disadvantage, draws two and keeps the worse. */
function resolve(s: GameState, deck: ModifierDeck, base: number, disadvantage: boolean) {
  const draw = () => {
    if (!deck.draw.length) {
      deck.draw = shuffle(s, deck.discard);
      deck.discard = [];
    }
    const mod = deck.draw.pop()!;
    deck.discard.push(mod);
    if (mod === 'x2' || mod === 'miss') deck.reshuffle = true;
    return { mod, amount: modified(base, mod) };
  };
  const first = draw();
  if (!disadvantage) return first;
  const second = draw();
  return second.amount < first.amount ? second : first;
}

function hurtHero(s: GameState, amount: number, mod?: Modifier) {
  s.hero.hp = Math.max(0, s.hero.hp - amount);
  s.events.push({ t: 'hit', id: 'hero', amount, mod });
  if (s.hero.hp === 0) {
    s.events.push({ t: 'die', id: 'hero' });
    fail(s, 'You were killed.');
  }
}

function heal(s: GameState, amount: number) {
  const healed = Math.min(amount, s.hero.maxHp - s.hero.hp);
  if (!healed) return;
  s.hero.hp += healed;
  s.events.push({ t: 'heal', id: 'hero', amount: healed });
  say(s, `You heal ${healed}.`);
}

/** Reveals the room containing `from`, up to and including its doors. */
function reveal(s: GameState, from: Hex) {
  const queue = [from];
  while (queue.length) {
    const h = queue.pop()!;
    const t = s.tiles[key(h)];
    if (!t || t.revealed) continue;
    t.revealed = true;
    if (t.kind !== 'door') queue.push(...neighbors(h));
  }
  const seen = (u: Unit) => s.tiles[key(u.at)].revealed;
  s.enemies.push(...s.hidden.filter(seen));
  s.hidden = s.hidden.filter((u) => !seen(u));
}

function fail(s: GameState, reason: string) {
  s.phase = 'failed';
  s.failReason = reason;
  say(s, reason);
}

const alive = (s: GameState) => s.phase !== 'failed';

function say(s: GameState, line: string) {
  s.log.push(line);
  if (s.log.length > 60) s.log.shift();
}

function need(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}

