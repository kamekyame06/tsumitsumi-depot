import { THREE, $, el, cars, carsReady, makeCar, box, setup, stage, net, banner, nameOf, play, tone, hiss, pop, COLORS } from './common.js?v=eb27febe';
import { skin, grid, touch } from './surface.js?v=eb27febe';

const NX = 128, NY = 48, st = stage({ fov: 24, light: 0xffffff, ground: 0x99a4b5, frame }), { scene, camera, sun, canvas } = st;
box(60, 0.3, 14, 0xc9ced8, 0, -1.05, 0, scene);

let key = '', real = null, blank = null, size = null, tex = null, G = new Uint8Array(NX * NY), mask = '', pal = [], color = 1, brush = 5, ruler = false, dirty = false, sentAt = 0, base = 0, baseT = 0, lastTick = 0, pcts = new Map(), builds = 0;
const at = () => base + (performance.now() - baseT) / 1000, clock = v => { base = v; baseT = performance.now(); };
const rgb = c => `rgb(${c.map(Math.round).join(',')})`;
const painting = () => net.S?.phase === 'play' && at() >= 0 && !!blank;

function clearCar() { if (real) scene.remove(real); if (blank) scene.remove(blank); real = blank = null; key = ''; builds++; }
async function newLesson(s) {
  clearCar(); key = s.round + ':' + s.v; const my = builds;
  mask = s.mask; pal = s.palette; G = new Uint8Array(NX * NY); color = 1; dirty = false; tex = grid(NX, NY, true); draw();
  real = makeCar(s.v); scene.add(real); size = { w: cars[s.v].w, h: cars[s.v].h, d: 1 }; palette();
  const m = await skin(s.v, { paintMap: { value: tex } }, `
    { vec4 q = texture2D(paintMap, vec2(sP.x / sSize.x + .5, sP.y / sSize.y + .5));
      if (sP.z > 0. && q.a > .75) diffuseColor.rgb = q.rgb; else if ((sP.z <= 0. || q.a < .25) && dot(vColor.rgb, vec3(.33)) > .03) diffuseColor.rgb = vec3(.62); }`).catch(() => null);
  if (my !== builds || !m) return; blank = m; size.d = m.userData.depth; blank.visible = false; scene.add(blank);
}
function draw() { const d = tex.image.data; for (let i = 0; i < G.length; i++) { const c = G[i] ? pal[G[i] - 1] : [206, 208, 214]; d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = mask[i] === '1' ? 255 : mask[i] === '2' ? 128 : 0; } tex.needsUpdate = true; }
function palette() { $('colors').replaceChildren(...pal.map((c, i) => { const b = el('button'); b.type = 'button'; b.style.background = rgb(c); b.setAttribute('aria-label', `色${i + 1}`); b.setAttribute('aria-pressed', String(color === i + 1)); b.onclick = () => { color = i + 1; palette(); play('tick'); }; return b; })); }
function dab(cx, cy, r, c) { for (let y = Math.max(0, Math.ceil(cy - r)); y <= Math.min(NY - 1, cy + r); y++) for (let x = Math.max(0, Math.ceil(cx - r)); x <= Math.min(NX - 1, cx + r); x++) if (Math.hypot(x - cx, y - cy) <= r) G[y * NX + x] = mask[y * NX + x] === '1' ? c : 0; dirty = true; }
const sendGrid = () => { dirty = false; sentAt = performance.now(); net.send({ t: 'grid', round: net.S.round, d: G.join('') }); };

let last = null, sprayAt = 0;
function stroke(e) {
  if (!painting()) return; const q = touch(camera, blank, size, 0, e.clientX, e.clientY); if (!q) return;
  const x = q.u * NX - 0.5, y = ruler && last ? last.y : q.w * NY - 0.5, a = last ?? { x, y }, n = Math.max(1, Math.ceil(Math.hypot(x - a.x, y - a.y) / 1.2));
  for (let i = 1; i <= n; i++) dab(a.x + (x - a.x) * i / n, a.y + (y - a.y) * i / n, brush, color);
  last = { x, y }; draw(); if (e.timeStamp - sprayAt > 70) { sprayAt = e.timeStamp; play('spray'); }
}

