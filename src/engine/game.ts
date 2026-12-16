import { enemyPath, heroReach, heroTargets, inReach, tileAt } from './board';
import { CARDS, ENEMIES, FLOORS, FREE_MOVE, HERO, ITEMS, MODIFIERS, REWARDS, RULES } from './data';
import { distance, fromOffset, key, neighbors, parseKey, same, type Hex } from './hex';
import { pick, shuffle } from './rng';
import type { Action, AttackHalf, ChestLoot, EffectKind, EnemyAction, EnemyType, GameState, Item, Modifier, ModifierDeck, MoveHalf, ObjectKind, PrepObject, TileKind, Turn, Unit } from './types';

/** `deck` is the cards in the hero's deckbox, which become the starting hand. */
export function newRun(seed: number, deck: string[] = HERO.deck): GameState {
  const s: GameState = {
    seed, rng: seed | 0, round: 1, floor: 0, prep: false, phase: 'choose',
    tiles: {}, hidden: [], enemies: [],
    hero: { id: 'hero', type: 'hero', at: { q: 0, r: 0 }, hp: HERO.hp, maxHp: HERO.hp, effects: [] },
    loot: {}, coins: 0, xp: 0, objects: {}, items: [], menderSales: 0,
    hand: [], discard: [], lost: [], active: null, played: null,
    usedAttack: false, usedMove: false, activeLost: false, moving: null,
    heroMods: { draw: [], discard: [], reshuffle: false },
    enemyMods: { draw: [], discard: [], reshuffle: false },
    enemyDecks: {}, enemyActions: {},
    acting: null, queue: [], then: null, incoming: null, log: [], events: [],
  };
  addToHand(s, ...deck);
  s.heroMods.draw = shuffle(s, MODIFIERS);
  s.enemyMods.draw = shuffle(s, MODIFIERS);
  enterFloor(s, 0);
  return s;
}

/** Replaces the map and its enemies. Health, cards and coins carry over. */
function enterFloor(s: GameState, index: number) {
  const floor = FLOORS[index];
  s.floor = index;
  s.prep = !!floor.prepRoom;
  s.objects = {};
  s.tiles = {};
  s.loot = {};
  s.enemies = [];
  s.hidden = [];
  floor.rows.forEach((row, r) => [...row].forEach((ch, c) => {
    const what = floor.legend[ch];
    if (!what) throw new Error(`Unknown map symbol "${ch}" at row ${r}, column ${c} of ${floor.name}`);
    if (what === 'wall') return;
    const at = fromOffset(c, r);
    const kinds: string[] = ['obstacle', 'difficult', 'trap', 'door', 'stairs', 'extraction'];
    s.tiles[key(at)] = { kind: (kinds.includes(what) ? what : 'floor') as TileKind, revealed: false };
    if (what === 'door') s.tiles[key(at)].open = false;
    if (what === 'start') s.hero.at = at;
    if (what === 'reward' || what === 'mender') {
      s.tiles[key(at)].kind = 'object';
      s.objects[key(at)] = what === 'mender' ? { kind: 'mender' } : newReward(s);
    }
    if (what === 'cache') s.loot[key(at)] = RULES.coinsPerCache;
    const type = ENEMIES[what];
    if (type) s.hidden.push({ id: `${index}-${what}-${s.hidden.length + 1}`, type: what, at, hp: type.hp, maxHp: type.hp, effects: [] });
  }));
  reveal(s, s.hero.at);
  say(s, `You enter floor ${index + 1}: ${floor.name}.`);
  if (s.prep) say(s, 'You are safe in the prep room.');
}

function newReward(s: GameState): PrepObject {
  const kind = REWARDS.kinds[pick(s, REWARDS.kinds.length)];
  if (kind !== 'shop') return { kind };
  return { kind, stock: shuffle(s, unownedItems(s)).slice(0, REWARDS.shop.stock).map((item) => ({ item, sold: false })) };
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
    case 'defend': defend(s, action.lose); break;
    case 'endTurn': endTurn(s); break;
    case 'openChest': openChest(s); break;
    case 'buyItem': buyItem(s, action.item); break;
    case 'useShrine': useShrine(s, action.recover); break;
    case 'buyHealing': buyHealing(s); break;
    case 'buyCard': buyCard(s, action.card); break;
    case 'descend': descend(s); break;
    case 'extract': extract(s); break;
  }
  return s;
}

