import { THREE, $, el, cars, carsReady, makeCar, box, setup, stage, net, banner, nameOf, play, tone, hiss, COLORS } from './common.js?v=eb27febe';
import { specOf, stepKart, locate, track, spot, HALF, LAPS, N } from './core.js?v=eb27febe';

const st = stage({ fov: 62, light: 0xffffff, ground: 0x6d9b52, frame }), { scene, camera, sun, canvas } = st, SIZE = 0.8;
scene.fog = new THREE.Fog(0xbfe6ff, 90, 230);
// ───────── コース ─────────
{
  const strip = (a, b, y, colors) => {   // 中心から a〜b の帯
    const g = new THREE.BufferGeometry(), pos = [], col = [], idx = [], c = new THREE.Color();
    for (let i = 0; i < N; i++) { const o = pos.length / 3; for (const k of [i, i + 1]) for (const l of [a, b]) { const p = spot(k, l); pos.push(p.x, y, p.y); c.set(colors[Math.floor(i / 4) % colors.length]).toArray(col, col.length); } idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide })); m.receiveShadow = true; scene.add(m);
  };
  const land = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), new THREE.MeshStandardMaterial({ color: 0x7cb558, roughness: 1 })); land.rotation.x = -Math.PI / 2; land.position.y = -0.12; land.receiveShadow = true; scene.add(land);
  strip(-HALF, HALF, 0, ['#5d6470', '#646b78']); strip(-HALF - 0.9, -HALF, 0.04, ['#e8402a', '#ffffff']); strip(HALF, HALF + 0.9, 0.04, ['#e8402a', '#ffffff']);
  for (const l of [-0.75, 0.75]) strip(l - 0.09, l + 0.09, 0.03, ['#c9d1d8']);
  for (let i = 0; i < 14; i++) for (let k = 0; k < 2; k++) { const p = spot(k, (i - 6.5) * 1.07), m = box(0.9, 0.04, 1.07, (i + k) % 2 ? 0x1b1b22 : 0xffffff, p.x, 0.05, p.y, scene); m.rotation.y = -p.a; }
  const tree = new THREE.ConeGeometry(2.4, 6, 7), tm = [0x3f8a45, 0x57a04c, 0xe99bb4].map(color => new THREE.MeshStandardMaterial({ color, roughness: 1 })), sign = [0xffc21a, 0x2f7bff, 0xe8402a];
  for (let i = 0; i < N; i += 9) for (const s of [-1, 1]) { const p = spot(i, s * (HALF + 9 + i * 7 % 9)); if (track.pts.some(q => (q.x - p.x) ** 2 + (q.y - p.y) ** 2 < (HALF + 6) ** 2)) continue; if (i % 27) { const m = new THREE.Mesh(tree, tm[i % 3]); m.position.set(p.x, 2.8, p.y); m.castShadow = true; scene.add(m); } else { const m = box(6, 2.4, 0.4, sign[i % 3], p.x, 2.4, p.y, scene); m.rotation.y = -p.a; } }
  const p = spot(1, 0), arch = new THREE.Group(); arch.position.set(p.x, 0, p.y); arch.rotation.y = -p.a; for (const z of [-HALF - 1.5, HALF + 1.5]) box(0.8, 8, 0.8, 0xffffff, 0, 4, z, arch); box(1, 1.6, HALF * 2 + 4, 0xe8402a, 0, 7.6, 0, arch); scene.add(arch);
}
const qBox = [70, 190, 300, 410].flatMap(i => [-5, -1.7, 1.7, 5].map(l => { const p = spot(i, l), m = new THREE.Mesh(qBox_g(), qBox_m()); m.position.set(p.x, 1.2, p.y); scene.add(m); return m; }));
function qBox_g() { return qBox_g.g ??= new THREE.BoxGeometry(1.7, 1.7, 1.7); } function qBox_m() { return qBox_m.m ??= new THREE.MeshStandardMaterial({ color: 0xffd23c, emissive: 0x7a4a00, roughness: 0.25, transparent: true, opacity: 0.88 }); }

