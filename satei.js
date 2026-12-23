import { THREE, $, el, cars, carsReady, geometry, makeCar, setup, stage, net, banner, play, tone, hiss, COLORS } from './common.js?v=ac36ca4f';
import { depthOf } from './surface.js?v=ac36ca4f';

const st = stage({ fov: 24, light: 0xfff6e2, ground: 0x9a7d5a, frame }), { scene, camera, sun, canvas } = st;
const holder = new THREE.Group(); scene.add(holder);
const yen = v => (v < 0 ? '−' : '') + '¥' + Math.abs(v).toLocaleString('ja-JP'), signed = v => (v >= 0 ? '+' : '') + yen(v);
const LABEL = { scratch: 'すり傷', sticker: 'シール', oil: '油じみ', name: 'なまえ書き', tape: 'テープ補修', seal: '限定の刻印', fake: 'ニセモノの刻印' };
let key = '', builds = 0, size = null, flaws = [], bid = 0, base = 0, baseT = 0, rx = 0.15, ry = 0.5, vy = 0, drag = null;
const at = () => base + (performance.now() - baseT) / 1000;

// ───────── 傷の絵 ─────────
const pics = {}, FONT = '"BIZ UDPGothic","Yu Gothic UI",sans-serif';
function pic(k) {
  if (pics[k]) return pics[k];
  const c = el('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'); x.lineCap = x.lineJoin = 'round'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const text = (s, px, color) => { x.font = `900 ${px}px ${FONT}`; x.fillStyle = color; x.fillText(s, 128, 66); };
  if (k === 'scratch') for (const [a, b, d, e, w] of [[40, 90, 210, 34, 7], [70, 100, 190, 60, 4], [60, 60, 120, 40, 4]]) { x.strokeStyle = '#70747c'; x.lineWidth = w + 5; x.beginPath(); x.moveTo(a, b); x.lineTo(d, e); x.stroke(); x.strokeStyle = '#f4f4f0'; x.lineWidth = w; x.stroke(); }
  if (k === 'sticker') { x.translate(128, 64); for (const [r, col] of [[60, '#fff'], [48, '#ff4f9a']]) { x.fillStyle = col; x.beginPath(); for (let i = 0; i < 10; i++) { const q = i * Math.PI / 5 - Math.PI / 2, s = i % 2 ? r * 0.5 : r; x.lineTo(Math.cos(q) * s, Math.sin(q) * s); } x.fill(); } }
  if (k === 'oil') { x.fillStyle = '#1b120b'; for (const [a, b, r] of [[128, 64, 40], [92, 74, 26], [166, 58, 28], [190, 90, 12], [66, 44, 10]]) { x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); } }
  if (k === 'name') { x.strokeStyle = '#fff'; x.lineWidth = 12; x.font = `900 74px ${FONT}`; x.strokeText('たかし', 128, 66); text('たかし', 74, '#15131c'); }
  if (k === 'tape') { x.fillStyle = '#e8d79a'; x.fillRect(23, 36, 210, 56); x.strokeStyle = '#a8904e'; x.lineWidth = 4; x.strokeRect(23, 36, 210, 56); }
  if (k === 'seal') { x.fillStyle = '#8a5a00'; x.fillRect(38, 24, 180, 82); x.fillStyle = '#ffd84a'; x.fillRect(44, 30, 168, 70); text('限定', 62, '#6b3d00'); }
  if (k === 'fake') { x.fillStyle = '#fff'; x.fillRect(16, 30, 224, 70); x.strokeStyle = '#1f6d4c'; x.lineWidth = 5; x.strokeRect(20, 34, 216, 62); text('本物デス', 50, '#1f6d4c'); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return pics[k] = t;
}
function clearCar() { holder.clear(); key = ''; builds++; }
async function newLot(s) {
  clearCar(); key = s.round + ':' + s.v; const my = builds, c = cars[s.v]; size = { w: c.w }; rx = 0.15; ry = 0.5; vy = 0; bid = 0; showBid();
  holder.add(makeCar(s.v)); const g = await geometry(s.v).catch(() => null); if (!g || my !== builds) return;
  const d = depthOf(g), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster(); m.updateMatrixWorld();
  for (const q of flaws) {
    const x = (q.u - 0.5) * c.w, from = q.f === 2 ? new THREE.Vector3(x, 9, (q.w - 0.5) * d) : new THREE.Vector3(x, (q.w - 0.5) * c.h, q.f ? -9 : 9), n = q.f === 2 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, q.f ? -1 : 1);
    ray.set(from, n.clone().negate()); const hit = ray.intersectObject(m)[0]; if (!hit) continue;
    const k = { sticker: 0.5, scratch: 0.55, oil: 0.55, name: 0.7, tape: 0.7, seal: 0.55, fake: 0.62 }[q.k];
    const p = new THREE.Mesh(new THREE.PlaneGeometry(k, k / 2), new THREE.MeshStandardMaterial({ map: pic(q.k), transparent: true, roughness: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    p.position.copy(hit.point).addScaledVector(n, 0.025); if (q.f === 2) p.rotation.x = -Math.PI / 2; else if (q.f) p.rotation.y = Math.PI;
    if (['scratch', 'oil', 'sticker', 'tape'].includes(q.k)) p.rotateZ((q.r - 0.5) * 1.2); holder.add(p);
  }
}

// ───────── 値段 ─────────
const me = () => net.S?.players.find(p => p.id === net.me), open = () => net.S?.phase === 'play' && at() >= 0 && !me()?.ready;
const showBid = () => { $('bid').textContent = bid ? yen(bid) : '買わない'; };
function change(d) { if (!open()) return; bid = Math.max(0, Math.min(Math.floor(me().cash / 100) * 100, bid + d)); showBid(); net.send({ t: 'bid', y: bid }); play('tick'); }
function list(s) {
  $('players').replaceChildren(...s.players.map(p => { const li = el('li', p.online ? '' : 'off'), dot = el('i'); dot.style.background = COLORS[p.color]; li.append(dot, el('span', '', p.name + (p.id === net.me ? '（自分）' : ''))); if (s.phase === 'play') li.append(el('small', '', p.ready ? '決めた' : '査定中')); li.append(el('b', '', yen(p.cash))); return li; }));
}
function report(s) {
  const n = {}, ol = el('ol'); let d = 0.3; for (const q of flaws) n[q.k] = (n[q.k] || 0) + 1;
  const add = (cls, a, b) => { const li = el('li', cls); li.append(el('span', '', a), el('b', '', b)); li.style.animationDelay = d + 's'; d += 0.45; ol.append(li); };
  add('', '美品の相場', yen(s.base)); for (const [k, c] of Object.entries(n)) add('', LABEL[k] + (c > 1 ? ` ×${c}` : ''), k === 'fake' ? '価値なし' : signed(s.prices[k] * c)); add('sum', '本当の価値', yen(s.value)); const cue = d + 0.3; d += 0.3;
  for (const p of [...s.players].sort((a, b) => (b.id === s.winner) - (a.id === s.winner) || b.bid - a.bid)) { const w = p.id === s.winner; add(w ? 'won' : '', p.name + (w ? ' が落札' : ''), (p.bid ? yen(p.bid) : '見送り') + (w ? ` → ${signed(p.gain)}` : '')); if (p.prize) add('', `　${p.name} に目利き賞`, signed(p.prize)); }
  $('report').replaceChildren(el('h2', '', cars[s.v].name), ol); $('report').hidden = false;
  const w = s.players.find(p => p.id === s.winner); setTimeout(() => { if (net.S?.phase === 'show') play(!w ? 'tick' : w.gain >= 0 ? 'win' : 'lose'); }, cue * 1000);
}
function onState(s, old) {
  base = s.at; baseT = performance.now(); if (s.flaws) flaws = s.flaws; const on = s.phase === 'play' || s.phase === 'show';
  if (on && s.flaws && key !== s.round + ':' + s.v) newLot(s);
  if (!on) { banner(''); clearCar(); }
  $('pad').hidden = s.phase !== 'play'; if (s.phase !== 'show') $('report').hidden = true; else if (old?.phase !== 'show') { banner(''); play('go'); report(s); }
  if (on) { $('lot').textContent = cars[s.v].name; $('price').textContent = `美品なら ${yen(s.base)}`; }
  const done = !!me()?.ready; for (const b of $('pad').querySelectorAll('button')) b.disabled = done; $('lock').textContent = done ? 'ほかの人を待っています' : 'この値段で決める';
  list(s);
}
const result = s => [...s.players].sort((a, b) => b.cash - a.cash).map((p, i) => { const li = el('li'); li.append(el('b', '', `${i + 1}位`), el('span', '', p.name), el('em', '', yen(p.cash)), el('small', '', `落札 ${p.won}両　最大のもうけ ${yen(p.top)}　目利き賞 ${p.eyes}回`)); li.style.setProperty('--c', COLORS[p.color]); return li; });

document.body.append(Object.assign(el('div'), { id: 'report', hidden: true }));
setup({
  game: 'satei', title: '中古電車<br>査定バトル', max: 8, solo: 'コンピューターと競る', side: '<div id="clock"></div>',
  lead: '中古の電車をぐるぐる回して傷を探し、値段をつけて競り落とす。',
  how: ['値段は<b>ほかの人に見えない</b>。いちばん高い人が買う', 'もうけは<b>本当の価値 − 払った額</b>。高すぎると赤字', '価値にいちばん近い人に<b>目利き賞 ¥500</b>（15%以内）', '<b>「本物デス」と書いてあったらニセモノ</b>。価値は¥100'],
  pad: '<p id="lot"></p><b id="price"></b><ul id="guide"><li>すり傷 −300</li><li>シール −400</li><li>油じみ −600</li><li>なまえ −800</li><li>テープ −1000</li><li>限定 +2500</li></ul><output id="bid"></output><button type="button" data-d="-1000">−1000</button><button type="button" data-d="-100">−100</button><button type="button" data-d="100">+100</button><button type="button" data-d="1000">+1000</button><button type="button" id="lock"></button>',
  sounds: { go() { tone('square', 700, 700, 0.1, 0.12); hiss(900, 0.8, 0.4, 0.1); }, win() { tone('square', 988, 988, 0.12, 0.09); tone('square', 1319, 1319, 0.12, 0.4, 0.09); }, lose() { [392, 370, 349, 330].forEach((f, i) => tone('sawtooth', f, f * 0.97, 0.12, i === 3 ? 0.7 : 0.25, i * 0.27)); } },
  state: onState, message() {}, result, reset() { clearCar(); $('report').hidden = true; },
});
for (const b of document.querySelectorAll('[data-d]')) b.onclick = () => change(Number(b.dataset.d));
$('lock').onclick = () => { if (open()) { net.send({ t: 'bid', y: bid, lock: true }); play('go'); } };
const tilt = d => { rx = Math.max(-0.5, Math.min(1.5, rx + d)); };
canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointermove', e => { if (!drag) return; vy = (e.clientX - drag.x) * 0.011; ry += vy; tilt((e.clientY - drag.y) * 0.011); drag = { x: e.clientX, y: e.clientY }; });
for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { drag = null; });
addEventListener('keydown', e => { const k = { ArrowLeft: [0, -0.25], ArrowRight: [0, 0.25], ArrowUp: [-0.2, 0], ArrowDown: [0.2, 0] }[e.key]; if (k && e.target.tagName !== 'INPUT') { ry += k[1]; tilt(k[0]); } });

function frame(dt) {
  const show = net.S?.phase === 'show', wide = innerWidth > 900, f = st.fit((size?.w ?? 4.5) * 1.12, 1.35, -1.35, 90, show && !wide ? innerHeight * 0.55 : 290), t = at(), on = net.S?.phase === 'play';
  camera.position.set(0, f.y, f.d + 1); camera.lookAt(0, f.y, 0); sun.position.set(-4, 7, 10); Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 30 });
  if (!drag) { ry += vy * dt * 60; vy *= Math.exp(-dt * 5); if (show) ry += dt * 0.9; } holder.rotation.set(rx, ry, 0); holder.visible = !(on && t < 0);
  if (on) banner(t < 0 ? `${net.S.round}両目 / 全${net.S.rounds}両` : '');
  const sec = on && t >= 0 ? Math.max(0, Math.ceil(net.S.time - t)) : ''; if ($('clock').textContent !== String(sec)) { $('clock').textContent = sec; if (sec && sec <= 5) play('tick'); } document.body.classList.toggle('rush', sec !== '' && sec <= 8);
}
await carsReady;