// ---- What the player may do -------------------------------------------------

export const canRest = (s: GameState) => s.phase === 'choose' && s.discard.length >= 2;

/** Whether losing these cards negates an attack. */
export const negates = (s: GameState, lose: string[]) =>
  (lose.length === 1 && s.hand.includes(lose[0])) ||
  (lose.length === 2 && lose[0] !== lose[1] && lose.every((c) => s.discard.includes(c)));

const canNegate = (s: GameState) => s.hand.length >= 1 || s.discard.length >= 2;

export const canDescend = (s: GameState) => s.phase === 'act' && tileAt(s, s.hero.at)?.kind === 'stairs';

export const canExtract = (s: GameState) => s.phase === 'act' && tileAt(s, s.hero.at)?.kind === 'extraction';

export const attackHalf = (s: GameState, basic: boolean): AttackHalf =>
  boosted(basic ? { amount: HERO.basicAttack, range: 1 } : CARDS[s.active!].attack!, itemBonus(s, 'attack'));

export const moveHalf = (s: GameState, basic: boolean): MoveHalf =>
  boosted(basic ? { amount: HERO.basicMove } : CARDS[s.active!].move, itemBonus(s, 'move'));

export const boosted = <T extends { amount: number }>(half: T, bonus: number): T => ({ ...half, amount: half.amount + bonus });

/** Total bonus from the items carried. */
export const itemBonus = (s: GameState, stat: 'attack' | 'move' | 'maxHp' | 'restHeal') =>
  s.items.reduce((sum, i) => sum + (ITEMS[i][stat] ?? 0), 0);

export const longRestHeal = (s: GameState) => HERO.longRestHeal + itemBonus(s, 'restHeal');

/** Whether the hero is next to this prep room object, on their own turn. */
export const canUse = (s: GameState, k: string) =>
  !!s.objects[k] && (s.phase === 'choose' || s.phase === 'act') && distance(parseKey(k), s.hero.at) === 1;

export const menderPrice = (s: GameState, what: 'heal' | 'card') =>
  (what === 'heal' ? REWARDS.mender.healPrice : REWARDS.mender.cardPrice) + s.menderSales * REWARDS.mender.priceStep;

/** Who acts when this round, fastest first. */
export function turnOrder(s: GameState): Turn[] {
  const resting = s.then === 'finishRest';
  // While slower enemies act, the played card is already on top of the discards or lost cards.
  const played = s.active ?? s.played;
  const card = played ? CARDS[played] : null;
  const order: Turn[] = [{
    who: 'hero',
    initiative: card?.initiative ?? (resting ? HERO.longRestInitiative : null),
    action: card?.name ?? (resting ? 'Long rest' : undefined),
  }];
  for (const type of Object.values(ENEMIES)) {
    if (!s.enemies.some((e) => e.type === type.id)) continue;
    const a = type.actions[s.enemyActions[type.id]];
    order.push(a
      ? { who: type.id, initiative: a.initiative, action: a.name, ...enemyStats(type, a) }
      : { who: type.id, initiative: null });
  }
  // The sort is stable and the hero is first, so the hero wins ties.
  return order.sort((a, b) => (a.initiative ?? 0) - (b.initiative ?? 0));
}

const enemyStats = (type: EnemyType, a: EnemyAction) => ({
  move: Math.max(0, type.move + a.move),
  attack: a.attack === null ? null : type.attack + a.attack,
});

/** Experience kept if the run ended now. */
export const keptXp = (s: GameState) => (s.phase === 'failed' ? Math.floor(s.xp * RULES.failedRunXpShare) : s.xp);

// ---- Choosing a card or resting ---------------------------------------------

function playCard(s: GameState, id: string) {
  need(s.phase === 'choose', 'You have already played a card this turn.');
  need(id === FREE_MOVE ? s.prep : s.hand.includes(id), 'That card is not in your hand.');
  s.hand = s.hand.filter((c) => c !== id);
  s.active = id;
  say(s, `Round ${s.round}: you play ${CARDS[id].name} (${CARDS[id].initiative}).`);
  drawEnemyActions(s);
  s.events.push({ t: 'order', order: turnOrder(s) });
  // On a tie the player goes first.
  enemiesAct(s, (i) => i < CARDS[id].initiative, 'heroTurn');
}

