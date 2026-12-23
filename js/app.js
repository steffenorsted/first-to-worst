{
const $ = id => document.getElementById(id);
const app = $('app');
const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('hib:' + k)); } catch { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem('hib:' + k) : localStorage.setItem('hib:' + k, JSON.stringify(v)); } catch { /* spillet virker også uden */ } },
};
const names = l => new Intl.ListFormat('da').format(l);
const TEAMS = [['Hold Pink', 0], ['Hold Blå', 2], ['Hold Grøn', 3], ['Hold Orange', 1]];   // navn og figurens farve
const teamName = t => TEAMS[t][0];

// Inde i en Claude-artifact er direkte forbindelser mellem mobiler blokeret.
const phonesWork = 'RTCPeerConnection' in window && typeof Peer !== 'undefined' && !window.claude && !/claude/.test(location.hostname);

// ---------- Figurerne ----------
const COLORS = ['#ff6fa3', '#f2542d', '#2f6fed', '#12a594', '#9b4fb0'];
let clip = 0;
function blob(cx, base, w, h, color, mood) {       // mood: 0 = henrykt, 1 = helt mast
  const x = cx - w / 2, y = base - h, id = 'c' + ++clip, r = Math.min(h * .55, w * .3), ink = '#2b1330';
  const body = `M${x} ${base - r * .5}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${base - r * .5}Q${x + w} ${base} ${x + w - r * .5} ${base}H${x + r * .5}Q${x} ${base} ${x} ${base - r * .5}Z`;
  const ey = y + h * .42, my = y + h * .66, e = w * .15, s = Math.min(h * .11, 6), curve = h * .2 * (1 - mood * 2), sw = Math.max(2, s * .7);
  const eye = d => mood < .2 ? `<path d="M${cx + d - s * 1.4} ${ey + s * .6}q${s * 1.4} ${-s * 2.4} ${s * 2.8} 0"/>`
    : mood > .9 ? `<path d="M${cx + d - s} ${ey - s}l${s * 2} ${s * 2}m0 ${-s * 2}l${-s * 2} ${s * 2}"/>`
    : `<ellipse cx="${cx + d}" cy="${ey}" rx="${s}" ry="${s * (1.2 - mood * .5)}" fill="${ink}" stroke="none"/>`;
  return `<clipPath id="${id}"><path d="${body}"/></clipPath><path d="${body}" fill="${color}"/>
  <g clip-path="url(#${id})"><path d="M${x} ${base}V${base - h * .22}Q${cx} ${base - h * .04} ${x + w} ${base - h * .3}V${base}Z" fill="${ink}" opacity=".18"/><path d="M${x + r * .5} ${y + h * .3}Q${x + r * .6} ${y + h * .1} ${x + r * 1.5} ${y + h * .1}" fill="none" stroke="#fff" stroke-width="${sw * 1.4}" stroke-linecap="round" opacity=".6"/></g>
  <g fill="none" stroke="${ink}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${eye(-e)}${eye(e)}<path d="M${cx - w * .08} ${my - curve * .3}Q${cx} ${my + curve} ${cx + w * .08} ${my - curve * .3}"/></g>`;
}
const crown = (cx, y, k) => `<path d="M${cx - 20 * k} ${y}l${-4 * k} ${-22 * k}l${13 * k} ${9 * k}l${11 * k} ${-17 * k}l${11 * k} ${17 * k}l${13 * k} ${-9 * k}l${-4 * k} ${22 * k}z" fill="#ffe27a" stroke="#2b1330" stroke-width="${3 * k}" stroke-linejoin="round"/>`;
function face(i, n) {
  const m = n > 1 ? i / (n - 1) : 0, color = COLORS[Math.round(m * 4)];
  return `<svg class="face" viewBox="0 0 56 52" aria-hidden="true">${blob(28, 48, 38 + m * 14, 36 - m * 15, color, m)}${i ? '' : crown(28, 14, .42)}</svg>`;
}
const mascot = t => `<svg class="face" viewBox="0 0 56 52" aria-hidden="true">${blob(28, 48, 42, 36, COLORS[TEAMS[t][1]], 0)}</svg>`;
function tower() {
  const hs = [92, 74, 58, 44, 30], ws = [112, 138, 170, 208, 262];
  let y = 338, out = '<ellipse cx="190" cy="339" rx="160" ry="11" fill="#2b1330" opacity=".2"/>';
  for (let i = 4; i >= 0; i--) { out += blob(180 + [6, -5, 7, -4, 0][i], y, ws[i], hs[i], COLORS[i], i / 4); y -= hs[i] - 3; }
  return `<svg class="hero" viewBox="0 0 360 354" role="img" aria-label="Fem figurer i en stak. Den øverste er glad og har krone på, den nederste er mast flad.">${out}${crown(186, y + 5, 1)}</svg>`;
}
const arrow = up => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${up ? 'M5 15l7-7 7 7' : 'M5 9l7 7 7-7'}"/></svg>`;

// ---------- Tilstand ----------
const prefs = { names: [], sides: [], ...Game.DEFAULTS, teams: 2, ...store.get('prefs') };
const ui = { screen: 'home', mode: null, ready: false, draft: null, status: '', error: '', name: store.get('name') || '', code: '' };
let game = null;                                   // hele spillet: på den delte telefon eller hos værten
let view = null;                                   // det, denne mobil må se
let me = null, net = null, room = null;            // room: { code, keys: {nøgle: spiller-id}, next }
const lines = new Map();                           // forbindelse -> spiller-id (kun hos værten)
let key = store.get('key');
if (!key) store.set('key', key = [...crypto.getRandomValues(new Uint32Array(4))].map(n => n.toString(36)).join(''));