function thumb(g) {
  const c = el('canvas'); c.width = NX; c.height = NY; const x = c.getContext('2d'), im = x.createImageData(NX, NY);
  for (let i = 0; i < NX * NY; i++) { const k = (NY - 1 - Math.floor(i / NX)) * NX + i % NX, q = mask[k] !== '1' ? [58, 62, 74] : pal[g.charCodeAt(k) - 49] ?? [206, 208, 214]; im.data.set([...q, 255], i * 4); }
  x.putImageData(im, 0, 0); return c;
}
function list(s) {
  $('players').replaceChildren(...s.players.map(p => { const li = el('li', p.online ? '' : 'off'), dot = el('i'); dot.style.background = COLORS[p.color]; li.append(dot, el('span', '', p.name + (p.id === net.me ? '（自分）' : ''))); if (s.phase === 'play') li.append(el('small', '', `${Math.floor(pcts.get(p.id) ?? p.pct)}%`)); li.append(el('b', '', p.score)); return li; }));
}
function onState(s, old) {
  clock(s.at); const on = ['play', 'wait', 'show'].includes(s.phase);
  if (s.round !== old?.round || s.phase !== old?.phase) pcts = new Map();
  if (on && s.mask && key !== s.round + ':' + s.v) newLesson(s);
  if (s.phase === 'wait' && old?.phase === 'play') { last = null; sendGrid(); banner('そこまで！'); play('event'); }
  if (s.phase !== 'show') $('gallery').hidden = true;
  if (!on) { banner(''); clearCar(); }
  if (s.phase === 'play' && s.at >= 0 && old?.phase === 'play' && old.at < 0) { banner('ぬれ！'); play('go'); setTimeout(() => { if (net.S?.phase === 'play' && at() >= 0) banner(''); }, 900); }
  $('pad').hidden = !(s.phase === 'play' && s.at >= 0);
  const me = s.players.find(p => p.id === net.me); $('bomb').textContent = `ペンキ爆弾 あと${me?.bombs ?? 0}発`; $('bomb').disabled = !me?.bombs || s.players.filter(p => p.online).length < 2;
  list(s);
}
function onMessage(m) {
  if (m.t === 'pct') { clock(m.at); pcts = new Map(m.p); if (net.S) list(net.S); }
  else if (m.t === 'gallery') {
    banner(''); play('win');
    $('gallery').replaceChildren(...m.g.sort((a, b) => b[1] - a[1]).map(([id, pct, g]) => { const f = el('figure'), c = el('figcaption'); c.append(el('span', '', nameOf(id)), el('b', '', pct + '%')); f.append(thumb(g), c); f.style.setProperty('--c', COLORS[net.S.players.find(p => p.id === id)?.color ?? 0]); return f; }));
  } else if (m.t === 'fx' && m.k === 'bomb') {
    play('bomb'); pop(st, 0, 1.4, m.to === net.me ? `${nameOf(m.id)}のペンキ爆弾！` : `${nameOf(m.to)}にペンキ爆弾`, m.to === net.me ? 'bad' : 'small');
    if (m.to === net.me && painting()) { const x = m.x * NX, y = m.y * NY; dab(x, y, 8, m.c); for (let i = 0; i < 9; i++) { const a = i * 0.7; dab(x + Math.cos(a) * (9 + i % 3 * 3), y + Math.sin(a) * (8 + i % 4 * 2), 1.5 + i % 3, m.c); } draw(); navigator.vibrate?.(80); }
  }
}
const result = s => [...s.players].sort((a, b) => b.score - a.score).map((p, i) => { const li = el('li'); li.append(el('b', '', s.players.length > 1 && !i ? '塗装名人' : `${i + 1}位`), el('span', '', p.name), el('em', '', `${p.score}点`), el('small', '', `いちばん似た塗装 ${p.top}%`)); li.style.setProperty('--c', COLORS[p.color]); return li; });