function shortRest(s: GameState) {
  need(canRest(s), 'You need two discarded cards to rest.');
  const gone = s.discard[pick(s, s.discard.length)];
  s.discard = s.discard.filter((c) => c !== gone);
  s.lost.push(gone);
  recover(s);
  say(s, `Short rest: ${CARDS[gone].name} is lost.`);
}

function longRest(s: GameState, gone: string) {
  need(canRest(s), 'You need two discarded cards to rest.');
  need(s.discard.includes(gone), 'Choose a discarded card to lose.');
  say(s, `Round ${s.round}: you take a long rest.`);
  // Set aside first, so it cannot also be spent to negate an attack.
  s.discard = s.discard.filter((c) => c !== gone);
  s.lost.push(gone);
  say(s, `${CARDS[gone].name} is lost.`);
  drawEnemyActions(s);
  s.then = 'finishRest';
  s.events.push({ t: 'order', order: turnOrder(s) });
  enemiesAct(s, () => true, 'finishRest');
}

function recover(s: GameState) {
  addToHand(s, ...s.discard);
  s.discard = [];
}

function addToHand(s: GameState, ...cards: string[]) {
  const order = Object.keys(CARDS);
  s.hand.push(...cards);
  s.hand.sort((a, b) => order.indexOf(a) - order.indexOf(b));
}

// ---- The player's turn ------------------------------------------------------