const ITEMS = { boost: '急行ブースト', oil: 'グリス', wheel: 'はぐれ車輪', dark: '停電' }, HELP = { boost: '一気に加速', oil: '後ろにまく', wheel: '前の人を追う', dark: '前の全員が減速' };
const karts = new Map(), oils = new Map(), wheels = new Map(), hist = [];
let at = 0, mine = null, spec = null, seq = 0, sent = [], sentAt = 0, lastN = 0, camA = 0, buzz = 0, preview = null, previewV = -1;
const keys = new Set(), touch = { s: 0, d: false };
const me = () => net.S?.players.find(p => p.id === net.me), racing = () => net.S?.phase === 'race' && mine && !me()?.fin;
const input = () => ({ s: Math.max(-1, Math.min(1, touch.s + (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0))), d: touch.d || keys.has('d'), b: keys.has('b') });

function clearRace() { for (const k of karts.values()) { scene.remove(k.car); k.tag.remove(); } karts.clear(); for (const q of [oils, wheels]) { for (const m of q.values()) scene.remove(m); q.clear(); } mine = null; hist.length = sent.length = 0; }
function kart(p) {
  const car = makeCar(p.v, { size: SIZE, forward: true }), tag = el('div', 'tag' + (p.id === net.me ? ' me' : ''), p.name); tag.style.background = COLORS[p.color]; document.body.append(tag); scene.add(car);
  const fire = new THREE.Mesh(new THREE.ConeGeometry(0.5, 2.6, 8), new THREE.MeshBasicMaterial({ color: 0xff9a2e })); fire.rotation.z = Math.PI / 2; fire.position.set(-cars[p.v].w * SIZE / 2 - 1, 0, 0); fire.visible = false; car.add(fire); return { car, tag, fire, h: cars[p.v].h * SIZE / 2, x: 0, y: 0, a: 0, v: 0, v0: p.v };
}
function sync(map, list, make) { const seen = new Set(); for (const [id, x, y] of list) { seen.add(id); let m = map.get(id); if (!m) { m = make(); m.position.set(x, 0, y); scene.add(m); map.set(id, m); } m.userData.x = x; m.userData.y = y; } for (const [id, m] of map) if (!seen.has(id)) { scene.remove(m); map.delete(id); } }
const oilMesh = () => { const m = new THREE.Mesh(oilMesh.g ??= new THREE.CylinderGeometry(1.6, 1.6, 0.06, 18), oilMesh.m ??= new THREE.MeshStandardMaterial({ color: 0x17131d, roughness: 0.08 })), g = new THREE.Group(); m.position.y = 0.08; g.add(m); return g; };
const wheelMesh = () => { const m = new THREE.Mesh(wheelMesh.g ??= new THREE.TorusGeometry(0.9, 0.35, 8, 18), wheelMesh.m ??= new THREE.MeshStandardMaterial({ color: 0xffd21f })), g = new THREE.Group(); m.position.y = 1.2; g.add(m); return g; };

