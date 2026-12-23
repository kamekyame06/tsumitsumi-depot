import { THREE, $, el, carsReady, makeCar, box, setup, stage, net, banner, nameOf, play, tone, hiss, COLORS } from './common.js?v=eb27febe';

const st = stage({ fov: 30, light: 0xffffff, ground: 0x9fc27a, frame }), { scene, camera, sun, canvas } = st, M = 7, off = (M - 1) / 2, SIZE = 0.165, GAP = 0.8;
// ───────── 盤 ─────────
box(M + 0.2, 0.3, M + 0.2, 0xf4ecd8, 0, -0.16, 0, scene);
const art = (cross, hot) => {   // 青いレール
  const c = el('canvas'); c.width = c.height = 192; const x = c.getContext('2d'); x.fillStyle = cross ? '#d9d2c0' : '#fffaf0'; x.fillRect(3, 3, 186, 186); if (hot) { x.strokeStyle = '#ffb300'; x.lineWidth = 8; x.strokeRect(6, 6, 180, 180); }
  const paths = cross ? [p => { p.moveTo(0, 96); p.lineTo(192, 96); }, p => { p.moveTo(96, 0); p.lineTo(96, 192); }] : [p => p.arc(0, 0, 96, 0, Math.PI / 2), p => p.arc(192, 192, 96, Math.PI, Math.PI * 1.5)];
  for (const f of paths) for (const [w, col] of [[62, cross ? '#4c6f9e' : '#1f6fe0'], [40, cross ? '#6c8fbd' : '#4b95ff'], [28, cross ? '#4c6f9e' : '#1f6fe0']]) { x.lineWidth = w; x.strokeStyle = col; x.beginPath(); f(x); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 });
};
const CROSS = art(true), CURVE = art(false), HOT = art(false, true), plane = new THREE.PlaneGeometry(0.98, 0.98).rotateX(-Math.PI / 2);
const tiles = Array.from({ length: M * M }, (_, i) => { const m = new THREE.Mesh(plane, CURVE); m.position.set(i % M - off, 0.01, Math.floor(i / M) - off); m.receiveShadow = true; scene.add(m); m.userData = { s: '', to: 0 }; return m; });
const PORT = i => i < M ? [i, -1] : i < M * 2 ? [M, i - M] : i < M * 3 ? [M * 3 - 1 - i, M] : [-1, M * 4 - 1 - i];
const ports = Array.from({ length: M * 4 }, (_, i) => { const [x, y] = PORT(i), side = x < 0 || x >= M, m = box(side ? 0.7 : 0.94, 0.42, side ? 0.94 : 0.7, 0xb9b4a6, x - off + (x < 0 ? 0.1 : x >= M ? -0.1 : 0), 0.05, y - off + (y < 0 ? 0.1 : y >= M ? -0.1 : 0), scene); return m; });

const trains = new Map(), falls = new Map(), pins = new Map(), tags = new Map(), bits = []; let at = 0, pinning = false, hover = -1, lastN = 0;
const me = () => net.S?.players.find(p => p.id === net.me), colorOf = id => COLORS[net.S?.players.find(p => p.id === id)?.color] ?? '#b9b4a6', on = () => net.S?.phase === 'play' && at >= 0;
const signed = n => (n < 0 ? '−' : '+') + Math.abs(n);
function board(s) { [...s].forEach((c, i) => { const m = tiles[i], u = m.userData; if (u.s === c) return; const first = !u.s || u.s === 'x' || c === 'x'; m.material = c === 'x' ? CROSS : CURVE; if (first) m.rotation.y = u.to = c === 'b' ? Math.PI / 2 : 0; else u.to += Math.PI / 2; u.s = c; }); }
const BOMB = new THREE.MeshStandardMaterial({ color: 0x201a28, roughness: 0.25 }), ball = new THREE.SphereGeometry(0.2, 16, 12);
function train(id, k) { const label = el('div', 'worth'); document.body.append(label); return { id, k, cars: [], label, trail: [], x: 0, y: 0 }; }
function dropTrain(t) { for (const c of t.cars) scene.remove(c); t.label.remove(); }
function clearAll() { for (const t of trains.values()) dropTrain(t); trains.clear(); for (const q of [falls, pins]) { for (const m of q.values()) scene.remove(m); q.clear(); } for (const t of tags.values()) t.remove(); tags.clear(); setPin(false); }
function setPin(v) { pinning = v; $('pin')?.setAttribute('aria-pressed', String(v)); }
function burst(x, z, n, color) { for (let i = 0; i < n; i++) { const m = new THREE.Mesh(burst.g ??= new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicMaterial({ color })), a = Math.random() * 6.28, v = 1 + Math.random() * 3; m.position.set(x, 0.3, z); m.userData = { x: Math.cos(a) * v, y: 2 + Math.random() * 3, z: Math.sin(a) * v, life: 0.6 }; scene.add(m); bits.push(m); } }
const V = new THREE.Vector3(), toScreen = (x, y, z) => { V.set(x, y, z).project(camera); return [(V.x + 1) / 2 * innerWidth, (1 - V.y) / 2 * innerHeight]; };
function float(x, z, text, cls) { const e = el('div', 'pop ' + cls, text), [px, py] = toScreen(x, 0.6, z); e.style.left = Math.max(60, Math.min(innerWidth - 60, px)) + 'px'; e.style.top = py + 'px'; document.body.append(e); setTimeout(() => e.remove(), 1300); }