const settings = () => ({ teams: prefs.teams, count: prefs.count, mild: prefs.mild, rounds: prefs.rounds, packs: prefs.packs, custom: prefs.custom });
const who = id => view.players.find(p => p.id === id)?.name || '?';

function changed(next) {                           // ny tilstand på den delte telefon eller hos værten
  if (next === game) return;
  const turn = game?.turn, phase = game?.phase;
  game = next;
  if (ui.mode === 'hot') { if (game.turn !== turn || game.phase !== phase && game.phase !== 'end') ui.ready = false; if (game.phase === 'reveal') ui.ready = true; }
  save(); share();
}
function save() {
  if (ui.mode === 'hot') store.set('hot', game);
  if (ui.mode === 'host') store.set('host', { ...room, game });
}
function share() {
  if (ui.mode === 'hot') view = game;
  if (ui.mode === 'host') {
    for (const [c, id] of lines) net.send(c, { t: 'view', me: id, view: seenBy(id) });
    view = seenBy(me);
  }
  render();
}
const seenBy = id => game.phase === 'lobby' ? { phase: 'lobby', teams: game.teams, players: game.players } : Game.viewFor(game, id);
function send(a) {
  a.turn = view.turn;
  if (ui.mode === 'guest') net.send({ t: 'act', a });
  else changed(Game.act(game, a, me, ui.mode === 'host', ui.mode === 'hot'));
}

// ---------- Vært ----------
function openRoom(saved) {
  ui.mode = 'host'; ui.screen = 'game'; ui.status = ''; ui.error = '';
  if (saved) { room = { code: saved.code, keys: saved.keys, next: saved.next }; game = saved.game; game.players.forEach(p => p.on = p.id === 'p1'); if (game.phase === 'lobby') { game.teams = prefs.teams; if (prefs.teams) game.players = Game.seat(game.players, prefs.teams); } }
  else { room = { code: Net.newCode(), keys: { [key]: 'p1' }, next: 2 }; game = { phase: 'lobby', teams: prefs.teams, players: [{ id: 'p1', name: ui.name, on: true, team: 0 }] }; }
  me = 'p1';
  net = Net.host(room.code, {
    status(s) { ui.status = s === 'open' ? '' : s; render(); },
    left(c) { const id = lines.get(c); lines.delete(c); if (id && ![...lines.values()].includes(id)) changed(Game.presence(game, id, false)); },
    message(c, m) {
      if (m.t === 'hello') return hello(c, m);
      const id = lines.get(c);
      if (id && m.t === 'act' && game.phase === 'lobby') return m.a?.type === 'team' && setTeam(id, m.a.team);
      if (id && m.t === 'act') {
        const next = Game.act(game, m.a, id);
        next === game ? net.send(c, { t: 'view', me: id, view: seenBy(id) }) : changed(next);
      }
    },
  });
  save(); share(); stayAwake();
}
function hello(c, m) {
  const name = tidy(m.name), k = String(m.key || '').slice(0, 60);
  if (!name || !k) return;
  let id = Object.hasOwn(room.keys, k) ? room.keys[k] : null;
  if (!id) {
    const same = game.players.find(p => p.name.toLowerCase() === name.toLowerCase());
    if (same?.on) return net.send(c, { t: 'no', why: 'Navnet er allerede i brug. Vælg et andet.' });
    if (same) id = same.id;                        // samme person på en ny mobil eller browser
    else if (game.players.length >= 12) return net.send(c, { t: 'no', why: 'Rummet er fuldt. Der er plads til 12.' });
  }
  for (const [old, x] of lines) if (x === id && old !== c) { lines.delete(old); net.drop(old); }
  let next = game;
  if (id && game.players.some(p => p.id === id)) next = Game.presence(game, id, true);
  else {
    id ??= 'p' + room.next++;
    const p = { id, name, on: true };
    next = game.phase === 'lobby' ? { ...game, players: [...game.players, { ...p, team: Game.smallest(game.players, game.teams || 1) }] } : Game.join(game, p);
  }
  room.keys[k] = id; lines.set(c, id);
  changed(next);
}
function setTeam(id, team) {
  if (Number.isInteger(team) && team >= 0 && team < game.teams) changed({ ...game, players: game.players.map(p => p.id === id ? { ...p, team } : p) });
}
function removePlayer(id) {
  for (const [c, x] of lines) if (x === id) { net.send(c, { t: 'no', why: 'Værten har fjernet dig fra rummet.' }); lines.delete(c); }
  for (const k in room.keys) if (room.keys[k] === id) delete room.keys[k];
  changed({ ...game, players: game.players.filter(p => p.id !== id) });
}

// ---------- Gæst ----------
function joinRoom(code, name) {
  ui.mode = 'guest'; ui.screen = 'game'; ui.error = ''; ui.status = 'joining'; ui.code = code; view = null;
  history.replaceState(null, '', '#' + code);          // så en genindlæsning finder tilbage til rummet
  net = Net.guest(code, () => ({ key, name }), {
    status(s) { ui.status = s; render(); },
    message(m) {
      if (m?.t === 'no') { leave(); ui.screen = 'join'; ui.code = code; ui.error = String(m.why); return render(); }
      if (m?.t !== 'view') return;
      ui.status = ''; me = m.me;
      if (view?.turn !== m.view.turn) ui.draft = null;
      view = m.view;
      store.set('guest', { code, name });
      render();
    },
  });
  render(); stayAwake();
}
function leave() {
  net?.stop(); net = null; lines.clear(); game = view = room = me = null;
  if (ui.mode) store.set(ui.mode, null);
  ui.mode = null; ui.screen = 'home'; ui.draft = null; ui.status = ''; ui.ready = false;
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  lock?.release().catch(() => {}); lock = null;
  render();
}
let lock = null;
async function stayAwake() {
  if (!ui.mode || !navigator.wakeLock || document.visibilityState !== 'visible') return;
  try { lock = await navigator.wakeLock.request('screen'); } catch { /* skærmen må så passes i hånden */ }
}
document.addEventListener('visibilitychange', stayAwake);

