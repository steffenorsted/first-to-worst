const test = require('node:test'), assert = require('node:assert');
const Game = require('../js/game.js'), { PACKS } = require('../js/topics.js');
const people = n => Array.from({ length: n }, (_, i) => ({ id: 'p' + (i + 1), name: 'S' + i, on: true }));
const begin = (n = 3, o = {}) => Game.start(people(n), { ...Game.DEFAULTS, ...o }, PACKS);

test('150 emner uden dubletter', () => {
  const all = PACKS.flatMap(p => p.topics);
  assert.equal(all.length, 150); assert.equal(new Set(all).size, 150);
});
test('en hel runde giver rigtige point', () => {
  let s = begin(3);
  const [a, b, c, d, e] = s.cards;
  s = Game.act(s, { type: 'rank', order: [b, a, c, d, e] }, 'p1');
  assert.equal(s.phase, 'guess');
  s = Game.act(s, { type: 'agree' }, 'p2'); assert.equal(s.phase, 'guess');
  s = Game.act(s, { type: 'agree' }, 'p3'); assert.equal(s.phase, 'reveal');
  for (let i = 0; i < 5; i++) s = Game.act(s, { type: 'show', shown: i }, 'p1');
  assert.deepEqual(s.score, { group: 3, game: 2 });
  assert.equal(Game.act(s, { type: 'show', shown: 5 }, 'p1'), s);
  s = Game.act(s, { type: 'next' }, 'p1'); assert.equal(Game.ranker(s), 'p2'); assert.equal(s.phase, 'rank');
});
test('milde point: én plads ved siden af giver ingen point', () => {
  let s = begin(2, { mild: true }); const [a, b, c, d, e] = s.cards;
  s = Game.act(s, { type: 'rank', order: [b, a, c, d, e] }, 'p1'); s = Game.act(s, { type: 'agree' }, 'p2');
  for (let i = 0; i < 5; i++) s = Game.act(s, { type: 'show', shown: i }, 'p1');
  assert.deepEqual(s.score, { group: 3, game: 0 });
});
test('ingen kan handle på andres vegne, og facit lækker ikke', () => {
  let s = begin(3);
  assert.equal(Game.act(s, { type: 'rank', order: s.cards }, 'p2'), s);
  assert.equal(Game.act(s, { type: 'rank', order: ['x'] }, 'p1'), s);
  s = Game.act(s, { type: 'rank', order: Game.shuffle(s.cards) }, 'p1');
  assert.ok(Game.viewFor(s, 'p2').secret.every(x => x === null));
  assert.deepEqual(Game.viewFor(s, 'p1').secret, s.secret);
  assert.equal(Game.act(s, { type: 'move', item: s.cards[0], to: 3 }, 'p1'), s);
  assert.equal(Game.act(s, { type: 'lock' }, 'p2'), s);
  s = Game.act(Game.act(s, { type: 'agree' }, 'p2'), { type: 'agree' }, 'p3');
  s = Game.act(s, { type: 'show', shown: 0 }, 'p1');
  assert.deepEqual(Game.viewFor(s, 'p2').secret, [null, null, null, null, s.secret[4]]);
});
test('ændret bud nulstiller enighed, og en tabt spiller blokerer ikke', () => {
  let s = begin(3); s = Game.act(s, { type: 'rank', order: s.cards }, 'p1');
  s = Game.act(s, { type: 'agree' }, 'p2'); s = Game.act(s, { type: 'move', item: s.guess[0], to: 2 }, 'p3');
  assert.deepEqual(s.agree, []);
  s = Game.act(s, { type: 'agree' }, 'p2'); s = Game.presence(s, 'p3', false); assert.equal(s.phase, 'reveal');
});
test('spillet slutter, når alle har været rangør, også med sen spiller og spring over', () => {
  let s = begin(2, { count: 3 }); s = Game.join(s, { id: 'p9', name: 'Sen', on: true }); assert.equal(s.order.length, 3);
  for (let i = 0; i < 3; i++) s = Game.act(s, { type: 'skip' }, 'p1', true);
  assert.equal(s.phase, 'end');
});
test('små bunker blandes igen', () => {
  let s = Game.start(people(12), { ...Game.DEFAULTS, packs: [], custom: ['a', 'b', 'c', 'd', 'e', 'f'] }, PACKS);
  for (let i = 0; i < 11; i++) { assert.equal(new Set(s.cards).size, 5); s = Game.act(s, { type: 'skip' }, 'p1', true); }
});
const squad = (sizes) => sizes.flatMap((n, t) => Array.from({ length: n }, (_, i) => ({ id: `t${t}m${i}`, name: `t${t}m${i}`, on: true, team: t })));
const match = (sizes, o = {}) => Game.start(squad(sizes), { ...Game.DEFAULTS, teams: sizes.length, ...o }, PACKS);

