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