function onSnap(m) {
  at = m.at; const s = net.S; if (s?.phase !== 'race') return;
  for (const [id, x, y, a, v, prog, boost, spin, slow, q, age, drift] of m.p) {
    const p = s.players.find(o => o.id === id); if (!p) continue; let k = karts.get(id); if (!k || k.v0 !== p.v) { if (k) { scene.remove(k.car); k.tag.remove(); } k = kart(p); Object.assign(k, { x, y, a }); karts.set(id, k); }
    Object.assign(k, { tx: x, ty: y, ta: a, v, prog, boost, spin, slow, drift, got: performance.now() });
    if (id !== net.me) continue; const idx = ((prog % N) + N) % N;
    if (!mine) { mine = { x, y, a, v, idx, prog, lat: 0, boost, spin, slow, charge: 0 }; spec = specOf(cars[p.v]); camA = a; locate(mine); continue; }
    // サーバーが「この入力を受けてから age 秒後」に出した位置と、自分が先に動かした同じ時点の位置をくらべ、ずれだけ直す
    const o = sent.find(e => e.q === q), h = o && hist.find(e => e.t >= o.t + age * 1000); mine.spin = spin; if (Math.abs(mine.slow - slow) > 0.4) mine.slow = slow; if (Math.abs(mine.boost - boost) > 0.4) mine.boost = boost;
    if (h) { const dx = x - h.x, dy = y - h.y, da = Math.atan2(Math.sin(a - h.a), Math.cos(a - h.a)), far = Math.hypot(dx, dy) > 9, g = far ? 1 : 0.18; mine.x += dx * g; mine.y += dy * g; mine.a += da * g; mine.v += (v - h.v) * g; for (const e of hist) { e.x += dx * g; e.y += dy * g; e.a += da * g; e.v += (v - h.v) * g; } }
    if (Math.abs(mine.prog - prog) > 40) { mine.idx = idx; mine.prog = prog; } locate(mine);
  }
  for (const id of [...karts.keys()]) if (!m.p.some(q => q[0] === id)) { const k = karts.get(id); scene.remove(k.car); k.tag.remove(); karts.delete(id); }
  sync(oils, m.o, oilMesh); sync(wheels, m.w, wheelMesh); qBox.forEach((b, i) => { b.visible = m.b[i] === '1'; });
}
const bar = (n, v) => `<span>${n}</span><i style="--v:${v * 20}%"></i>`;
function onState(s, old) {
  at = s.at; const pick = s.phase === 'pick', p = me(); if (s.phase !== 'race') clearRace(); if (s.phase === 'race' && old?.phase !== 'race') { seq = 0; banner(''); }
  $('pad').hidden = !(pick || s.phase === 'race'); $('choose').hidden = !pick || !p?.hand?.length; $('drive').hidden = s.phase !== 'race' || !!p?.fin || !p?.racing; $('map').hidden = $('dash').hidden = s.phase !== 'race';
  if (pick && p?.hand) {
    $('cards').replaceChildren(...p.hand.map(v => { const q = specOf(cars[v]), b = el('button'); b.type = 'button'; b.innerHTML = `<b></b><div class="spec">${bar('最高速', q.speed)}${bar('加速', q.accel)}${bar('曲がり', q.turn)}${bar('重さ', q.weight)}</div>`; b.firstChild.textContent = cars[v].name; b.disabled = p.ready; b.setAttribute('aria-pressed', String(v === p.v)); b.onclick = () => { net.send({ t: 'pick', v }); play('tick'); }; return b; }));
    $('roll').textContent = `引き直す あと${p.rolls}回`; $('roll').disabled = !p.rolls || p.ready; $('ok').disabled = p.ready; $('ok').textContent = p.ready ? 'ほかの人を待っています' : 'この車両で走る'; if (previewV !== p.v) { if (preview) scene.remove(preview); preview = makeCar(p.v); previewV = p.v; scene.add(preview); }
  }
  if (!pick && preview) { scene.remove(preview); preview = null; previewV = -1; }
  $('item').innerHTML = p?.item ? `<small>${HELP[p.item]}</small>${ITEMS[p.item]}` : '<small>黄色い箱を取る</small>アイテム'; $('item').disabled = !p?.item;
  if (s.phase === 'race' && s.at >= 0 && old?.phase === 'race' && old.at < 0) { say('発車！'); play('go'); } if (!pick && s.phase !== 'race') banner(''); ranks();
}
function ranks() {
  const s = net.S; if (!s) return; const list = [...s.players]; if (s.phase === 'race') list.sort((a, b) => (a.fin || 1e9) - (b.fin || 1e9) || (karts.get(b.id)?.prog ?? b.prog) - (karts.get(a.id)?.prog ?? a.prog));
  $('players').replaceChildren(...list.map((p, i) => { const li = el('li', p.online ? '' : 'off'), dot = el('i'); dot.style.background = COLORS[p.color]; li.append(dot, el('span', '', p.name + (p.id === net.me ? '（自分）' : ''))); if (s.phase === 'race') li.append(el('b', '', p.fin ? p.fin.toFixed(1) + '秒' : `${i + 1}位`)); else if (s.phase === 'pick') li.append(el('small', '', p.ready ? '決めた' : '選び中')); return li; }));
  if (s.phase === 'race' && mine) { const n = list.findIndex(p => p.id === net.me) + 1; $('dash').innerHTML = `<b>${n}<small>位</small></b><span>${Math.max(1, Math.min(LAPS, Math.floor((karts.get(net.me)?.prog ?? 0) / N) + 1))}/${LAPS}周</span>`; }
}
let sayT = 0; const say = t => { banner(t); clearTimeout(sayT); sayT = setTimeout(() => banner(''), 1500); };
function onMessage(m) {
  if (m.t === 's') return onSnap(m); if (m.t !== 'fx') return; const my = m.id === net.me;
  if (m.k === 'hit') { if (my) { say(m.why === 'oil' ? 'グリスで空転！' : `${nameOf(m.by)}の車輪が命中！`); navigator.vibrate?.(120); } else if (m.by === net.me) say(`${nameOf(m.id)}に命中！`); if (my || m.by === net.me) play('hit'); }
  else if (m.k === 'box') { if (my) play('box'); } else if (m.k === 'dark') { play('dark'); say(`${nameOf(m.id)}が停電を起こした！`); if (!my && (karts.get(net.me)?.prog ?? 0) > (karts.get(m.id)?.prog ?? 1e9)) { $('dark').hidden = false; setTimeout(() => { $('dark').hidden = true; }, 3000); } }
  else if (m.k === 'fin') { if (my) { say(`${m.place}着でゴール！`); play('win'); } } else if (my) play(m.k === 'boost' ? 'boost' : 'drop');
}
const result = s => [...s.players].sort((a, b) => a.place - b.place).map(p => { const li = el('li'); li.append(el('b', '', `${p.place}位`), el('span', '', p.name), el('em', '', p.fin ? p.fin.toFixed(2) + '秒' : '時間切れ'), el('small', '', `${p.v >= 0 ? cars[p.v].name : ''}　命中 ${p.hits}回`)); li.style.setProperty('--c', COLORS[p.color]); return li; });
document.body.append(Object.assign(el('div'), { id: 'dark', hidden: true })); const map = Object.assign(el('canvas'), { id: 'map', width: 220, height: 220, hidden: true }); document.body.append(map, Object.assign(el('div'), { id: 'dash', hidden: true }));
setup({
  game: 'kart', title: '電車カート', max: 8, solo: 'コンピューターと走る',
  lead: '電車で3周のレース。車両によって速さも曲がりやすさもちがう。',
  how: ['アクセルは<b>自動</b>。左右で曲がる', 'ドリフトしながら曲がり、<b>はなすと加速</b>（長いほど強い）', '黄色い箱でアイテム。<b>後ろの人ほど強い</b>', '重い車両は、ぶつかり合いに強い'],
  pad: '<div id="choose"><div id="cards"></div><button type="button" id="roll"></button><button type="button" id="ok"></button></div><div id="drive"><button type="button" id="left" aria-label="左">◀</button><button type="button" id="right" aria-label="右">▶</button><button type="button" id="item"></button><button type="button" id="drift">ドリフト</button><p id="keys">←→: 曲がる　スペース: ドリフト　Z・Enter: アイテム　↓: ブレーキ</p></div>',
  sounds: { go() { tone('square', 880, 880, 0.12, 0.5); }, hit() { tone('sawtooth', 500, 90, 0.2, 0.5); hiss(700, 0.6, 0.5, 0.4); }, box() { [784, 988, 1175].forEach((f, i) => tone('triangle', f, f, 0.2, 0.1, i * 0.06)); }, boost() { tone('sawtooth', 180, 900, 0.14, 0.5); hiss(2200, 0.5, 0.35, 0.6); }, drop() { tone('sine', 400, 180, 0.3, 0.2); }, dark() { tone('sawtooth', 300, 40, 0.2, 0.9); }, run(v) { hiss(140 + v * 14, 1.2, 0.09, 0.09); }, drift() { hiss(3200, 3, 0.07, 0.08); }, win() { [659, 784, 1047, 1319].forEach((f, i) => tone('triangle', f, f, 0.25, 0.3, i * 0.12)); } },
  state: onState, message: onMessage, result, reset() { clearRace(); if (preview) scene.remove(preview); preview = null; previewV = -1; map.hidden = $('dash').hidden = true; },
});
const hold = (b, on, off) => { b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.add('down'); on(); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => { b.classList.remove('down'); off(); }); b.addEventListener('contextmenu', e => e.preventDefault()); };
hold($('left'), () => { touch.s = -1; }, () => { if (touch.s < 0) touch.s = 0; }); hold($('right'), () => { touch.s = 1; }, () => { if (touch.s > 0) touch.s = 0; }); hold($('drift'), () => { touch.d = true; }, () => { touch.d = false; });
const useItem = () => net.send({ t: 'item' }); $('item').addEventListener('pointerdown', useItem); $('roll').onclick = () => { net.send({ t: 'roll' }); play('tick'); }; $('ok').onclick = () => { net.send({ t: 'pick', v: me().v, ok: true }); play('tick'); };
const KEY = { ArrowLeft: 'l', a: 'l', ArrowRight: 'r', d: 'r', ' ': 'd', Shift: 'd', ArrowDown: 'b', s: 'b' };
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; const k = KEY[e.key]; if (k) { if (racing()) e.preventDefault(); keys.add(k); } else if ((e.key === 'z' || e.key === 'Enter') && racing() && !e.repeat) { e.preventDefault(); useItem(); } }); addEventListener('keyup', e => keys.delete(KEY[e.key])); addEventListener('blur', () => { keys.clear(); touch.s = 0; touch.d = false; });