function heroAttack(s: GameState, basic: boolean, target: string | null) {
  need(s.phase === 'act' && !s.usedAttack, 'You have already attacked this turn.');
  need(CARDS[s.active!].attack, 'This card has no attack.');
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
    const { amount: rolled, mod } = resolve(s, s.heroMods, half.amount, adjacent);
    const amount = damageTo(e, rolled, mod);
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
    if (s.prep) leavePrepRoom(s);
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

/** The prep room vanishes behind the hero, so nothing can go back into it. */
function leavePrepRoom(s: GameState) {
  s.prep = false;
  s.objects = {};
  for (const [k, t] of Object.entries(s.tiles)) if (t.revealed && k !== key(s.hero.at)) delete s.tiles[k];
  say(s, 'The prep room closes behind you.');
}

function useHalf(s: GameState, half: AttackHalf | MoveHalf) {
  if (half.lost) s.activeLost = true;
  if (half.shield) {
    addEffect(s, s.hero, 'shield', half.shield, true);
    say(s, `You gain Shield ${half.shield}.`);
  }
  if (half.exposed) {
    addEffect(s, s.hero, 'exposed', half.exposed, true);
    say(s, `You gain Exposed ${half.exposed}.`);
  }
  if (half.heal) heal(s, half.heal);
}

/** Puts the played card away and returns it. */
function finishCard(s: GameState): string {
  const id = s.active!;
  if (id !== FREE_MOVE) (s.activeLost ? s.lost : s.discard).push(id);
  s.active = null;
  s.played = id;
  s.activeLost = false;
  s.usedAttack = s.usedMove = false;
  s.moving = null;
  endUnitTurn(s, s.hero);
  return id;
}

function endTurn(s: GameState) {
  need(s.phase === 'act', 'Play a card first.');
  const id = finishCard(s);
  enemiesAct(s, (i) => i >= CARDS[id].initiative, 'endRound');
}

/** Leaves for the next floor at once, so slower enemies do not act. */
function descend(s: GameState) {
  need(canDescend(s), 'You are not on the stairs.');
  finishCard(s);
  enterFloor(s, s.floor + 1);
  endRound(s);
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
  s.enemyActions = {};
  s.acting = null;
  s.played = null;
  s.round++;
  s.phase = 'choose';
  // In a prep room the free move is always playable.
  if (!s.prep && !s.hand.length && s.discard.length < 2) fail(s, 'You ran out of cards.');
}

// ---- Prep rooms -------------------------------------------------------------

/** The object of this kind beside the hero. */
function objectHere(s: GameState, kind: ObjectKind): PrepObject {
  const k = Object.keys(s.objects).find((o) => s.objects[o].kind === kind && canUse(s, o));
  need(k, 'Move next to it first.');
  need(!s.objects[k].used, 'You have already used this.');
  return s.objects[k];
}

const unownedItems = (s: GameState) => Object.keys(ITEMS).filter((i) => !s.items.includes(i));

function openChest(s: GameState) {
  const chest = objectHere(s, 'chest');
  const items = unownedItems(s);
  const held = [...s.hand, ...s.discard, ...s.lost, s.active];
  const cards = REWARDS.chest.cards.filter((c) => !held.includes(c));
  const kinds: ChestLoot['kind'][] = ['coins'];
  if (items.length) kinds.push('item');
  if (cards.length) kinds.push('card');
  const kind = kinds[pick(s, kinds.length)];
  chest.used = true;
  if (kind === 'coins') {
    const { coinsMin, coinsMax } = REWARDS.chest;
    const amount = coinsMin + pick(s, coinsMax - coinsMin + 1);
    chest.loot = { kind, amount };
    s.coins += amount;
    say(s, `The chest holds ${amount} coins.`);
  } else if (kind === 'item') {
    const id = items[pick(s, items.length)];
    chest.loot = { kind, id };
    gainItem(s, id);
  } else {
    const id = cards[pick(s, cards.length)];
    chest.loot = { kind, id };
    addToHand(s, id);
    say(s, `You gain the card ${CARDS[id].name}.`);
  }
}

function gainItem(s: GameState, id: string) {
  const item: Item = ITEMS[id];
  s.items.push(id);
  say(s, `You gain ${item.name}.`);
  if (item.maxHp) {
    s.hero.maxHp += item.maxHp;
    heal(s, item.maxHp);
  }
}

function pay(s: GameState, price: number) {
  need(s.coins >= price, 'You cannot afford that.');
  s.coins -= price;
}

function buyItem(s: GameState, id: string) {
  const offer = objectHere(s, 'shop').stock!.find((o) => o.item === id);
  need(offer && !offer.sold, 'That is not for sale.');
  pay(s, ITEMS[id].price);
  offer.sold = true;
  gainItem(s, id);
}

function useShrine(s: GameState, card: string | null) {
  const shrine = objectHere(s, 'shrine');
  need(card === null ? !s.lost.length : s.lost.includes(card), 'Choose a lost card to recover.');
  shrine.used = true;
  if (card) recoverLost(s, card);
  heal(s, REWARDS.shrine.heal);
}

function buyHealing(s: GameState) {
  objectHere(s, 'mender');
  need(s.hero.hp < s.hero.maxHp, 'You are already at full health.');
  pay(s, menderPrice(s, 'heal'));
  s.menderSales++;
  heal(s, REWARDS.mender.heal);
}

function buyCard(s: GameState, card: string) {
  objectHere(s, 'mender');
  need(s.lost.includes(card), 'That card is not lost.');
  pay(s, menderPrice(s, 'card'));
  s.menderSales++;
  recoverLost(s, card);
}

function recoverLost(s: GameState, card: string) {
  s.lost = s.lost.filter((c) => c !== card);
  addToHand(s, card);
  say(s, `You recover ${CARDS[card].name}.`);
}

// ---- Enemies ----------------------------------------------------------------

/** Every type draws, so enemies revealed mid-round already have an action. */
function drawEnemyActions(s: GameState) {
  for (const type of Object.values(ENEMIES)) {
    if (!s.enemyDecks[type.id]?.length) s.enemyDecks[type.id] = shuffle(s, type.actions.map((_, i) => i));
    s.enemyActions[type.id] = s.enemyDecks[type.id].pop()!;
  }
}

const enemyAction = (s: GameState, e: Unit) => ENEMIES[e.type].actions[s.enemyActions[e.type]];

function enemiesAct(s: GameState, when: (initiative: number) => boolean, then: GameState['then']) {
  const initiative = (e: Unit) => enemyAction(s, e).initiative;
  s.queue = s.enemies.filter((e) => when(initiative(e))).sort((a, b) => initiative(a) - initiative(b)).map((e) => e.id);
  s.then = then;
  runQueue(s);
}

/** Enemies act in turn, stopping whenever the player must respond to an attack. */
function runQueue(s: GameState) {
  while (s.queue.length) {
    const id = s.queue.shift()!;
    const e = s.enemies.find((u) => u.id === id)!;
    const type = ENEMIES[e.type];
    const { move, attack } = enemyStats(type, enemyAction(s, e));
    if (s.acting !== e.type) s.events.push({ t: 'turn', who: e.type });
    s.acting = e.type;
    const path = enemyPath(s, e, move);
    if (path.length) {
      s.events.push({ t: 'move', id: e.id, path });
      e.at = path[path.length - 1];
    }
    if (attack === null || !inReach(s, e.at, s.hero.at, type.range)) {
      endUnitTurn(s, e);
      continue;
    }
    s.events.push({ t: 'attack', id: e.id, target: 'hero' });
    const adjacent = type.range > 1 && distance(e.at, s.hero.at) === 1;
    const { amount, mod } = resolve(s, s.enemyMods, attack, adjacent);
    const damage = damageTo(s.hero, amount, mod);
    s.incoming = { from: e.id, damage, mod };
    if (damage > 0 && canNegate(s)) {
      s.phase = 'defend';
      return;
    }
    takeHit(s);
    if (!alive(s)) return;
    endUnitTurn(s, e);
  }
  const { then } = s;
  s.then = null;
  if (then === 'endRound') endRound(s);
  else if (then === 'heroTurn') {
    s.phase = 'act';
    s.acting = 'hero';
  } else if (then === 'finishRest') {
    s.events.push({ t: 'turn', who: 'hero' });
    recover(s);
    heal(s, longRestHeal(s));
    endUnitTurn(s, s.hero);
    endRound(s);
  }
}

function takeHit(s: GameState) {
  const { from, damage, mod } = s.incoming!;
  s.incoming = null;
  say(s, `${attackerName(s, from)} hits you for ${damage} (${mod}).`);
  hurtHero(s, damage, mod);
}

function defend(s: GameState, lose: string[]) {
  need(s.phase === 'defend', 'There is no attack to respond to.');
  need(!lose.length || negates(s, lose), 'Lose one card from your hand or two discarded cards.');
  // runQueue and takeHit set the phase from here; this only clears 'defend'.
  s.phase = 'choose';
  const attacker = s.enemies.find((e) => e.id === s.incoming!.from)!;
  if (lose.length) {
    s.hand = s.hand.filter((c) => !lose.includes(c));
    s.discard = s.discard.filter((c) => !lose.includes(c));
    s.lost.push(...lose);
    say(s, `You lose ${lose.map((c) => CARDS[c].name).join(' and ')} to negate ${attackerName(s, s.incoming!.from)}'s attack.`);
    s.events.push({ t: 'hit', id: 'hero', amount: 0 });
    s.incoming = null;
  } else takeHit(s);
  if (!alive(s)) return;
  endUnitTurn(s, attacker);
  runQueue(s);
}

const attackerName = (s: GameState, id: string) => ENEMIES[s.enemies.find((e) => e.id === id)!.type].name;

// ---- Buffs and debuffs ------------------------------------------------------

export const effectTotal = (u: Unit, kind: EffectKind) =>
  u.effects.filter((e) => e.kind === kind).reduce((sum, e) => sum + e.amount, 0);

/** Lasts to the end of the unit's next turn. A unit's current turn does not count as its next. */
function addEffect(s: GameState, u: Unit, kind: EffectKind, amount: number, ownTurn: boolean) {
  u.effects.push({ kind, amount, turns: ownTurn ? 2 : 1 });
  s.events.push({ t: 'effects', id: u.id, effects: structuredClone(u.effects) });
}

function endUnitTurn(s: GameState, u: Unit) {
  if (!u.effects.length) return;
  for (const e of u.effects) e.turns--;
  u.effects = u.effects.filter((e) => e.turns > 0);
  s.events.push({ t: 'effects', id: u.id, effects: structuredClone(u.effects) });
}

/** An attack's damage after the target's effects. */
function damageTo(target: Unit, amount: number, mod: Modifier): number {
  if (mod === 'miss') return 0;
  return Math.max(0, amount + effectTotal(target, 'exposed') - effectTotal(target, 'shield'));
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