// ---------- Skærme ----------
const tidy = t => String(t || '').trim().replace(/\s+/g, ' ').slice(0, 20);
const btn = (act, text, cls = '', more = '') => `<button data-act="${act}" class="${cls}" ${more}>${text}</button>`;

function home() {
  const hot = store.get('hot'), host = phonesWork && store.get('host'), guest = phonesWork && store.get('guest');
  return `<div class="center stack"><p class="edition"><b>Fam Ø</b> - <span>Xmas 2026 Special Edition</span></p><h1>First to Wörst</h1><p>Én rangerer fem ting fra bedst til værst. De andre gætter rækkefølgen.</p></div>
  ${tower()}
  <div class="stack">
    ${hot ? btn('resume-hot', 'Fortsæt spillet på denne telefon') : ''}${host ? btn('resume-host', `Fortsæt rum ${esc(host.code)}`) : ''}${guest ? btn('resume-guest', `Tilbage til rum ${esc(guest.code)}`) : ''}
    ${btn('new-hot', 'Spil på én telefon', hot || host || guest ? 'quiet' : '')}
    ${phonesWork ? btn('new-host', 'Spil på hver jeres mobil', 'quiet') + btn('go-join', 'Jeg har en kode', 'link')
      : '<p class="note">I denne visning kan I spille på én delt telefon. Hver jeres mobil virker først, når spillet ligger på sin egen adresse.</p>'}
  </div>
  <details><summary>Sådan spiller I</summary><div class="stack"><p>Rangøren lægger emnerne i rækkefølge efter egen smag. De andre bliver enige om et bud. Derefter vendes facit fra bunden, og rangøren må forsvare sig.</p><p>På hold gætter kun rangørens egne holdkammerater. Rigtige placeringer giver holdet point, og holdet med flest point vinder.</p><p>Spiller I alle mod spillet, giver hver rigtig placering gruppen et point. Hver forkert giver spillet et point. Når alle har været rangør, vinder den højeste score, og ved uafgjort vinder gruppen.</p></div></details>`;
}

