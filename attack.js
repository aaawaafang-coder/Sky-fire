// خصم آلي للاختبار فقط (يشغّله test/visual.py) — ليس جزءاً من اللعبة
import WebSocket from 'ws';
import * as THREE from 'three';
const ws = new WebSocket(`ws://localhost:${process.argv[2]}`), send = o => ws.send(JSON.stringify(o));
let seq = 0, snap = null, id = 0, last = 0;
ws.on('open', () => { send({ t: 'hello', token: 'z'.repeat(32), name: 'Tester' }); setTimeout(() => send({ t: 'play' }), 200); });
ws.on('message', d => { const m = JSON.parse(d); if (m.t === 'welcome') id = m.id; if (m.t === 'spawn') seq = m.seq; if (m.t === 's') snap = m; });
setInterval(() => {
  const me = snap?.me, tg = snap?.pl.find(a => a[0] !== id); if (!me) return;
  let p = 0, r = 0, y = 0, th = .5, f = 0;
  if (tg) {
    const to = new THREE.Vector3(tg[1], tg[2], tg[3]).sub(new THREE.Vector3(...me.p)), dist = to.length();
    const l = to.normalize().applyQuaternion(new THREE.Quaternion(...me.q).invert()), off = Math.acos(Math.max(-1, Math.min(1, -l.z)));
    const c = v => Math.max(-1, Math.min(1, v));
    if (off > .25) { const roll = Math.atan2(l.x, l.y); r = c(roll * 1.5); p = Math.abs(roll) < 1 ? c(off * 2) : .1; } else { p = c(l.y * 7); r = c(l.x * 2); y = c(l.x * 7); }
    th = dist > 500 ? 1 : .2; f = off < .15 && dist < 800 ? 1 : 0;
    if (me.lockT >= 1 && Date.now() - last > 2500) { send({ t: 'msl' }); last = Date.now(); }
  }
  send({ t: 'i', seq: ++seq, p, r, y, th, b: 0, f });
}, 1000 / 30);