document.body.append(Object.assign(el('div'), { id: 'gallery', hidden: true }));
setup({
  game: 'toso', title: '塗装名人', max: 8, solo: 'ひとりで練習', side: '<div id="clock"></div>',
  lead: 'お手本の電車を7秒でおぼえて、無地の車体に同じ塗装をする。',
  how: ['色がよく似た<b>にせの塗料</b>が混ざっている', '<b>定規</b>を入れると、まっすぐ帯がぬれる', '<b>ペンキ爆弾</b>は、いちばん進んでいる人に飛ぶ', '3回戦の合計点で勝負'],
  pad: '<div id="colors"></div><button id="size" type="button">太さ 中</button><button id="ruler" type="button" aria-pressed="false">定規</button><button id="fill" type="button">残り全部</button><button id="bomb" type="button"></button>',
  sounds: { spray() { hiss(4200, 0.7, 0.1, 0.09); }, bomb() { tone('sine', 300, 60, 0.4, 0.25); hiss(700, 0.6, 0.5, 0.3); }, go() { tone('square', 880, 880, 0.12, 0.35); }, event() { [880, 660].forEach((f, i) => tone('square', f, f, 0.1, 0.18, i * 0.2)); }, win() { [659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.25, 0.25, i * 0.11)); } },
  state(s, old) { onState(s, old); if (s.phase === 'show') $('gallery').hidden = false; }, message: onMessage, result, reset() { clearCar(); $('gallery').hidden = true; },
});
$('size').onclick = () => { const k = ([5, 9, 2].indexOf(brush) + 1) % 3; brush = [5, 9, 2][k]; $('size').textContent = '太さ ' + ['中', '太', '細'][k]; };
$('ruler').onclick = () => { ruler = !ruler; $('ruler').setAttribute('aria-pressed', String(ruler)); };
$('fill').onclick = () => { if (!painting()) return; for (let i = 0; i < G.length; i++) if (!G[i] && mask[i] === '1') G[i] = color; dirty = true; draw(); play('spray'); };
$('bomb').onclick = () => net.send({ t: 'bomb' });
canvas.addEventListener('pointerdown', e => { if (e.button) return; canvas.setPointerCapture(e.pointerId); last = null; stroke(e); });
canvas.addEventListener('pointermove', e => { if (e.buttons && last) stroke(e); });
for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { last = null; });

function frame(dt, now) {
  const w = size?.w ?? 4.5, h = size?.h ?? 1.8, show = net.S?.phase === 'show', f = st.fit(w * 1.12, h / 2 + 0.25, -h / 2 - 0.35, 110, show ? Math.min(300, innerHeight * 0.42) : 210), t = at();
  camera.position.set(0, f.y, f.d + (size?.d ?? 1) / 2); camera.lookAt(0, f.y, 0);
  sun.position.set(-3, 8, 9); Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 4, bottom: -4, near: 1, far: 30 });
  if (!net.S) return; const learn = net.S.phase === 'play' && t < 0;
  if (real) real.visible = learn || show || !blank; if (blank) blank.visible = !learn && !show;
  if (learn) { const n = Math.ceil(-t); banner(`第${net.S.round}回戦　おぼえて！ ${n}`); if (n !== lastTick) { lastTick = n; if (n < 4) play('tick'); } }
  const left = net.S.phase === 'play' && t >= 0 ? Math.max(0, Math.ceil(net.S.time - t)) : ''; if ($('clock').textContent !== String(left)) { $('clock').textContent = left; if (left && left <= 5) play('tick'); }
  document.body.classList.toggle('rush', left !== '' && left <= 10);
  if (dirty && painting() && now - sentAt > 800) sendGrid();
}
await carsReady;