const radio = (name, now, list) => `<div class="opts">${list.map(([v, t]) => `<label><input type="radio" id="${name}-${v}" name="${name}" value="${v}" ${String(now) === String(v) ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>`;
function options() {
  return `<fieldset><legend>Emner</legend><div class="opts">${PACKS.map(p => `<label><input type="checkbox" name="pack" value="${p.id}" ${prefs.packs.includes(p.id) ? 'checked' : ''}><span>${p.name}</span></label>`).join('')}</div></fieldset>
  <fieldset><legend>Emner per runde</legend>${radio('count', prefs.count, [[5, 'Fem'], [3, 'Tre, hurtigt spil']])}</fieldset>
  <fieldset><legend>Point</legend>${radio('mild', prefs.mild, [[false, 'Klassisk'], [true, 'Mild']])}<p class="mute" id="mild-text">${mildText()}</p></fieldset>
  <fieldset><legend>Hver spiller er rangør</legend>${radio('rounds', prefs.rounds, [[1, 'Én gang'], [2, 'To gange']])}</fieldset>
  <details ${prefs.custom.length ? 'open' : ''}><summary>Tilføj egne emner</summary><label for="custom">Ét emne per linje</label><textarea id="custom" maxlength="8000" placeholder="Fars vittigheder&#10;Turen til Bornholm">${esc(prefs.custom.join('\n'))}</textarea></details>`;
}
const modes = () => `<fieldset><legend>Hvem spiller I mod?</legend>${radio('versus', prefs.teams > 0, [[true, 'Hold mod hold'], [false, 'Alle mod spillet']])}</fieldset>
  ${prefs.teams ? `<fieldset><legend>Antal hold</legend>${radio('teams', prefs.teams, [[2, 'To'], [3, 'Tre'], [4, 'Fire']])}</fieldset>` : ''}`;
const hotPlayers = () => prefs.names.map((name, i) => ({ id: 'p' + (i + 1), name, on: true, team: prefs.sides[i] }));
// edit: må flytte og fjerne alle. own: spillerens eget id, når man kun må vælge hold for sig selv.
function board(players, n, { edit = false, own = null, fixed = null } = {}) {
  const row = (p, t) => `<li class="${p.on ? '' : 'off'}"><span>${esc(p.name)}${p.on ? '' : ' (væk)'}</span>${edit ? btn('move-team', 'Flyt', 'mini', `data-id="${p.id}" data-team="${(t + 1) % n}" id="mv-${p.id}" aria-label="Flyt ${esc(p.name)} til ${teamName((t + 1) % n)}"`) + (p.id === fixed ? '' : btn('remove', '×', 'mini x', `data-id="${p.id}" aria-label="Fjern ${esc(p.name)}"`)) : ''}</li>`;
  const mine = own && players.find(p => p.id === own)?.team;
  return `<div class="teams">${Array.from({ length: n }, (_, t) => {
    const m = Game.members(players, t);
    return `<section class="team"><h3>${mascot(t)}${teamName(t)}</h3><ul>${m.map(p => row(p, t)).join('') || '<li class="mute">Ingen endnu</li>'}</ul>${own ? t === mine ? '<p class="mute">Dit hold</p>' : btn('my-team', 'Skift hertil', 'mini', `data-team="${t}" aria-label="Skift til ${teamName(t)}"`) : ''}</section>`;
  }).join('')}</div>`;
}
const shake = on => btn('shake', 'Ryst posen', 'quiet', `id="shake" ${on ? '' : 'disabled'}`);
function blocker(players) {                        // hvorfor spillet ikke kan starte endnu
  players = players.filter(p => p.on);
  if (tooFew()) return 'Vælg mindst én pakke med emner.';
  if (!prefs.teams) return players.length < 2 ? 'I skal være mindst to.' : '';
  return Game.teamsReady(players, prefs.teams) ? '' : players.length < prefs.teams * 2 ? `${TALWORD[prefs.teams]} hold kræver mindst ${prefs.teams * 2} spillere.` : 'Der skal være mindst to på hvert hold.';
}
const TALWORD = { 2: 'To', 3: 'Tre', 4: 'Fire' };
const starter = (act, players) => `<div class="foot">${btn(act, 'Start spillet', '', `id="start" ${blocker(players) ? 'disabled' : ''}`)}<p id="few">${blocker(players)}</p></div>`;
const mildText = () => prefs.teams ? prefs.mild ? 'Rigtig plads giver to point. Én plads ved siden af giver ét.' : 'Hver rigtig plads giver holdet ét point.' : prefs.mild ? 'Er I kun én plads ved siden af, får ingen point.' : 'Kun den helt rigtige plads tæller for gruppen.';
const tooFew = () => Game.pool(settings(), PACKS).length < prefs.count;
const bar = title => `<header><span>${title}</span>${btn('home', 'Tilbage', 'link')}</header>`;

function setupHot() {
  return `${bar('På én telefon')}<h2>Hvem er med?</h2>
  <form class="row" data-form="add"><input type="text" id="new-name" maxlength="20" placeholder="Navn" aria-label="Navn på spiller" autocomplete="off" enterkeyhint="done"><button>Tilføj</button></form>
  ${prefs.teams ? board(hotPlayers(), prefs.teams, { edit: true }) + shake(prefs.names.length > 2)
    : `<ul class="names">${hotPlayers().map(p => `<li>${esc(p.name)}${btn('remove', '×', '', `data-id="${p.id}" aria-label="Fjern ${esc(p.name)}"`)}</li>`).join('')}</ul>`}
  ${modes()}${options()}<div class="fill"></div>${starter('start-hot', hotPlayers())}`;
}
function setupHost() {
  return `${bar('På hver jeres mobil')}<h2>Åbn et rum</h2><p>Din mobil styrer spillet, så hold skærmen tændt undervejs.</p>
  <form class="stack" data-form="host"><label for="host-name">Dit navn</label><input type="text" id="host-name" maxlength="20" value="${esc(ui.name)}" autocomplete="nickname" required><button>Åbn rummet</button></form>`;
}
function joinForm() {
  return `${bar('Gå med i et rum')}<h2>Hvem er du?</h2>${ui.error ? `<p class="bar" role="alert">${esc(ui.error)}</p>` : ''}
  <form class="stack" data-form="join"><label for="join-code">Rummets kode</label><input type="text" id="join-code" value="${esc(ui.code)}" maxlength="5" autocapitalize="characters" autocomplete="off" spellcheck="false" required>
  <label for="join-name">Dit navn</label><input type="text" id="join-name" maxlength="20" value="${esc(ui.name)}" autocomplete="nickname" required><button>Gå med</button></form>`;
}

const STATUS = {
  joining: 'Forbinder til rummet. Det kan tage op til et halvt minut.', missing: 'Rummet svarer ikke. Tjek koden, og at spillet er åbent på værtens skærm. Jeg prøver igen.',
  lost: 'Forbindelsen er væk. Jeg prøver igen.', taken: 'Rummet er ved at blive åbnet igen. Det kan tage et minut.', unsupported: 'Denne browser kan ikke forbinde til andre mobiler. Prøv Safari eller Chrome.',
};
const top = text => `<header><span>${text}</span>${btn('quit', ui.mode === 'guest' ? 'Forlad' : 'Afslut', 'link')}</header>${ui.status ? `<p class="bar" role="status">${STATUS[ui.status]}</p>` : ''}`;

function lobby() {
  const isHost = ui.mode === 'host', list = `<ul class="names">${view.players.map(p => `<li class="${isHost && p.id !== me ? '' : 'solo'} ${p.on ? '' : 'off'}">${esc(p.name)}${p.on ? '' : ' (væk)'}${isHost && p.id !== me ? btn('remove', '×', '', `data-id="${p.id}" aria-label="Fjern ${esc(p.name)}"`) : ''}</li>`).join('')}</ul>`;
  if (!isHost) return `${top(`Rum ${esc(ui.code)}`)}<div class="center stack"><h2>Du er med</h2><p>${view.teams ? 'Vælg dit hold, eller lad værten ryste posen.' : 'Spillet går i gang, når værten trykker start.'}</p></div>${view.teams ? board(view.players, view.teams, { own: me }) + '<p class="mute">Spillet går i gang, når værten trykker start.</p>' : tower() + list}`;
  const url = roomUrl();
  const qr = qrcode(0, 'M'); qr.addData(url); qr.make();
  return `${top('Rummet er åbent')}<div class="center stack" style="justify-items:center"><p>Scan koden med kameraet</p><img class="qr" alt="QR-kode til rummet" src="${qr.createDataURL(6, 0)}"><p>eller åbn spillet og skriv</p><div class="code">${room.code}</div>${btn('copy', 'Kopiér link', 'link', 'id="copy"')}</div>
  <h2>Med i rummet</h2>${view.teams ? board(view.players, view.teams, { edit: true, fixed: me }) + shake(view.players.length > 2) : list}${modes()}${options()}<div class="fill"></div>${starter('start-host', view.players)}`;
}
const roomUrl = () => location.href.split('#')[0] + '#' + room.code;

// list: emner i rækkefølge. extra(i): tekst under emnet. side(i): indhold til højre.
function ranking(list, { can = false, extra = () => '', side = () => '', pop = -1 } = {}) {
  const n = list.length;
  return `<div class="ends"><span>Bedst</span></div><ol class="rank ${can ? 'can' : ''}">${list.map((t, i) => `<li data-item="${esc(t ?? '')}" data-i="${i}" class="${i === pop ? 'pop' : ''}">${face(i, n)}<span><b>${t == null ? '?' : esc(t)}</b>${extra(i)}</span>${can
    ? `<span class="nudge">${btn('up', arrow(true), '', `data-i="${i}" ${i ? '' : 'disabled'} aria-label="Flyt ${esc(t)} op"`)}${btn('down', arrow(false), '', `data-i="${i}" ${i < n - 1 ? '' : 'disabled'} aria-label="Flyt ${esc(t)} ned"`)}</span>` : side(i)}</li>`).join('')}</ol><div class="ends"><span>Værst</span></div>`;
}

function play() {
  const s = view, r = Game.ranker(s), hot = ui.mode === 'hot', mine = hot || r === me, name = esc(who(r)), n = s.cards.length;
  const teams = s.settings.teams, side = teams ? Game.teamOf(s, r) : null, our = !teams || !hot && Game.teamOf(s, me) === side;
  const mates = teams ? esc(names(s.players.filter(p => p.team === side && p.id !== r).map(p => p.name))) : '';
  const head = top(`Runde ${s.turn + 1} af ${s.order.length}`) + (teams ? `<p class="turn">${mascot(side)}<span>${teamName(side)} er på</span></p>` : '');
  const skip = ui.mode === 'host' && !mine && s.phase === 'rank' && !s.players.find(p => p.id === r).on ? btn('skip', `Spring ${name} over`, 'quiet') : '';

  if (s.phase === 'end') return ending(s);

  if (hot && !ui.ready) return s.phase === 'rank'
    ? `${head}<div class="center stack"><h2>Giv telefonen til ${name}</h2><p>Kun ${name} må se skærmen nu.</p></div>${tower()}<div class="fill"></div>${btn('ready', `Jeg er ${name}`)}`
    : teams ? `${head}<div class="center stack"><h2>Giv telefonen til ${mates}</h2><p>${name} har låst sin rækkefølge og holder masken. Kun ${teamName(side)} må gætte.</p></div>${tower()}<div class="fill"></div>${btn('ready', 'Klar til at gætte')}`
    : `${head}<div class="center stack"><h2>Læg telefonen midt på bordet</h2><p>${name} har låst sin rækkefølge. Nu gætter resten sammen, og ${name} holder masken.</p></div>${tower()}<div class="fill"></div>${btn('ready', 'Vi er klar til at gætte')}`;

  if (s.phase === 'rank') {
    if (!mine) return `${head}<div class="center stack"><h2>${name} tænker</h2><p>Emnerne bliver lagt i rækkefølge i hemmelighed. ${our ? 'Du kan allerede nu overveje dit bud.' : `Bagefter gætter ${mates}.`}</p></div><ul class="names">${s.cards.map(t => `<li class="solo">${esc(t)}</li>`).join('')}</ul>${tower()}${skip}`;
    if (!ui.draft || ui.draft.length !== n || ui.draft.some(t => !s.cards.includes(t))) ui.draft = [...s.cards];
    return `${head}<h2>${hot ? name + ', hvad' : 'Hvad'} er bedst?</h2><p>Læg emnerne i din egen rækkefølge. Træk i dem, eller brug pilene.</p>${ranking(ui.draft, { can: true })}<div class="fill"></div><div class="foot">${btn('lock-rank', 'Lås rækkefølgen')}${btn('redraw', 'Giv mig andre emner', 'link')}</div>`;
  }

  if (s.phase === 'guess') {
    const stuck = ui.mode === 'host' && !Game.guessers(s).length ? `<p class="note">Der er ingen tilbage til at gætte.</p>${btn('skip', 'Spring runden over', 'quiet')}` : '';
    if (!hot && !mine && !Game.mayGuess(s, me)) return `${head}<h2>${mates} gætter</h2><p>Følg med, men lad være med at hjælpe.</p>${ranking(s.guess)}${stuck}`;
    if (!hot && mine) return `${head}<h2>${teams ? mates + ' gætter' : 'De andre gætter'}</h2><p>Hold masken. Her er deres bud lige nu.</p>${ranking(s.guess, { extra: i => `<small>Du har den som nummer ${s.secret.indexOf(s.guess[i]) + 1}</small>` })}${stuck}`;
    const g = Game.guessers(s), yes = g.filter(p => s.agree.includes(p.id)), wait = g.filter(p => !s.agree.includes(p.id));
    return `${head}<h2>Hvad mener ${name}?</h2><p>${g.length < 2 && (teams || !hot) ? 'Læg emnerne, som du tror, de ligger.' : hot ? 'Bliv enige om rækkefølgen.' : 'I flytter rundt på den samme liste, så snak sammen.'}</p>${ranking(s.guess, { can: true })}<div class="fill"></div><div class="foot">${hot ? btn('lock-guess', 'Lås buddet og vend facit')
      : btn('agree', s.agree.includes(me) ? 'Fortryd mit ja' : g.length < 2 ? 'Lås buddet' : 'Jeg er enig', s.agree.includes(me) ? 'quiet' : '') + `<p class="mute">${yes.length ? `Mangler ${esc(names(wait.map(p => p.name)))}` : g.length < 2 ? '' : 'Buddet låses, når alle er enige.'}</p>`}</div>`;
  }

  // Afsløring, fra bunden og op
  const at = n - s.shown, done = s.shown === n, lead = mine || ui.mode === 'host';
  const label = { hit: 'Rigtig', near: 'Tæt på', miss: 'Forkert' };
  const marks = s.guess.map((_, i) => i >= at ? Game.judge(s, i) : null), hits = marks.filter(m => m === 'hit').length;
  const t = at < n ? esc(s.secret[at]) : '';
  const talk = !s.shown ? `Vi begynder nederst. ${hot ? name : mine ? 'Du' : name} vender ét emne ad gangen.`
    : done ? `${name} sætter ${t} allerøverst.` : s.shown === 1 ? `Helt i bund ligger ${t}. ${name}, hvorfor?` : `Nummer ${at + 1} er ${t}.`;
  const list = ranking(s.guess.map((_, i) => i >= at ? s.secret[i] : null), {
    pop: s.shown ? at : -1,
    extra: i => `<small>${i < at || marks[i] !== 'hit' ? `${our ? 'Jeres bud' : 'Buddet'}: ${esc(s.guess[i])}` : our ? 'Det gættede I også' : 'Rigtigt gættet'}</small>`,
    side: i => marks[i] ? `<span class="mark ${marks[i]}">${label[marks[i]]}</span>` : '',
  });
  const last = s.turn + 1 >= s.order.length;
  const again = hot || lead;
  return `${head}<h2>${done ? `${hits} ud af ${n} rigtige` : 'Facit'}</h2><p aria-live="polite">${talk}</p>${list}${done ? scores(s) : ''}<div class="fill"></div><div class="foot">${!again ? `<p class="mute">${name} styrer afsløringen.</p>`
    : done ? btn('next', last ? 'Se resultatet' : 'Næste runde') : btn('show', s.shown ? `Vend nummer ${at}` : `Vend nummer ${n}`)}</div>`;
}
const scores = s => s.settings.teams ? `<div class="score">${s.teamScore.map((x, t) => `<div><strong>${x}</strong>${teamName(t)}</div>`).join('')}</div>` : `<div class="score"><div><strong>${s.score.group}</strong>Gruppen</div><div><strong>${s.score.game}</strong>Spillet</div></div>`;

function teamEnding(s) {
  const max = Math.max(...s.teamScore), won = s.teamScore.flatMap((x, t) => x === max ? [t] : []);
  const rank = s.teamScore.map((x, t) => [x, t]).sort((a, b) => b[0] - a[0]);
  const again = ui.mode === 'guest' ? '<p class="mute">Værten kan starte et nyt spil.</p>' : btn('again', 'Spil igen med samme hold') + btn('new-teams', 'Lav nye hold', 'link');
  return `${top('Slut')}<div class="center stack"><h1>${won.length > 1 ? 'Uafgjort' : `${teamName(won[0])} vinder`}</h1><p>${won.length > 1 ? `${names(won.map(teamName))} deler sejren med ${max} point.` : `${esc(names(Game.members(s.players, won[0]).map(p => p.name)))} kender hinanden bedst.`}</p></div>
  <ol class="podium">${rank.map(([x, t]) => `<li class="${x === max ? 'win' : ''}">${mascot(t)}<span><b>${teamName(t)}</b><small>${esc(names(Game.members(s.players, t).map(p => p.name)))}</small></span><strong>${x}</strong></li>`).join('')}</ol>
  <table><thead><tr><th>Rangør</th><th>Øverst</th><th>Helt i bund</th><th>Point</th></tr></thead><tbody>${s.history.map(h => `<tr><td>${esc(who(h.by))}</td><td>${esc(h.top)}</td><td>${esc(h.bottom)}</td><td>${h.points}</td></tr>`).join('')}</tbody></table><div class="fill"></div><div class="foot">${again}</div>`;
}
function ending(s) {
  if (s.settings.teams) return teamEnding(s);
  const won = s.score.group >= s.score.game, tie = s.score.group === s.score.game;
  const best = [...s.history].sort((a, b) => b.group - a.group)[0];
  const again = ui.mode === 'guest' ? '<p class="mute">Værten kan starte et nyt spil.</p>' : btn('again', 'Spil igen med nye emner');
  return `${top('Slut')}<div class="center stack"><h1>${won ? 'Gruppen vinder' : 'Spillet vinder'}</h1><p>${!s.history.length ? 'Der blev ikke spillet nogen runder.' : tie ? 'Det står lige, og så går sejren til jer.' : won ? 'I kender hinanden bedre end de fleste.' : 'I har stadig noget at lære om hinanden.'}</p></div>${tower()}${scores(s)}
  ${best?.group ? `<p>${esc(who(best.by))} var lettest at læse med ${best.group} rigtige.</p>` : ''}
  <table><thead><tr><th>Rangør</th><th>Øverst</th><th>Helt i bund</th><th>Rigtige</th></tr></thead><tbody>${s.history.map(h => `<tr><td>${esc(who(h.by))}</td><td>${esc(h.top)}</td><td>${esc(h.bottom)}</td><td>${h.group}</td></tr>`).join('')}</tbody></table><div class="fill"></div><div class="foot">${again}</div>`;
}

// ---------- Tegning ----------
let drag = null, shownScreen = '';
function render() {
  if (drag) return;                                // tegnes, når emnet slippes
  const before = new Map([...app.querySelectorAll('ol.can li')].map(li => [li.dataset.item, li.getBoundingClientRect().top]));
  const focus = document.activeElement, fid = focus?.id, fact = focus?.dataset?.act, fitem = focus?.closest?.('li')?.dataset.item;
  const typed = fid && /INPUT|TEXTAREA/.test(focus.tagName) && !/radio|checkbox/.test(focus.type) ? focus.value : null;
  const screen = ui.screen !== 'game' ? ui.screen : !view ? 'connecting' : [view.phase, view.turn, ui.ready].join();
  app.innerHTML = ui.screen === 'home' ? home() : ui.screen === 'hot' ? setupHot() : ui.screen === 'host' ? setupHost() : ui.screen === 'join' ? joinForm()
    : !view ? `${top(`Rum ${esc(ui.code)}`)}${tower()}` : view.phase === 'lobby' ? lobby() : play();
  if (screen !== shownScreen) { shownScreen = screen; scrollTo(0, 0); }
  else {
    const el = fid ? $(fid) : fitem && fact ? [...app.querySelectorAll(`li [data-act="${fact}"]`)].find(b => b.closest('li').dataset.item === fitem) : fact && app.querySelector(`[data-act="${fact}"]`);
    if (el) { if (typed != null) el.value = typed; el.focus({ preventScroll: true }); }
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) for (const li of app.querySelectorAll('ol.can li')) {
      const d = before.get(li.dataset.item) - li.getBoundingClientRect().top;
      if (d) li.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 180, easing: 'ease-out' });
    }
  }
}

function move(item, to) {
  if (view.phase === 'rank') {
    const from = ui.draft.indexOf(item);
    if (from < 0) return;
    ui.draft.splice(to, 0, ui.draft.splice(from, 1)[0]);
    render();
  } else {
    send({ type: 'move', item, to });
    if (ui.mode !== 'guest') return;
    view.guess.splice(to, 0, view.guess.splice(view.guess.indexOf(item), 1)[0]);  // vis det med det samme; værten retter til
    view.agree = [];
    render();
  }
}

// Træk i listen
app.addEventListener('pointerdown', e => {
  const li = e.target.closest('ol.can li');
  if (!li || e.target.closest('button') || e.button || drag) return;
  const all = [...li.parentNode.children];
  drag = { li, id: e.pointerId, y: e.clientY, from: all.indexOf(li), to: all.indexOf(li), all, tops: all.map(x => x.offsetTop), step: all[1].offsetTop - all[0].offsetTop };
  li.setPointerCapture(e.pointerId);
  li.classList.add('held');
});
app.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const d = e.clientY - drag.y, y = drag.tops[drag.from] + d;
  drag.li.style.transform = `translateY(${d}px)`;
  drag.to = drag.tops.reduce((b, t, i) => Math.abs(t - y) < Math.abs(drag.tops[b] - y) ? i : b, 0);
  const h = drag.li.offsetHeight + 8;
  drag.all.forEach((x, i) => { if (x !== drag.li) x.style.transform = i > drag.from && i <= drag.to ? `translateY(${-h}px)` : i < drag.from && i >= drag.to ? `translateY(${h}px)` : ''; });
});
function drop(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const { li, from, to } = drag;
  drag = null;
  if (e.type === 'pointerup' && to !== from) move(li.dataset.item, to);
  if (li.isConnected) render();
}
app.addEventListener('pointerup', drop);
app.addEventListener('pointercancel', drop);

// ---------- Handlinger ----------
let onYes = null;
function ask(q, yes, fn) { $('ask-q').textContent = q; $('ask-yes').textContent = yes; onYes = fn; $('ask').showModal(); }
$('ask-no').onclick = () => $('ask').close();
$('ask-yes').onclick = () => { $('ask').close(); onYes(); };

const beginHot = () => {
  ui.mode = 'hot'; ui.screen = 'game'; ui.ready = false; ui.draft = null; game = null;
  changed(Game.start(hotPlayers(), settings(), PACKS)); stayAwake();
};
const toLobby = () => { ui.draft = null; changed({ phase: 'lobby', teams: prefs.teams, players: prefs.teams ? Game.seat(game.players, prefs.teams) : game.players }); };
const beginHost = () => {
  if (blocker(game.players)) return toLobby();     // nogen er gået: lav nye hold først
  ui.draft = null;
  changed(Game.start(Game.shuffle(game.players.filter(p => p.on)), settings(), PACKS));
};
// Ændrer spillerne på den skærm, vi står på: opsætningen på én telefon eller værtens rum
function reseat(players) {
  if (ui.mode === 'host') return changed({ ...game, teams: prefs.teams, players });
  prefs.names = players.map(p => p.name); prefs.sides = players.map(p => p.team ?? null);
  store.set('prefs', prefs); render();
}
const seated = () => { const p = ui.mode === 'host' ? game.players : hotPlayers(); return prefs.teams ? Game.seat(p, prefs.teams) : p; };

const acts = {
  home() { ui.screen = 'home'; ui.error = ''; render(); },
  'new-hot'() { ui.screen = 'hot'; reseat(seated()); },
  'new-host'() { ui.screen = 'host'; render(); },
  'go-join'() { ui.screen = 'join'; render(); },
  'resume-hot'() { ui.mode = 'hot'; ui.screen = 'game'; game = store.get('hot'); ui.ready = game.phase === 'reveal'; share(); stayAwake(); },
  'resume-host'() { openRoom(store.get('host')); },
  'resume-guest'() { const g = store.get('guest'); joinRoom(g.code, g.name); },
  'start-hot': beginHot, 'start-host': beginHost,
  remove(b) { ui.mode === 'host' ? removePlayer(b.dataset.id) : reseat(hotPlayers().filter(p => p.id !== b.dataset.id)); },
  'move-team'(b) { reseat(seated().map(p => p.id === b.dataset.id ? { ...p, team: +b.dataset.team } : p)); },
  'my-team'(b) { net.send({ t: 'act', a: { type: 'team', team: +b.dataset.team } }); },
  shake() {
    reseat(Game.draw(seated(), prefs.teams));
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) for (const el of app.querySelectorAll('.team')) el.animate([0, -5, 5, -4, 3, 0].map(d => ({ transform: `rotate(${d}deg)` })), { duration: 450 });
  },
  'new-teams'() {
    if (ui.mode === 'host') return toLobby();
    leave(); ui.screen = 'hot'; render();
  },
  async copy(b) { try { await navigator.clipboard.writeText(roomUrl()); b.textContent = 'Kopieret'; } catch { b.textContent = roomUrl(); } },
  ready() { ui.ready = true; ui.draft = null; render(); },
  up(b) { move(b.closest('li').dataset.item, +b.dataset.i - 1); },
  down(b) { move(b.closest('li').dataset.item, +b.dataset.i + 1); },
  redraw() { ui.draft = null; send({ type: 'redraw' }); },
  'lock-rank'() { const order = ui.draft; if (ui.mode !== 'guest') ui.draft = null; send({ type: 'rank', order }); },
  'lock-guess'() { send({ type: 'lock' }); },
  agree() { send({ type: 'agree', guess: view.guess }); },
  show() { send({ type: 'show', shown: view.shown }); },
  next() { ui.draft = null; send({ type: 'next' }); },
  skip() { send({ type: 'skip' }); },
  again() { ui.mode === 'hot' ? beginHot() : beginHost(); },
  quit() {
    if (view?.phase === 'end') return leave();
    ask(ui.mode === 'host' ? 'Vil du lukke rummet for alle?' : ui.mode === 'guest' ? 'Vil du forlade rummet?' : 'Vil I afslutte spillet?', 'Ja', leave);
  },
};
app.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) acts[b.dataset.act](b); });
app.addEventListener('submit', e => {
  e.preventDefault();
  const kind = e.target.dataset.form;
  if (kind === 'add') {
    const n = tidy($('new-name').value);
    if (n && prefs.names.length < 12 && !prefs.names.some(x => x.toLowerCase() === n.toLowerCase())) { $('new-name').value = ''; reseat([...seated(), { name: n, team: prefs.teams ? Game.smallest(seated(), prefs.teams) : null }]); }
    else render();
    $('new-name').focus();
  } else {
    const n = tidy($(kind + '-name').value);
    if (!n) return;
    ui.name = n; store.set('name', n);
    if (kind === 'host') return openRoom();
    const code = Net.cleanCode($('join-code').value);
    if (code.length === 5) joinRoom(code, n); else { ui.error = 'Koden har fem bogstaver.'; render(); }
  }
});
app.addEventListener('input', e => {
  const el = e.target;
  if (el.name === 'pack') prefs.packs = [...app.querySelectorAll('[name=pack]:checked')].map(x => x.value);
  else if (el.name === 'versus' || el.name === 'teams') {
    prefs.teams = el.name === 'teams' ? +el.value : el.value === 'true' ? 2 : 0;
    store.set('prefs', prefs);
    const p = (ui.mode === 'host' ? game.players : hotPlayers()).map(x => ({ ...x, team: null }));   // fordel forfra, så ingen hold er tomme
    return reseat(prefs.teams ? Game.seat(p, prefs.teams) : p);
  } else if (el.name === 'count' || el.name === 'rounds') prefs[el.name] = +el.value;
  else if (el.name === 'mild') { prefs.mild = el.value === 'true'; $('mild-text').textContent = mildText(); }
  else if (el.id === 'custom') prefs.custom = [...new Set(el.value.split('\n').map(t => t.trim().slice(0, 60)).filter(Boolean))].slice(0, 200);
  else return;
  store.set('prefs', prefs);
  const why = blocker(ui.mode === 'host' ? game.players : hotPlayers());
  $('few').textContent = why; $('start').disabled = !!why;
});

// Et link med rumkode går direkte til rummet
function fromLink() {
  const code = Net.cleanCode(location.hash.slice(1));
  if (!phonesWork || ui.mode || code.length !== 5) return render();
  const g = store.get('guest');
  if (store.get('host')?.code === code) openRoom(store.get('host'));
  else if (g?.code === code) joinRoom(code, g.name);
  else { ui.screen = 'join'; ui.code = code; render(); }
}
addEventListener('hashchange', fromLink);
fromLink();
}
