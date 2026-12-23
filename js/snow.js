// Sne, der falder sagte bag spillet. Står stille, hvis telefonen er sat til mindre bevægelse.
{
  const canvas = document.createElement('canvas'), pen = canvas.getContext('2d');
  canvas.id = 'snow'; canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let w = 0, h = 0, flakes = [], frame = 0, last = 0;
  const flake = () => { const near = Math.random(); return { x: Math.random(), y: Math.random() * h, r: 1.5 + near * 3, fall: 14 + near * 24, sway: 6 + Math.random() * 14, beat: .3 + Math.random() * .5, turn: Math.random() * 6.3 }; };
  function size() {
    const k = Math.min(devicePixelRatio || 1, 2), old = h;
    w = innerWidth; h = innerHeight;
    canvas.width = w * k; canvas.height = h * k; pen.scale(k, k);
    const n = Math.min(90, Math.round(w * h / 7000));
    if (old) for (const f of flakes) f.y *= h / old;
    flakes = flakes.slice(0, n); while (flakes.length < n) flakes.push(flake());
    draw();
  }
  function draw() {
    pen.clearRect(0, 0, w, h);
    pen.fillStyle = '#fff';
    pen.beginPath();
    for (const f of flakes) { const x = f.x * w + Math.sin(f.turn) * f.sway; pen.moveTo(x + f.r, f.y); pen.arc(x, f.y, f.r, 0, 6.3); }
    pen.fill();
  }
  function step(now) {
    const dt = Math.min((now - last) / 1000, .1); last = now;
    for (const f of flakes) { f.y += f.fall * dt; f.turn += f.beat * dt; if (f.y > h + 5) { f.y = -5; f.x = Math.random(); } }
    draw();
    frame = requestAnimationFrame(step);
  }
  function run() {
    cancelAnimationFrame(frame);
    if (!still.matches && !document.hidden) { last = performance.now(); frame = requestAnimationFrame(step); }
  }
  addEventListener('resize', size);
  document.addEventListener('visibilitychange', run);
  still.addEventListener('change', run);
  size(); run();
}
