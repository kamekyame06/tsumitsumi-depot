import { THREE, $, el, cars, carsReady, setup, stage, net, banner, nameOf, play, tone, hiss, pop, COLORS } from './common.js?v=eb27febe';
import { skin, grid, touch } from './surface.js?v=eb27febe';

const SIZE = [[96, 40], [96, 40], [96, 24]], st = stage({ fov: 24, light: 0xffffff, ground: 0x7fb0c4, frame }), { scene, camera, sun, canvas } = st;
const holder = new THREE.Group(); scene.add(holder);
const tex = SIZE.map(([x, y]) => grid(x, y)), guns = new Map(), drops = [], angle = [0, 0];
let v = -1, size = null, body = null, face = 0, noz = 1, base = 0, baseT = 0, hold = false, px = 0, py = 0, sentAt = 0, sentOn = false, lastTick = 0, builds = 0, hissAt = 0;
const at = () => base + (performance.now() - baseT) / 1000, clock = q => { base = q; baseT = performance.now(); };
const TURN = [[0, 0], [0, Math.PI], [Math.PI / 2, 0]], SIDE = ['手前', '反対側', '屋根'];

function clearCar() { if (body) holder.remove(body); body = null; v = -1; builds++; }
async function build(s) {
  if (v === s.v) return; clearCar(); v = s.v; const my = builds; size = { w: cars[v].w, h: cars[v].h, d: s.depth };
  const m = await skin(v, { d0: { value: tex[0] }, d1: { value: tex[1] }, d2: { value: tex[2] } }, `
    { bool top = sN.y > .7; vec2 q = vec2(sP.x / sSize.x + .5, (top ? sP.z / sSize.z : sP.y / sSize.y) + .5);
      vec2 j = vec2(sin(sP.x * 41. + sP.y * 67. + sP.z * 53.), sin(sP.x * 59. - sP.y * 37. + sP.z * 71.)); q += j * vec2(.0058, .014);
      float c = floor((top ? texture2D(d2, q).r : sN.z >= 0. ? texture2D(d0, q).r : texture2D(d1, q).r) * 25.5 + .5);
      if (c > .5) { float k = floor((c - 1.) / 3.), l = c - k * 3.; vec3 col = k < .5 ? vec3(.17, .085, .032) : k < 1.5 ? vec3(.012, .01, .02) : vec3(.86, .87, .8); diffuseColor.rgb = mix(diffuseColor.rgb, col * (1. + j.x * .2), .4 + l * .19); } }`, { roughness: 0.3 }).catch(() => null);
  if (my !== builds || !m) return; body = m; holder.add(m);
}
const cell = (f, i, c) => { tex[f].image.data[i * 4] = c * 10; };
function dirt(d) { d.forEach((q, f) => { for (let i = 0; i < q.length; i++) cell(f, i, q.charCodeAt(i) - 48); tex[f].needsUpdate = true; }); }
const spot = (f, u, w) => holder.localToWorld(f === 2 ? new THREE.Vector3((u - 0.5) * size.w, size.h / 2, (w - 0.5) * size.d) : new THREE.Vector3((u - 0.5) * size.w, (w - 0.5) * size.h, (f ? -1 : 1) * size.d / 2));
const dropGeo = new THREE.SphereGeometry(0.035, 6, 5), dropMat = new THREE.MeshBasicMaterial({ color: 0xe8fbff, transparent: true, opacity: 0.85 });
function splash(p, n, k) { for (let i = 0; i < n && drops.length < 260; i++) { const m = new THREE.Mesh(dropGeo, dropMat); m.position.copy(p); m.userData = { v: new THREE.Vector3((Math.random() - 0.5) * 4 * k, Math.random() * 2.6 * k, Math.random() * 3 * k), life: 0.45 }; scene.add(m); drops.push(m); } }

