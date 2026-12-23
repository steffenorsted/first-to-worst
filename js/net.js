// Forbindelsen mellem mobilerne. Værtens mobil kører spillet; de andre sender ønsker og får deres egen visning retur.
// PeerJS' gratis tjeneste hjælper kun mobilerne med at finde hinanden.
const Net = (() => {
  const LETTERS = 'ABCDEFGHJKMNPRSTUVWXYZ';
  const PREFIX = 'first-to-worst-v1-';
  const BEAT = 3000, SILENT = 10000;

  // Kun til test på egen computer: ?peerport=9000 bruger en lokal formidler.
  const port = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && new URLSearchParams(location.search).get('peerport');
  const options = port ? { host: location.hostname, port: +port, path: '/', key: 'peerjs', config: { iceServers: [] } } : {};

  const random = n => [...crypto.getRandomValues(new Uint32Array(n))].map(x => LETTERS[x % LETTERS.length]).join('');
  const newCode = () => random(5);
  const cleanCode = t => String(t || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5);

  function host(code, on) {
    let peer, stopped = false, timer;
    const lines = new Map();                       // forbindelse -> sidst hørt
    const send = (c, m) => { if (c.open) try { c.send(m); } catch { /* lukkes af pulsen */ } };
    const drop = c => { if (lines.delete(c)) { on.left(c); try { c.close(); } catch { /* allerede lukket */ } } };

    function open() {
      if (stopped) return;
      peer = new Peer(PREFIX + code, options);
      peer.on('open', () => on.status('open'));
      peer.on('connection', c => {
        c.on('open', () => lines.set(c, Date.now()));
        c.on('data', m => {
          if (!lines.has(c) || !m || typeof m !== 'object') return;
          lines.set(c, Date.now());
          if (m.t === 'beat') send(c, { t: 'beat' });
          else on.message(c, m);
        });
        c.on('close', () => drop(c));
        c.on('error', () => drop(c));
      });
      peer.on('disconnected', () => { on.status('lost'); again(() => peer.destroyed ? open() : peer.reconnect()); });
      peer.on('error', e => {
        if (e.type === 'browser-incompatible') return on.status('unsupported');
        on.status(e.type === 'unavailable-id' ? 'taken' : 'lost');
        if (peer.destroyed) again(open);
      });
    }
    const again = fn => { clearTimeout(timer); timer = setTimeout(() => !stopped && fn(), 3000); };
    const pulse = setInterval(() => { for (const [c, t] of lines) if (Date.now() - t > SILENT) drop(c); }, BEAT);
    open();
    return { send, drop, stop() { stopped = true; clearInterval(pulse); clearTimeout(timer); peer.destroy(); } };
  }

  function guest(code, hello, on) {
    let peer, line, heard = 0, stopped = false, timer, tries = 0;
    function open() {
      if (stopped) return;
      clearTimeout(timer);
      peer?.destroy();
      line = null; heard = Date.now();
      const p = peer = new Peer(options);
      p.on('open', () => {
        const c = line = p.connect(PREFIX + code, { reliable: true });
        c.on('open', () => { heard = Date.now(); c.send({ t: 'hello', ...hello() }); });
        c.on('data', m => { if (p === peer && !stopped) { heard = Date.now(); tries = 0; if (m?.t !== 'beat') on.message(m); } });
        c.on('close', () => p === peer && retry());
      });
      p.on('error', e => {
        if (p !== peer || stopped) return;
        if (e.type === 'browser-incompatible') { stopped = true; return on.status('unsupported'); }
        retry(e.type === 'peer-unavailable' ? 'missing' : 'lost');
      });
    }
    function retry(why = 'lost') {
      if (stopped) return;
      on.status(why, ++tries);
      clearTimeout(timer);
      timer = setTimeout(open, Math.min(1000 * tries, 5000));
    }
    const pulse = setInterval(() => {
      if (line?.open) line.send({ t: 'beat' });
      if (Date.now() - heard > SILENT + 5000) { heard = Date.now(); retry(); }
    }, BEAT);
    const wake = () => { if (document.visibilityState === 'visible' && Date.now() - heard > SILENT) open(); };
    document.addEventListener('visibilitychange', wake);
    open();
    return {
      send: m => { if (line?.open) line.send(m); },
      stop() { stopped = true; clearInterval(pulse); clearTimeout(timer); document.removeEventListener('visibilitychange', wake); peer?.destroy(); },
    };
  }

  return { newCode, cleanCode, host, guest };
})();
