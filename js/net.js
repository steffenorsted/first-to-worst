// Forbindelsen mellem mobilerne. Værtens mobil kører spillet; de andre sender ønsker og får deres egen visning retur.
//
// Der er to veje:
//  1. Direkte mellem mobilerne (WebRTC). PeerJS' gratis tjeneste hjælper dem kun med at finde hinanden.
//  2. Gennem en offentlig postkasse (MQTT), når netværkene ikke lader mobilerne tale direkte sammen.
//     Alt, der sendes den vej, er krypteret med en nøgle lavet af rumkoden.
// Værten lytter altid på begge. Gæsten prøver vejene efter tur og bliver ved den, der virker.
const Net = (() => {
  const LETTERS = 'ABCDEFGHJKMNPRSTUVWXYZ';
  const PREFIX = 'first-to-worst-v1-';
  const BEAT = 3000, SILENT = 12000, WAIT = { direct: 5000, relay: 9000 };

  // Kun til test på egen computer: ?peerport=9000&relay=ws://localhost:9001&nodirect
  const query = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? new URLSearchParams(location.search) : new URLSearchParams();
  const port = query.get('peerport');
  const config = query.has('nodirect') ? { iceServers: [], iceTransportPolicy: 'relay' }
    : { iceServers: port ? [] : [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }] };
  const options = port ? { host: location.hostname, port: +port, path: '/', key: 'peerjs', config } : { config };
  const RELAYS = query.get('relay')?.split(',') || ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];

  const random = n => [...crypto.getRandomValues(new Uint32Array(n))].map(x => LETTERS[x % LETTERS.length]).join('');
  const newCode = () => random(5);
  const cleanCode = t => String(t || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5);

  // ---------- Postkassen ----------
  async function secrets(code) {
    const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(PREFIX), iterations: 200000 }, raw, 384));
    return {
      key: await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']),
      topic: 'ftw1/' + [...bits.slice(32)].map(b => b.toString(16).padStart(2, '0')).join(''),
    };
  }
  // Lytter på ét emne og sender til andre. Køerne bevarer rækkefølgen, selv om krypteringen er asynkron.
  function mailbox(url, key, listen, on) {
    const client = mqtt.connect(url, { reconnectPeriod: 3000, connectTimeout: 8000, keepalive: 20, queueQoSZero: false, timerVariant: 'native' });
    let out = Promise.resolve(), into = Promise.resolve();
    client.on('connect', () => client.subscribe(listen, e => e ? on.down() : on.up()));
    client.on('close', () => on.down());
    client.on('error', () => {});                  // 'close' følger efter, og klienten prøver selv igen
    client.on('message', (_, data) => {
      into = into.then(async () => {
        const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.slice(0, 12) }, key, data.slice(12));
        on.message(JSON.parse(new TextDecoder().decode(plain)));
      }).catch(() => {});                          // ikke til os
    });
    return {
      send(topic, m) {
        out = out.then(async () => {
          const iv = crypto.getRandomValues(new Uint8Array(12));
          const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(m))));
          const all = new Uint8Array(12 + data.length); all.set(iv); all.set(data, 12);
          if (client.connected) client.publish(topic, all);
        }).catch(() => {});
      },
      close() { out.then(() => client.end()); },
    };
  }

  // ---------- Vært ----------
  function host(code, on) {
    let peer, stopped = false, timer, direct = 'joining';
    const lines = new Map();                       // forbindelse -> sidst hørt
    const boxes = [], up = new Set();
    const report = () => { if (!stopped) on.status(up.size || direct === 'open' ? 'open' : direct); };
    const send = (c, m) => { if (c.open) try { c.send(m); } catch { /* lukkes af pulsen */ } };
    const drop = c => { if (lines.delete(c)) { on.left(c); try { c.close(); } catch { /* allerede lukket */ } } };
    const heard = (c, m) => {
      if (!lines.has(c) || !m || typeof m !== 'object') return;
      lines.set(c, Date.now());
      if (m.t === 'beat') send(c, { t: 'beat' });
      else on.message(c, m);
    };

    function open() {
      if (stopped) return;
      peer = new Peer(PREFIX + code, options);
      peer.on('open', () => { direct = 'open'; report(); });
      peer.on('connection', c => {
        c.on('open', () => lines.set(c, Date.now()));
        c.on('data', m => heard(c, m));
        c.on('close', () => drop(c));
        c.on('error', () => drop(c));
      });
      peer.on('disconnected', () => { direct = 'lost'; report(); again(() => peer.destroyed ? open() : peer.reconnect()); });
      peer.on('error', e => {
        // Fejl på én gæsts forbindelse eller et mislykket opslag rører ikke ved resten af rummet.
        if (e.type === 'peer-unavailable' || e.type === 'webrtc') return;
        direct = e.type === 'browser-incompatible' ? 'unsupported' : e.type === 'unavailable-id' ? 'taken' : 'lost';
        report();
        if (peer.destroyed && direct !== 'unsupported') again(open);
      });
    }
    const again = fn => { clearTimeout(timer); timer = setTimeout(() => !stopped && fn(), 3000); };

    secrets(code).then(({ key, topic }) => {
      if (stopped) return;
      RELAYS.forEach((url, i) => {
        const guests = new Map();                  // gæstens postkasse -> forbindelse
        const box = mailbox(url, key, topic + '/h', {
          up() { up.add(i); report(); },
          down() { up.delete(i); report(); },
          message({ from, m }) {
            if (typeof from !== 'string' || !/^[A-Z]{12}$/.test(from) || !m) return;
            let c = guests.get(from);
            if (m.t === 'bye') return c && drop(c);
            if (!c && m.t === 'hello') {
              c = { open: true, send: x => box.send(`${topic}/${from}`, x), close() { if (c.open) { c.send({ t: 'drop' }); c.open = false; guests.delete(from); } } };
              guests.set(from, c); lines.set(c, Date.now());
            }
            c ? heard(c, m) : box.send(`${topic}/${from}`, { t: 'drop' });  // værten er genstartet: hils igen
          },
        });
        boxes.push(box);
      });
    }).catch(() => { /* uden kryptering bruges kun den direkte vej */ });

    let last = Date.now();
    const pulse = setInterval(() => {
      const now = Date.now(), slept = now - last > BEAT * 2;
      last = now;
      for (const [c, t] of lines) if (slept) lines.set(c, now); else if (now - t > SILENT) drop(c);
    }, BEAT);
    open();
    return {
      send, drop,
      stop() {
        stopped = true; clearInterval(pulse); clearTimeout(timer);
        for (const c of lines.keys()) c.close();
        peer.destroy(); boxes.forEach(b => b.close());
      },
    };
  }

  // ---------- Gæst ----------
  function byPeer(code, on) {
    const p = new Peer(options);
    let c;
    p.on('open', () => {
      c = p.connect(PREFIX + code, { reliable: true });
      c.on('open', on.open); c.on('data', on.message);
      c.on('close', () => on.close('lost')); c.on('error', () => on.close('lost'));
    });
    p.on('error', e => on.close(e.type === 'peer-unavailable' ? 'missing' : 'lost'));
    return { send: m => { if (c?.open) c.send(m); }, close: () => p.destroy() };
  }
  function byRelay(url, code, on) {
    const from = random(12);
    let box, topic, closed = false;
    const send = m => box?.send(topic + '/h', { from, m });
    secrets(code).then(s => {
      if (closed) return;
      topic = s.topic;
      box = mailbox(url, s.key, `${topic}/${from}`, { up: on.open, down: () => on.close('lost'), message: m => m?.t === 'drop' ? on.close('lost') : on.message(m) });
    }).catch(() => on.close('lost'));
    return { send, close() { closed = true; if (box) { send({ t: 'bye' }); box.close(); } } };
  }

  // Den vej, der virkede sidst på denne mobil, prøves først næste gang.
  const recall = () => { try { return +localStorage.getItem('ftw:way') || 0; } catch { return 0; } };
  const remember = way => { try { localStorage.setItem('ftw:way', way); } catch { /* så prøves alle veje igen */ } };

  function guest(code, hello, on) {
    const ways = [{ kind: 'direct', go: h => byPeer(code, h) }, ...RELAYS.map(url => ({ kind: 'relay', go: h => byRelay(url, code, h) }))];
    let way = recall() % ways.length, line = null, heard = 0, met = false, ever = false, stopped = false, timer, fails = 0, worst = 'lost';

    function open() {
      if (stopped) return;
      clearTimeout(timer);
      line?.close();
      met = false; heard = Date.now();
      let mine = null;
      const alive = () => mine && mine === line && !stopped;
      mine = line = ways[way].go({
        open() { if (alive()) line.send({ t: 'hello', ...hello() }); },
        message(m) {
          if (!alive() || !m) return;
          heard = Date.now();
          if (!met) { met = ever = true; fails = 0; worst = 'lost'; clearTimeout(timer); remember(way); }
          if (m.t !== 'beat') on.message(m);
        },
        close(why) { if (alive()) next(why); },
      });
      timer = setTimeout(() => alive() && !met && next('lost'), WAIT[ways[way].kind]);
    }
    function next(why) {
      clearTimeout(timer);
      const old = line; line = null; old?.close();
      if (why === 'missing') worst = why;
      if (met) { on.status('lost'); met = false; }  // samme vej igen først
      else { way = (way + 1) % ways.length; fails++; }
      // Første gang vises fejlen først, når alle veje er prøvet.
      if (fails && fails % ways.length === 0) { on.status(ever ? 'lost' : worst); worst = 'lost'; }
      timer = setTimeout(open, fails && fails % ways.length === 0 ? 2000 : 300);
    }
    const pulse = setInterval(() => {
      if (!met) return;
      line?.send({ t: 'beat' });
      if (Date.now() - heard > SILENT) next('lost');
    }, BEAT);
    const wake = () => { if (document.visibilityState === 'visible' && Date.now() - heard > SILENT) { line = (line?.close(), null); open(); } };
    document.addEventListener('visibilitychange', wake);
    open();
    return {
      send: m => line?.send(m),
      stop() { stopped = true; clearInterval(pulse); clearTimeout(timer); document.removeEventListener('visibilitychange', wake); line?.close(); },
    };
  }

  return { newCode, cleanCode, host, guest };
})();