test('hold: turene skifter mellem holdene, og alle rangerer', () => {
  assert.deepEqual(match([2, 2]).order, ['t0m0', 't1m0', 't0m1', 't1m1']);
  assert.equal(new Set(match([2, 2, 2]).order).size, 6); assert.equal(new Set(match([3, 3]).order).size, 6);
  const o = match([2, 3]).order; assert.equal(o.filter(x => x[1] === '0').length, 3); assert.equal(new Set(o).size, 5);
});
test('hold: kun holdkammerater gætter, og kun rangørens hold får point', () => {
  let s = match([3, 3]); s = Game.act(s, { type: 'rank', order: s.cards }, 't0m0');
  assert.equal(Game.act(s, { type: 'agree' }, 't1m0'), s);
  assert.equal(Game.act(s, { type: 'move', item: s.guess[0], to: 2 }, 't1m0'), s);
  assert.ok(Game.viewFor(s, 't1m0').secret.every(x => x === null));
  s = Game.act(s, { type: 'agree' }, 't0m1'); assert.equal(s.phase, 'guess');
  s = Game.act(s, { type: 'agree' }, 't0m2'); assert.equal(s.phase, 'reveal');
  for (let i = 0; i < 5; i++) s = Game.act(s, { type: 'show', shown: i }, 't0m0');
  assert.deepEqual(s.teamScore, [5, 0]);
});
test('hold: milde point giver to og ét', () => {
  let s = match([2, 2], { mild: true }); const [a, b, c, d, e] = s.cards;
  s = Game.act(s, { type: 'rank', order: [b, a, c, d, e] }, 't0m0'); s = Game.act(s, { type: 'agree' }, 't0m1');
  for (let i = 0; i < 5; i++) s = Game.act(s, { type: 'show', shown: i }, 't0m0');
  assert.deepEqual(s.teamScore, [8, 0]);
});
test('ryst posen giver lige store hold og beholder alle', () => {
  for (const [n, t] of [[4, 2], [6, 2], [6, 3], [5, 2]]) for (let i = 0; i < 50; i++) {
    const p = Game.draw(people(n), t); assert.equal(p.length, n);
    const z = Array.from({ length: t }, (_, x) => Game.members(p, x).length); assert.ok(Math.max(...z) - Math.min(...z) <= 1); assert.ok(Game.teamsReady(p, t));
  }
  assert.ok(new Set(Array.from({ length: 60 }, () => Game.draw(people(4), 2).map(p => p.team).join(''))).size > 3);
});
test('hold: væk holdkammerat kan springes over, og sen spiller får det mindste hold', () => {
  let s = match([2, 3]); s = Game.act(s, { type: 'rank', order: s.cards }, 't0m0');
  assert.equal(Game.act(s, { type: 'skip' }, 't1m0', true), s);
  s = Game.presence(s, 't0m1', false); s = Game.act(s, { type: 'skip' }, 't1m0', true); assert.equal(s.turn, 1);
  s = Game.join(s, { id: 'ny', name: 'ny', on: true }); assert.equal(Game.teamOf(s, 'ny'), 0);
});
test('seat flytter spillere fra hold, der ikke findes mere', () => {
  const p = Game.seat(squad([2, 2, 2]), 2); assert.ok(p.every(x => x.team < 2)); assert.equal(Game.members(p, 0).length, 3);
});