function list(s) {
  $('players').replaceChildren(...s.players.map(p => { const li = el('li', p.online ? '' : 'off'), dot = el('i'); dot.style.background = COLORS[p.color]; li.append(dot, el('span', '', p.name + (p.id === net.me ? '（自分）' : '')), el('b', '', guns.get(p.id)?.score ?? p.score)); return li; }));
}
function clearGuns() { for (const g of guns.values()) g.tag.remove(); guns.clear(); }
function onState(s, old) {
  clock(s.at); const on = s.phase === 'play'; if (on) build(s); if (s.dirt) dirt(s.dirt);
  if (s.phase !== old?.phase) clearGuns();
  $('pad').hidden = !on; if (!on) { hold = false; banner(''); $('mudface').hidden = true; clearCar(); }
  if (on && s.at >= 0 && old?.at < 0) { banner('洗え！'); play('go'); setTimeout(() => { if (at() >= 0) banner(''); }, 900); }
  $('mud').disabled = s.players.filter(p => p.online).length < 2; list(s);
}
function onMessage(m) {
  const s = net.S; if (!s) return;
  if (m.t === 's') {
    clock(m.at); const hit = new Set(); for (let i = 0; i < m.d.length; i += 3) { cell(m.d[i], m.d[i + 1], m.d[i + 2]); hit.add(m.d[i]); } for (const f of hit) tex[f].needsUpdate = true;
    for (const [id, f, u, w, wet, water, stun, mud, score, n, dry] of m.p) {
      const p = s.players.find(q => q.id === id); if (!p) continue;
      let g = guns.get(id); if (!g) { g = { tag: el('div', 'tag' + (id === net.me ? ' me' : ''), p.name), u, w }; g.tag.style.background = COLORS[p.color]; document.body.append(g.tag); guns.set(id, g); }
      Object.assign(g, { f, tu: u, tw: w, wet, score, n });
      if (id === net.me) { $('water').firstChild.style.transform = `scaleX(${water})`; $('water').classList.toggle('hot', !!dry || water < 0.2); $('mud').textContent = mud ? `泥だんご ${mud}` : '泥だんご'; $('mud').classList.toggle('off', !!mud); $('mudface').hidden = !stun; }
    }
    $('dirtleft').textContent = `汚れ ${Math.ceil(m.left * 100)}%`; list(s);
  } else if (m.t === 'fx') {
    if (m.k === 'mud') { play('mud'); pop(st, 0, 1.4, m.to === net.me ? `${nameOf(m.id)}の泥だんご！` : `${nameOf(m.to)}に泥だんご`, m.to === net.me ? 'bad' : 'small'); if (m.to === net.me) navigator.vibrate?.(80); }
    else if (m.k === 'done') { play('win'); banner(`ピカピカ！ 仕上げ賞 ${nameOf(m.id)} +100`); setTimeout(() => banner(''), 2300); }
    else { play('event'); banner(m.k === 'bird' ? '鳥の大群！ フンは6点' : '泥水がはねた！'); setTimeout(() => banner(''), 2000); }
  }
}
const result = s => [...s.players].sort((a, b) => b.score - a.score).map((p, i) => { const li = el('li'); li.append(el('b', '', `${i + 1}位`), el('span', '', p.name), el('em', '', `${p.score}点`), el('small', '', `フン ${p.poop}　油 ${p.oil}　仕上げ賞 ${p.stars}　全員で ${s.washed}両`)); li.style.setProperty('--c', COLORS[p.color]); return li; });