function onSnap(m) {
  at = m.at; const s = net.S; if (s?.phase !== 'play') return; board(m.b); const seen = new Set();
  for (const [id, x, y, a, value, k, list] of m.c) {
    seen.add(id); let t = trains.get(id); if (!t) { t = train(id, k); t.x = x - off; t.y = y - off; t.a = a; trains.set(id, t); play('drop'); }
    while (t.cars.length < list.length) { const c = makeCar(list[t.cars.length], { size: SIZE, gold: k === 'gold', forward: true }); if (k === 'bomb') { const b = new THREE.Mesh(ball, BOMB); b.position.y = 0.32; c.add(b); } scene.add(c); t.cars.push(c); }
    Object.assign(t, { tx: x - off, ty: y - off, a, value, k }); t.label.textContent = signed(value); t.label.className = 'worth' + (value < 0 ? ' bad' : k === 'gold' ? ' gold' : '');
  }
  for (const [id, t] of trains) if (!seen.has(id)) { dropTrain(t); trains.delete(id); }
  const sync = (map, list, make) => { const ok = new Set(); for (const q of list) { ok.add(q[0]); if (!map.has(q[0])) { const o = make(q); scene.add(o); map.set(q[0], o); } } for (const [id, o] of map) if (!ok.has(id)) { scene.remove(o); map.delete(id); } };
  sync(falls, m.f, ([, x, y, h, k]) => { const o = new THREE.Mesh(falls.g ??= new THREE.ConeGeometry(0.3, 0.7, 3).rotateZ(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: k === 'bomb' ? 0xd01f1f : k === 'gold' ? 0xffc400 : 0x333a4d, transparent: true })); o.position.set(x - off, 0.25, y - off); o.rotation.y = -h * Math.PI / 2; return o; });
  sync(pins, m.n, ([i, by]) => { const g = new THREE.Group(); for (const [x, z] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) box(0.16, 0.34, 0.16, colorOf(by), x, 0.16, z, g); g.position.copy(tiles[i].position); return g; });
  for (const [id, n] of m.p) { const p = s.players.find(q => q.id === id); if (p) p.score = n; } list(s);
}
function list(s) { $('players').replaceChildren(...[...s.players].sort((a, b) => s.phase === 'play' ? b.score - a.score : 0).map(p => { const li = el('li', p.online ? '' : 'off'), dot = el('i'); dot.style.background = COLORS[p.color]; li.append(dot, el('span', '', p.name + (p.id === net.me ? '（自分）' : ''))); if (s.phase === 'play') li.append(el('b', '', p.score)); return li; })); }
function onState(s, old) {
  at = s.at; const live = s.phase === 'play'; if (!live) { clearAll(); banner(''); } $('pad').hidden = !live; list(s);
  ports.forEach((m, i) => m.material.color.set(live ? colorOf(s.ports[i]) : '#b9b4a6')); if (live) board(s.tiles);
  for (const t of tags.values()) t.remove(); tags.clear();
  if (live) for (const p of s.players) { const mine = s.ports.map((o, i) => o === p.id ? i : -1).filter(i => i >= 0); if (!mine.length) continue; const t = el('div', 'tag' + (p.id === net.me ? ' me' : ''), p.id === net.me ? 'あなたの駅' : p.name); t.style.background = COLORS[p.color]; t.userPort = mine[Math.floor((mine.length - 1) / 2)]; document.body.append(t); tags.set(p.id, t); }
  const p = me(); $('pin').textContent = `釘で固定　あと${p?.pins ?? 0}`; $('pin').disabled = !p?.pins; if (!p?.pins) setPin(false); $('tip').style.background = COLORS[p?.color ?? 0];
  if (live && s.at >= 0 && old?.phase === 'play' && old.at < 0) { say('自分の駅へ呼びこめ！'); play('go'); }
}
let sayT = 0; const say = t => { banner(t); clearTimeout(sayT); sayT = setTimeout(() => banner(''), 1400); };
function onMessage(m) {
  if (m.t === 's') return onSnap(m); if (m.t !== 'fx') return; const my = m.id === net.me;
  if (m.k === 'flip') { play(my ? 'flip' : 'flip2'); } else if (m.k === 'pin') play('pin'); else if (m.k === 'rush') { say('残り20秒　点が2倍！'); play('event'); }
  else if (m.k === 'join') { play('join'); float(m.x - off, m.y - off, `連結！ ${signed(m.n)}`, 'small'); burst(m.x - off, m.y - off, 12, 0xffe14a); }
  else if (m.k === 'in') { const q = ports[m.port].position; ports[m.port].userData.hop = 1; burst(q.x, q.z, m.n < 0 ? 26 : 12, m.n < 0 ? 0xff5a1f : colorOf(m.id)); if (m.id) float(q.x, q.z, signed(m.n), my ? (m.n < 0 ? 'bad' : 'big') : 'small'); play(m.n < 0 ? 'boom' : my ? 'got' : 'lost'); if (my && m.n < 0) navigator.vibrate?.(150); }
}
const result = s => [...s.players].sort((a, b) => b.score - a.score).map((p, i) => { const li = el('li'); li.append(el('b', '', `${i + 1}位`), el('span', '', p.name), el('em', '', `${p.score}点`), el('small', '', `到着 ${p.got}本　最高 ${p.best}点　爆弾 ${p.boom}回`)); li.style.setProperty('--c', COLORS[p.color]); return li; });
setup({
  game: 'yukisaki', title: '行き先<br>めちゃくちゃ鉄道', max: 8, solo: 'コンピューターと対戦', side: '<div id="clock"></div>',
  lead: '勝手に走る電車の線路をその場で切りかえ、自分の駅へ引きこむ100秒。',
  how: ['<b>白いマスをタップ</b>するとカーブの向きが変わる。だれでも、どこでも', '電車は<b>走るほど点が上がる</b>。人が育てた電車を横取りしよう', 'ぶつかると<b>連結して点が合体</b>', '赤い数字の<b>爆弾列車</b>は減点。他人の駅に押しつける', '<b>釘</b>を打つと、7秒間ほかの人は切りかえられない'],
  pad: '<p id="tip">この色の駅があなたの駅</p><button type="button" id="pin" aria-pressed="false"></button><p id="keys">マスをタップ: 切りかえ　釘: ボタンを押してからマス（右クリックでも）</p>',
  sounds: { go() { tone('square', 880, 880, 0.12, 0.4); }, flip() { tone('square', 520, 760, 0.12, 0.06); }, flip2() { tone('square', 320, 400, 0.04, 0.05); }, pin() { tone('square', 1400, 900, 0.14, 0.08); hiss(3000, 2, 0.2, 0.05); }, drop() { tone('sine', 700, 300, 0.15, 0.15); }, join() { hiss(1800, 1, 0.4, 0.09); tone('triangle', 660, 990, 0.2, 0.18); }, got() { [784, 988, 1319].forEach((f, i) => tone('triangle', f, f, 0.25, 0.14, i * 0.07)); }, lost() { tone('triangle', 500, 420, 0.08, 0.12); }, boom() { tone('sawtooth', 180, 40, 0.3, 0.5); hiss(400, 0.5, 0.6, 0.4); }, event() { [660, 880, 660, 880].forEach((f, i) => tone('square', f, f, 0.08, 0.14, i * 0.15)); } },
  state: onState, message: onMessage, result, reset() { clearAll(); },
});
$('pin').onclick = () => { setPin(!pinning); play('tick'); };
const ray = new THREE.Raycaster(), floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3(), p2 = new THREE.Vector2();
const tileAt = e => { ray.setFromCamera(p2.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera); if (!ray.ray.intersectPlane(floor, hit)) return -1; const x = Math.round(hit.x + off), y = Math.round(hit.z + off); return x < 0 || y < 0 || x >= M || y >= M ? -1 : y * M + x; };
canvas.addEventListener('pointerdown', e => { if (!on()) return; const i = tileAt(e); if (i < 0) return; const pin = pinning || e.button === 2; net.send({ t: 'tap', i, ...(pin && { pin: true }) }); if (pin) setPin(false); });
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointermove', e => { hover = e.pointerType === 'mouse' && on() ? tileAt(e) : -1; }); canvas.addEventListener('pointerleave', () => { hover = -1; });