const V = new THREE.Vector3(), base = document.createElement('canvas'); base.width = base.height = 220; const mp = p => [(p.x + 98) * 1.18, (p.y + 58) * 1.45 + 14];
{ const x = base.getContext('2d'); for (const [w, c] of [[17, '#fff'], [11, '#4b5160']]) { x.lineWidth = w; x.strokeStyle = c; x.beginPath(); track.pts.forEach(p => x.lineTo(...mp(p))); x.closePath(); x.stroke(); } }
let acc = 0, rankAt = 0;
function frame(dt, now) {
  const s = net.S;
  if (s?.phase === 'pick') { at += dt; const sec = Math.max(0, Math.ceil(s.time - at)); banner(`車両を選ぼう　${sec}`); if (preview) { preview.position.set(0, 60, 0); preview.rotation.y = now / 1400; } const d = Math.max(7, 4.4 / camera.aspect); camera.position.set(0, 61.6, d); camera.lookAt(0, 60, 0); camera.setViewOffset(innerWidth, innerHeight, 0, Math.min(innerHeight * 0.24, $('pad').offsetHeight * 0.45), innerWidth, innerHeight); sun.position.set(-6, 70, 9); sun.target.position.set(0, 60, 0); return; }
  camera.clearViewOffset(); if (s?.phase !== 'race') { const a = now / 14000, c = spot(a * N / 6.28 * 2, 0); camera.position.set(c.x, 26, c.y + 40); camera.lookAt(c.x, 0, c.y); sun.position.set(c.x - 20, 40, c.y + 15); sun.target.position.set(c.x, 0, c.y); return; }
  if (at < 0) { at += dt; const n = Math.ceil(-at); if (n > 0 && n <= 3) { banner(String(n)); if (n !== lastN) { lastN = n; play('tick'); } } }
  if (racing() && at >= 0) {
    acc = Math.min(acc + dt, 0.1); const i = input(); while (acc >= 1 / 60) { acc -= 1 / 60; stepKart(mine, i, spec, 1 / 60); } hist.push({ t: now, x: mine.x, y: mine.y, a: mine.a, v: mine.v }); if (hist.length > 150) hist.shift();
    if (now - sentAt > 45) { sentAt = now; sent.push({ q: ++seq, t: now }); if (sent.length > 60) sent.shift(); net.send({ t: 'in', ...i, q: seq }); } if (now - buzz > 90) { buzz = now; play('run', mine.v); if (i.d && i.s) play('drift'); }
  }
  for (const [id, k] of karts) {
    const my = id === net.me && racing(); if (my) Object.assign(k, { x: mine.x, y: mine.y, a: mine.a }); else { const e = Math.min(0.25, (now - k.got) / 1000), g = 1 - Math.exp(-dt * 12), x = k.tx + Math.cos(k.ta) * k.v * e, y = k.ty + Math.sin(k.ta) * k.v * e; k.x += (x - k.x) * g; k.y += (y - k.y) * g; k.a += Math.atan2(Math.sin(k.ta - k.a), Math.cos(k.ta - k.a)) * g; }
    k.car.position.set(k.x, k.h + 0.03, k.y); k.car.rotation.set(0, -k.a + (k.spin > 0 ? now / 60 : my ? -input().s * (input().d ? 0.4 : 0.08) : 0), 0); k.fire.visible = k.boost > 0; if (k.fire.visible) k.fire.scale.setScalar(0.8 + Math.random() * 0.5);
  }
  for (const m of qBox) m.rotation.set(now / 900, now / 700, 0); for (const m of wheels.values()) { m.position.x += (m.userData.x - m.position.x) * 0.3; m.position.z += (m.userData.y - m.position.z) * 0.3; m.rotation.y += dt * 9; }
  const k = karts.get(net.me) ?? [...karts.values()][0]; if (!k) return; camA += Math.atan2(Math.sin(k.a - camA), Math.cos(k.a - camA)) * (1 - Math.exp(-dt * 6)); const back = innerWidth < innerHeight ? 12.5 : 10;
  camera.position.set(k.x - Math.cos(camA) * back, 5.6, k.y - Math.sin(camA) * back); camera.lookAt(k.x + Math.cos(camA) * 7, 0.6, k.y + Math.sin(camA) * 7); sun.position.set(k.x - 14, 34, k.y + 10); sun.target.position.set(k.x, 0, k.y); Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 80 }); sun.shadow.camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  for (const [id, q] of karts) { V.set(q.x, q.h * 2 + 1, q.y).project(camera); q.tag.hidden = id === net.me || V.z > 1 || Math.abs(V.x) > 1 || Math.hypot(q.x - k.x, q.y - k.y) > 70; if (!q.tag.hidden) q.tag.style.transform = `translate(${(V.x + 1) / 2 * innerWidth}px,${(1 - V.y) / 2 * innerHeight}px) translate(-50%,-100%)`; }
  if (now - rankAt > 200) { rankAt = now; ranks(); const x = map.getContext('2d'); x.clearRect(0, 0, 220, 220); x.drawImage(base, 0, 0); for (const p of s.players) { const q = karts.get(p.id); if (!q) continue; x.fillStyle = COLORS[p.color]; x.strokeStyle = '#fff'; x.lineWidth = p.id === net.me ? 5 : 2; x.beginPath(); x.arc(...mp(q), p.id === net.me ? 9 : 7, 0, 7); x.stroke(); x.fill(); } }
}
await carsReady;