canvas.after(Object.assign(el('div'), { id: 'mudface', hidden: true }));
setup({
  game: 'wash', title: 'ウォッシュ<br>シミュレーター', max: 8, solo: 'ひとりで洗う', side: '<div id="clock"></div><b id="dirtleft"></b>',
  lead: '泥だらけの電車1両を、全員で同時に高圧洗浄。多く落とした人の勝ち。',
  how: ['泥1点、油3点、<b>鳥のフン6点</b>', '細いノズルほど強い。<b>油は細いノズル</b>で', '水は<b>使い切ると</b>しばらく出ない。こまめにはなす', '<b>泥だんご</b>は、1位の人の目をふさぐ'],
  pad: '<div id="water"><i></i></div><button id="turn" type="button"></button><button id="nozzle" type="button"></button><button id="mud" type="button">泥だんご</button><p id="keys">押している間、水が出る　Q: 向きを変える　E: ノズル</p>',
  sounds: { spray() { hiss(2600, 0.5, 0.12, 0.16); }, mud() { tone('sine', 220, 50, 0.4, 0.25); hiss(400, 0.7, 0.6, 0.25); }, go() { tone('square', 880, 880, 0.12, 0.35); }, win() { [784, 988, 1319, 1568].forEach((f, i) => tone('triangle', f, f, 0.22, 0.25, i * 0.09)); }, event() { [660, 880, 660, 880].forEach((f, i) => tone('square', f, f, 0.08, 0.14, i * 0.15)); } },
  state: onState, message: onMessage, result, reset() { clearGuns(); $('mudface').hidden = true; clearCar(); },
});
function label() { $('turn').innerHTML = `<small>いま ${SIDE[face]}</small>${SIDE[(face + 1) % 3]}へ`; $('nozzle').innerHTML = `<small>ノズル</small>${['広い', 'ふつう', '細い'][noz]}`; }
const turn = () => { face = (face + 1) % 3; label(); play('tick'); }, nozzle = () => { noz = (noz + 1) % 3; label(); play('tick'); };
label(); $('turn').onclick = turn; $('nozzle').onclick = nozzle; $('mud').onclick = () => net.send({ t: 'mud' });
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT' || e.repeat) return; if (e.key === 'q') turn(); if (e.key === 'e') nozzle(); });
const aim = e => { px = e.clientX; py = e.clientY - (e.pointerType === 'mouse' ? 0 : 46); };   // 指で隠れないよう少し上をねらう
canvas.addEventListener('pointerdown', e => { if (e.button) return; canvas.setPointerCapture(e.pointerId); aim(e); hold = true; });
canvas.addEventListener('pointermove', aim); for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { hold = false; });

function frame(dt, now) {
  const w = size?.w ?? 4.5, f = st.fit(w * 1.15, 1.25, -1.25, 100, 180), t = at(), on = net.S?.phase === 'play';
  camera.position.set(0, f.y, f.d + 0.6); camera.lookAt(0, f.y, 0); sun.position.set(-3, 7, 10); Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 4, bottom: -4, near: 1, far: 30 });
  for (const i of [0, 1]) angle[i] += (TURN[face][i] - angle[i]) * (1 - Math.exp(-dt * 12)); holder.rotation.set(angle[0], angle[1], 0);
  if (on && t < 0) { const n = Math.ceil(-t); banner(`洗車まで ${n}`); if (n !== lastTick) { lastTick = n; play('tick'); } }
  const sec = on && t >= 0 ? Math.max(0, Math.ceil(net.S.time - t)) : ''; if ($('clock').textContent !== String(sec)) { $('clock').textContent = sec; if (sec && sec <= 5) play('tick'); } document.body.classList.toggle('rush', sec !== '' && sec <= 15);
  if (on && body && now - sentAt > 45 && (hold || sentOn)) { const q = touch(camera, holder, size, face, px, py); sentAt = now; sentOn = hold; net.send(q ? { t: 'in', on: hold, f: face, n: noz, u: q.u, w: q.w } : { t: 'in', on: false, n: noz }); }
  for (const [id, g] of guns) {
    const k = 1 - Math.exp(-dt * 20); g.u += (g.tu - g.u) * k; g.w += (g.tw - g.w) * k; const vis = on && size && g.f === face && g.wet; g.tag.hidden = !vis; if (!vis) continue;
    const p = spot(g.f, g.u, g.w), q = p.clone().project(camera); g.tag.style.transform = `translate(${(q.x + 1) / 2 * innerWidth}px,${(1 - q.y) / 2 * innerHeight - 34}px) translate(-50%,-100%)`;
    splash(p, 2, [1.2, 0.9, 0.7][g.n]); if (id === net.me && now - hissAt > 110) { hissAt = now; play('spray'); }
  }
  for (let i = drops.length - 1; i >= 0; i--) { const d = drops[i], q = d.userData; q.life -= dt; q.v.y -= 9 * dt; d.position.addScaledVector(q.v, dt); if (q.life <= 0) { scene.remove(d); drops.splice(i, 1); } }
}
await carsReady;