function frame(dt, now) {
  const s = net.S, live = s?.phase === 'play', w = 9.3, tan = Math.tan(camera.fov * Math.PI / 360), top = 60, foot = live ? $('pad').offsetHeight + 24 : 60, d = Math.max(w / 2 / tan / camera.aspect, 9.4 / 2 / tan * innerHeight / Math.max(200, innerHeight - top - foot)) + 1;
  camera.position.set(0, d * 0.88, d * 0.475); camera.lookAt(0, 0, 0); camera.setViewOffset(innerWidth, innerHeight, 0, (foot - top) / 2, innerWidth, innerHeight); camera.updateMatrixWorld();
  sun.position.set(-5, 14, 5); Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 });
  if (live && at < 0) { at += dt; const n = Math.ceil(-at); if (n > 0) { banner(String(n)); if (n !== lastN) { lastN = n; play('tick'); } } }
  const sec = live && at >= 0 ? Math.max(0, Math.ceil(s.time - at)) : ''; if ($('clock').textContent !== String(sec)) { $('clock').textContent = sec; if (sec && sec <= 5) play('tick'); } document.body.classList.toggle('rush', sec !== '' && sec <= 20);
  const k = 1 - Math.exp(-dt * 20); tiles.forEach((m, i) => { m.rotation.y += (m.userData.to - m.rotation.y) * k; if (m.userData.s !== 'x') m.material = i === hover ? HOT : CURVE; });
  for (const m of ports) { const h = m.userData.hop = Math.max(0, (m.userData.hop || 0) - dt * 2.5); m.scale.y = 1 + Math.sin(h * Math.PI) * 1.4; }
  for (const o of falls.values()) o.material.opacity = 0.45 + Math.sin(now / 80) * 0.4;
  for (const t of trains.values()) {
    const x = t.x + (t.tx - t.x) * k, y = t.y + (t.ty - t.y) * k, moved = Math.hypot(x - t.x, y - t.y); t.x = x; t.y = y; if (moved > 0.0005 || !t.trail.length) t.trail.unshift([x, y, moved]); if (t.trail.length > 400) t.trail.length = 400;
    t.cars.forEach((c, i) => {   // 2 両目からは、先頭が通った跡をたどる
      let need = i * GAP, q = t.trail[0], prev = q; for (const e of t.trail) { prev = q; q = e; if (need <= 0) break; need -= e[2]; }
      const past = need > 0.05 && i; c.visible = !past; c.position.set(q[0], 0.17, q[1]); const a = i ? Math.atan2(prev[1] - q[1], prev[0] - q[0]) : t.a; if (!i || prev[0] !== q[0] || prev[1] !== q[1]) c.rotation.y = -a;
    });
    const [px, py] = toScreen(t.x, 0.75, t.y); t.label.style.transform = `translate(${px}px,${py}px) translate(-50%,-100%)`;
  }
  for (const t of tags.values()) { const q = ports[t.userPort].position, [px, py] = toScreen(q.x, 0.4, q.z), half = t.offsetWidth / 2 + 4; t.style.transform = `translate(${Math.max(half, Math.min(innerWidth - half, px))}px,${py}px) translate(-50%,-50%)`; }
  for (let i = bits.length - 1; i >= 0; i--) { const b = bits[i], u = b.userData; u.life -= dt; u.y -= 12 * dt; b.position.x += u.x * dt; b.position.y += u.y * dt; b.position.z += u.z * dt; if (u.life <= 0) { scene.remove(b); b.material.dispose(); bits.splice(i, 1); } }
}
await carsReady;
