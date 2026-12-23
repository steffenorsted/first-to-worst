// Spillets regler. Ren logik uden skærm og netværk, så begge udgaver bruger præcis det samme.
// Rækkefølger er lister, hvor plads 0 er bedst.
const Game = (() => {
  const shuffle = (list, rnd = Math.random) => {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  // teams: 0 er alle sammen mod spillet, ellers antallet af hold, der spiller mod hinanden
  const DEFAULTS = { teams: 0, count: 5, mild: false, rounds: 1, packs: ['hverdag', 'mad', 'dansk', 'fritid', 'digital'], custom: [] };

  function pool(settings, packs) {
    const all = packs.filter(p => settings.packs.includes(p.id)).flatMap(p => p.topics);
    return [...new Set([...all, ...settings.custom])];
  }

  function deal(s) {
    let free = s.pool.filter(t => !s.used.includes(t));
    if (free.length < s.settings.count) {           // bunken er tom: bland de brugte igen
      s.used = [...s.cards];
      free = s.pool.filter(t => !s.used.includes(t));
      if (free.length < s.settings.count) { s.used = []; free = [...s.pool]; }
    }
    s.cards = shuffle(free).slice(0, s.settings.count);
    s.used = [...s.used, ...s.cards];
    s.guess = [...s.cards];
    s.secret = [];
    s.agree = [];
    s.shown = 0;
    s.phase = 'rank';
  }

  const members = (players, t) => players.filter(p => p.team === t);
  const teamsReady = (players, n) => Array.from({ length: n }, (_, t) => members(players, t).length).every(x => x > 1);
  const smallest = (players, n) => Array.from({ length: n }, (_, t) => t).reduce((a, b) => members(players, b).length < members(players, a).length ? b : a, 0);
  // Ryst posen: lige store hold (eller så tæt på som muligt) i tilfældig rækkefølge
  function draw(players, n, rnd) {
    const team = new Map(shuffle(players.map(p => p.id), rnd).map((id, i) => [id, i % n]));
    return players.map(p => ({ ...p, team: team.get(p.id) }));
  }
  // Sørger for, at alle har et hold, der findes
  function seat(players, n) {
    const out = [];
    for (const p of players) out.push({ ...p, team: p.team < n ? p.team : null });
    for (const p of out) if (p.team == null) p.team = smallest(out, n);
    return out;
  }
  // Holdene skiftes, og alle hold får lige mange ture, også når de ikke er lige store
  function teamOrder(players, n, rounds) {
    const most = Math.max(...Array.from({ length: n }, (_, t) => members(players, t).length));
    return Array.from({ length: most * rounds }, (_, i) => Array.from({ length: n }, (_, t) => {
      const m = members(players, t);
      return m[i % m.length].id;
    })).flat();
  }

  // players: [{ id, name, on, team }]
  function start(players, settings, packs) {
    const s = {
      players, settings, pool: pool(settings, packs), used: [], cards: [], turn: 0,
      order: settings.teams ? teamOrder(players, settings.teams, settings.rounds) : Array.from({ length: settings.rounds }, () => players.map(p => p.id)).flat(),
      score: { group: 0, game: 0 }, teamScore: Array(settings.teams || 0).fill(0), history: [],
    };
    deal(s);
    return s;
  }

  const ranker = s => s.order[s.turn];
  const teamOf = (s, id) => s.players.find(p => p.id === id)?.team;
  const mayGuess = (s, id) => id !== ranker(s) && (!s.settings.teams || teamOf(s, id) === teamOf(s, ranker(s)));
  const guessers = s => s.players.filter(p => p.on && mayGuess(s, p.id));

  // Alle mod spillet: 'hit' giver gruppen et point, 'miss' giver spillet et point, 'near' giver ingen point.
  // Hold: 'hit' giver holdet et point. Med milde point giver 'hit' to og 'near' ét.
  function judge(s, i) {
    const off = Math.abs(s.secret.indexOf(s.guess[i]) - i);
    return off === 0 ? 'hit' : s.settings.mild && off === 1 ? 'near' : 'miss';
  }

  function advance(s) {
    if (s.turn + 1 >= s.order.length) s.phase = 'end';
    else { s.turn++; deal(s); }
  }

  function checkAgreement(s) {
    const g = guessers(s);
    if (s.phase === 'guess' && g.length && g.every(p => s.agree.includes(p.id))) s.phase = 'reveal';
  }

  const samePile = (a, b) => Array.isArray(a) && a.length === b.length && new Set(a).size === a.length && a.every(x => b.includes(x));

  // Returnerer en ny tilstand, eller den samme hvis handlingen ikke er tilladt.
  // by: spillerens id. host: true for værten (og for den fælles telefon, der må alt).
  function act(old, a, by, host = false, shared = false) {
    if (!a || a.turn !== undefined && a.turn !== old.turn) return old;
    const s = structuredClone(old);
    const isRanker = shared || by === ranker(s);
    const isGuesser = shared || mayGuess(s, by);
    switch (a.type) {
      case 'redraw':
        if (s.phase !== 'rank' || !isRanker) return old;
        deal(s); return s;
      case 'rank':
        if (s.phase !== 'rank' || !isRanker || !samePile(a.order, s.cards)) return old;
        s.secret = [...a.order]; s.phase = 'guess'; return s;
      case 'move': {
        const from = s.guess.indexOf(a.item);
        if (s.phase !== 'guess' || !isGuesser || from < 0 || !Number.isInteger(a.to) || a.to < 0 || a.to >= s.guess.length || a.to === from) return old;
        s.guess.splice(a.to, 0, s.guess.splice(from, 1)[0]);
        s.agree = [];                              // et nyt bud skal godkendes af alle igen
        return s;
      }
      case 'agree':
        if (s.phase !== 'guess' || !isGuesser) return old;
        // buddet skal være det, spilleren så, da der blev trykket
        if (a.guess && a.guess.join('\n') !== s.guess.join('\n')) return old;
        s.agree = s.agree.includes(by) ? s.agree.filter(x => x !== by) : [...s.agree, by];
        checkAgreement(s); return s;
      case 'lock':
        if (s.phase !== 'guess' || !shared) return old;
        s.phase = 'reveal'; return s;
      case 'show':
        if (s.phase !== 'reveal' || !(isRanker || host) || a.shown !== s.shown || s.shown >= s.cards.length) return old;
        s.shown++;
        if (s.shown === s.cards.length) {
          const marks = s.guess.map((_, i) => judge(s, i));
          const group = marks.filter(m => m === 'hit').length, game = marks.filter(m => m === 'miss').length;
          s.score.group += group; s.score.game += game;
          const team = teamOf(s, ranker(s)), points = s.settings.mild ? group * 2 + marks.filter(m => m === 'near').length : group;
          if (s.settings.teams) s.teamScore[team] += points;
          s.history.push({ by: ranker(s), group, game, points, top: s.secret[0], bottom: s.secret.at(-1) });
        }
        return s;
      case 'next':
        if (s.phase !== 'reveal' || s.shown < s.cards.length || !(isRanker || host)) return old;
        advance(s); return s;
      case 'skip':                                 // rangøren er væk, eller der er ingen tilbage til at gætte
        if (!host || !(s.phase === 'rank' || s.phase === 'guess' && !guessers(s).length)) return old;
        advance(s); return s;
    }
    return old;
  }

  function join(old, player) {
    const s = structuredClone(old);
    if (s.settings.teams) player = { ...player, team: smallest(s.players, s.settings.teams) };
    s.players.push(player);
    if (s.phase !== 'end' && !s.settings.teams) s.order.push(player.id);   // på hold gætter en sen spiller med, så turene stadig er lige
    return s;
  }

  function presence(old, id, on) {
    const s = structuredClone(old);
    const p = s.players.find(x => x.id === id);
    if (p) p.on = on;
    if (!on) { s.agree = s.agree.filter(x => x !== id); checkAgreement(s); }
    return s;
  }

  // Det, én spiller må se. Facit sendes først, når det bliver vendt.
  function viewFor(s, id) {
    const { pool: _p, used: _u, secret, ...v } = structuredClone(s);
    const open = i => s.phase === 'end' || id === ranker(s) || i >= s.cards.length - s.shown;
    v.secret = secret.map((t, i) => open(i) ? t : null);
    v.settings.custom = [];
    return v;
  }

  return { DEFAULTS, shuffle, pool, start, act, join, presence, viewFor, ranker, guessers, judge, members, teamsReady, smallest, draw, seat, teamOf, mayGuess };
})();
if (typeof module !== 'undefined') module.exports = Game;
