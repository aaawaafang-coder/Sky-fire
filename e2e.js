// اختبار آلي: لاعبان يتصلان بسيرفر حقيقي ويتقاتلان. (أداة اختبار فقط، ليست جزءاً من اللعبة)
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import * as THREE from 'three';

const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-')), PORT = 3999;
let srv;
const start = async () => { srv = spawn('node', ['server.js'], { env: { ...process.env, PORT, DATA_DIR: DIR }, stdio: ['ignore', 'ignore', 'inherit'] }); await sleep(700); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (ok, name) => { console.log((ok ? '  ✔ ' : '  ✘ ') + name); if (!ok) fails++; };

function client(name, token) {
  const c = { name, log: {}, seq: 0, snap: null, profile: null, roster: [], hurtParts: new Set() };
  c.ws = new WebSocket(`ws://localhost:${PORT}`);
  c.send = o => c.ws.send(JSON.stringify(o));
  c.ws.on('message', d => {
    const m = JSON.parse(d); c.log[m.t] = (c.log[m.t] || 0) + 1;
    if (m.t === 'welcome') c.id = m.id;
    if (m.t === 'profile') c.profile = m;
    if (m.t === 'roster') c.roster = m.list;
    if (m.t === 'spawn') { c.seq = m.seq; c.alive = true; c.spawn = m; }
    if (m.t === 's') c.snap = m;
    if (m.t === 'hurt') c.hurtParts.add(m.part);
    if (m.t === 'dead') { c.alive = false; c.deadBy = m.by; }
  });
  c.ready = new Promise(res => c.ws.on('open', () => { c.send({ t: 'hello', token, name, save: c.save }); setTimeout(res, 250); }));
  return c;
}
function input(c, o = {}) { c.send({ t: 'i', seq: ++c.seq, p: 0, r: 0, y: 0, th: .7, b: 0, f: 0, ...o }); }
function steer(c, targetPos, o) {
  const me = c.snap.me, q = new THREE.Quaternion(...me.q);
  const l = new THREE.Vector3(...targetPos).sub(new THREE.Vector3(...me.p)).normalize().applyQuaternion(q.invert());
  const off = Math.acos(Math.max(-1, Math.min(1, -l.z)));
  const cl = v => Math.max(-1, Math.min(1, v));
  if (off > .25) { const roll = Math.atan2(l.x, l.y); input(c, { r: cl(roll * 1.5), p: Math.abs(roll) < 1 ? cl(off * 2) : .1, ...o }); }
  else input(c, { p: cl(l.y * 7), r: cl(l.x * 2), y: cl(l.x * 7), ...o });
  return off;
}
const posOf = (c, id) => { const e = c.snap.pl.find(a => a[0] === id); return e && [e[1], e[2], e[3]]; };

async function main() {
  await start();
  const http = async u => (await fetch(`http://localhost:${PORT}${u}`)).status;
  check(await http('/') === 200 && await http('/shared.js') === 200 && await http('/vendor/three.module.js') === 200, 'السيرفر يقدّم اللعبة');
  check(await http('/../server.js') === 404 && await http('/data/secret.key') === 404, 'ملفات السيرفر غير مكشوفة');

  const a = client('Alpha', 'a'.repeat(32)), b = client('Bravo', 'b'.repeat(32));
  await a.ready; await b.ready;
  check(a.profile.points === 0 && a.profile.owned.join() === 'f16', 'لاعب جديد: F-16 فقط و0 نقاط');
  a.send({ t: 'buyPlane', id: 'f35' }); await sleep(150);
  check(a.profile.owned.length === 1, 'السيرفر يرفض الشراء بدون نقاط');
  a.send({ t: 'play' }); await sleep(100);
  check(a.roster.filter(r => r.alive).length === 1, 'لاعب واحد بالجو = لا يوجد أي Bot');
  b.send({ t: 'play' }); await sleep(300);
  check(a.snap.pl.length === 2 && b.snap.pl.length === 2, 'كل لاعب يرى الآخر');

  let locked = false, fired = 0, flared = false, sawMissile = false, lastMsl = 0;
  const t0 = Date.now();
  while (Date.now() - t0 < 80000 && b.alive && a.alive) {
    const bp = posOf(a, b.id), me = a.snap.me;
    if (me && bp) {
      const dist = Math.hypot(...bp.map((v, i) => v - me.p[i]));
      const off = steer(a, bp, { th: dist > 600 ? 1 : .35, f: dist < 900 && (bp && true) ? 1 : 0 });
      if (me.lockT >= 1) { locked = true; if (Date.now() - lastMsl > 1800 && b.snap.me?.prot === 0) { a.send({ t: 'msl' }); lastMsl = Date.now(); fired++; } }
    }
    if (b.snap.ms.length) { sawMissile = true; if (!flared) { b.send({ t: 'flare' }); flared = true; } }
    input(b, { th: .2, r: 0 });
    await sleep(1000 / 30);
  }
  check(locked, 'القفل الصاروخي اكتمل');
  check(fired > 0 && sawMissile, 'الصاروخ الموجّه انطلق');
  check(flared && b.log.flare > 0, 'البالونات الحرارية تعمل');
  check(a.log.shot > 5 && b.log.shot > 5, 'الطلقات تصل للاعبين');
  check(b.log.hurt > 0 && a.log.hit > 0, `الإصابات محسوبة (أجزاء متضررة: ${[...b.hurtParts].join(', ')})`);
  await sleep(400);
  check(!b.alive && b.deadBy === 'Alpha', 'الخصم سقط وانحسب الإسقاط للمهاجم');
  check(a.profile.points >= 120 && a.profile.kills === 1, `نقاط القتال انضافت (${a.profile.points})`);

  // المتجر بعد القتال
  a.send({ t: 'leave' }); await sleep(200);
  const before = a.profile.points;
  a.send({ t: 'buyUp', id: 'f16', key: 'missile' }); await sleep(200);
  check(a.profile.up.f16?.missile === 1 && a.profile.points === before - 150, 'شراء تطوير يخصم النقاط');
  a.send({ t: 'buyUp', id: 'f22', key: 'missile' }); a.send({ t: 'buyUp', id: 'f16', key: '__proto__' }); a.ws.send('null'); a.ws.send('junk'); await sleep(200);
  check(a.profile.points === before - 150 && srv.exitCode === null, 'رسائل خبيثة لا تؤثر');

  // النسخة الاحتياطية الموقّعة بعد مسح بيانات السيرفر
  const save = a.profile.save, pts = a.profile.points;
  a.ws.close(); b.ws.close(); await sleep(3300); srv.kill(); await sleep(300);
  fs.rmSync(path.join(DIR, 'profiles.json'));
  await start();
  const c = client('Alpha', 'a'.repeat(32)); c.save = save; await c.ready;
  check(c.profile.points === pts && c.profile.up.f16?.missile === 1, 'التقدّم يرجع بعد إعادة تشغيل السيرفر');
  const d = client('Cheat', 'c'.repeat(32));
  const [body] = save.split('.'); d.save = body + '.xxxx'; await d.ready;
  check(d.profile.points === 0, 'نسخة مزوّرة مرفوضة');
  c.ws.close(); d.ws.close();
}
main().catch(e => { console.error(e); fails++; }).finally(async () => { srv?.kill(); await sleep(300); fs.rmSync(DIR, { recursive: true, force: true }); console.log(fails ? `\n${fails} فشل` : '\nكل الاختبارات نجحت'); process.exit(fails ? 1 : 0); });
