// "Kabayan Ronda Malam" (episode 7)
import * as THREE from 'three';
import {surface, kindOf, bladeGeo, foliage, makePost} from './hd.js';

const W = 1080, H = 1920, INK = '#1b1622';
const renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
renderer.setSize(W, H); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const OUT = document.createElement('canvas'); OUT.width = W; OUT.height = H;
const camera = new THREE.PerspectiveCamera(42, W / H, .05, 600);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = k => { k = clamp(k); return k * k * (3 - 2 * k); };
const lerp = (a, b, k) => a + (b - a) * k;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const rnd = s => { const x = Math.sin(s * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const img = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(src)); i.src = src; });

// ---------------------------------------------------------------- bahan
const grad = new THREE.DataTexture(new Uint8Array([70, 140, 232, 255]), 4, 1, THREE.RedFormat); grad.needsUpdate = true;
const MC = new Map();
const mat = (color, o = {}) => { const key = color + JSON.stringify(o); if (!MC.has(key)) MC.set(key, surface(color, kindOf(color), o)); return MC.get(key); };
const inkMat = new THREE.MeshBasicMaterial({color: INK, side: THREE.BackSide});
function mesh(geo, m, parent = scene, x = 0, y = 0, z = 0, cast = true) {
  const o = new THREE.Mesh(geo, typeof m === 'string' ? mat(m) : m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; parent.add(o); return o;
}
const hull = o => o;
function inkHull(o, t) {   // garis tinta: cangkang terbalik
  const g = o.geometry.clone(); g.computeVertexNormals(); const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * t, p.getY(i) + n.getY(i) * t, p.getZ(i) + n.getZ(i) * t);
  o.add(new THREE.Mesh(g, inkMat)); return o;
}
const box = (w, h, d, m, p, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), m, p, x, y, z);
const cyl = (r0, r1, h, m, p, x, y, z, n = 10) => mesh(new THREE.CylinderGeometry(r0, r1, h, n), m, p, x, y, z);
const ball = (r, m, p, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = mesh(new THREE.SphereGeometry(r, 16, 12), m, p, x, y, z); o.scale.set(sx, sy, sz); return o; };
const group = (p = scene, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
function rod(a, b, r, m, p) { const d = b.clone().sub(a), o = cyl(r, r, d.length(), m, p, 0, 0, 0, 8); o.position.copy(a).addScaledVector(d, .5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return o; }
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

// ---------------------------------------------------------------- karakter 3D (bentuk, baju, wajah dari kit)
function profile(im, unitW, unitH, ox, oy) {
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, im.width, im.height).data, ppu = im.width / unitW, rows = [];
  for (let y = 0; y < im.height; y++) { let a = -1, b = -1; for (let x = 0; x < im.width; x++) if (d[(y * im.width + x) * 4 + 3] > 140) { if (a < 0) a = x; b = x; }
    if (a >= 0 && b - a > 3) rows.push({y: y / ppu - oy, cx: (a + b) / 2 / ppu - ox, a: (b - a) / 2 / ppu}); }
  const avg = (x, y) => { const i = (Math.round(y) * im.width + Math.round(x)) * 4; return `rgb(${d[i]},${d[i + 1]},${d[i + 2]})`; };
  return {rows, at: (ux, uy) => avg((ux + ox) * ppu, (uy + oy) * ppu)};
}
function loft(rows, depth, unitW, unitH, ox, oy, F) {   // mesh dari siluet: koordinat lokal (x, F - y, z)
  const N = 26, S = 36, pick = [];
  for (let i = 0; i <= N; i++) pick.push(rows[Math.round(i / N * (rows.length - 1))]);
  const pos = [], uv = [], front = [], back = [];
  pick.forEach(r => { for (let s = 0; s <= S; s++) { const th = s / S * Math.PI * 2, x = r.cx + r.a * .97 * Math.cos(th), z = r.a * depth * Math.sin(th);
    pos.push(x, F - r.y, z); uv.push((x + ox) / unitW, 1 - (r.y + oy) / unitH); } });
  for (let i = 0; i < N; i++) for (let s = 0; s < S; s++) { const a = i * (S + 1) + s, b = a + 1, c = a + S + 1, d = c + 1; (s < S / 2 ? front : back).push(a, b, c, b, d, c); }
  for (const i of [0, N]) { const r = pick[i], base = i * (S + 1), ci = pos.length / 3; pos.push(r.cx, F - r.y + (i ? -.06 : .06), 0); uv.push((r.cx + ox) / unitW, 1 - (r.y + oy) / unitH);
    for (let s = 0; s < S; s++) { const t = i ? [ci, base + s, base + s + 1] : [ci, base + s + 1, base + s]; (s < S / 2 ? front : back).push(...t); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex([...front, ...back]); g.addGroup(0, front.length, 0); g.addGroup(front.length, back.length, 1); g.computeVertexNormals();
  const p = g.attributes.position; g.userData.center = V(0, (p.getY(0) + p.getY(p.count - 3)) / 2, 0); return g;
}
function outline(g, t) {
  const c = g.userData.center, o = g.clone(); o.clearGroups(); const p = o.attributes.position;
  for (let i = 0; i < p.count; i++) { const v = V(p.getX(i), p.getY(i), p.getZ(i)).sub(c), l = v.length() || 1; v.multiplyScalar(1 + t / l).add(c); p.setXYZ(i, v.x, v.y, v.z); }
  return new THREE.Mesh(o, inkMat);
}
const EXPR = ['smirk', 'sly', 'laugh', 'grin', 'shock', 'shout', 'rage', 'sad'];
function ik(root, tg, a, b, pole, max = 1.15) {
  const d = tg.clone().sub(root); let L = d.length() || 1e-4; const u = d.clone().divideScalar(L);
  const k = Math.min(Math.max(1, L / (a + b)), max); a *= k; b *= k; if (L > a + b) L = a + b;
  const x = (a * a - b * b + L * L) / (2 * L), h = Math.sqrt(Math.max(0, a * a - x * x));
  const n = pole.clone().addScaledVector(u, -pole.dot(u)).normalize();
  return [root.clone().addScaledVector(u, x).addScaledVector(n, h), root.clone().addScaledVector(u, L)];
}
class Actor {
  static async make(role, H_, seed) {
    const a = new Actor(), d = `assets/${role}/`, m = await (await fetch(d + 'meta.json')).json(), G = m.geom;
    const body = await img(d + 'body.png'), head = await img(d + 'head.png');
    const F = G.feet, u = H_ / (F + 1.05); Object.assign(a, {m, G, F, u, seed, face: {}});
    for (const e of EXPR) for (const v of ['', '_t', '_b']) { const t = new THREE.Texture(await img(`${d}f_${e}${v}.png`)); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; t.anisotropy = 8; a.face[e + v] = t; }
    a.root = group(scene); a.tilt = group(a.root); a.rig = group(a.tilt); a.root.scale.setScalar(u);
    const tex = im => { const t = new THREE.Texture(im); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; t.anisotropy = 8; return t; };
    const toon = o => new THREE.MeshToonMaterial({gradientMap: grad, ...o});
    const emis = t => toon({map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: .07});
    // badan
    const pb = profile(body, m.body.w, m.body.h, m.body.w / 2, m.body.oy);
    const bg = loft(pb.rows, .74, m.body.w, m.body.h, m.body.w / 2, m.body.oy, F);
    { const u_ = bg.attributes.uv, mid = (a.G.bx || 0) / m.body.w + .5; for (let i = 0; i < u_.count; i++) u_.setX(i, mid + (u_.getX(i) - mid) * .86); }
    a.hipY = F - G.hips[1]; a.cx = G.bx || 0;
    a.torso = group(a.rig, 0, a.hipY, 0); const inner = group(a.torso, -a.cx, -a.hipY, 0);
    const bm = new THREE.Mesh(bg, [emis(tex(body)), mat(m.colors.sleeve)]); bm.castShadow = true; inner.add(bm, outline(bg, .07));
    // kepala
    const ph = profile(head, m.head_c, m.head_c, m.head_c / 2, m.head_c / 2);
    const hg = loft(ph.rows, .93, m.head_c, m.head_c, m.head_c / 2, m.head_c / 2, 0);
    const skin = ph.at(.1, .2);
    a.head = group(a.torso, 0, F - G.neck[1] - a.hipY, 0); const hh = group(a.head, -G.neck[0], G.neck[1], 0);
    const skinM = toon({color: skin, emissive: skin, emissiveIntensity: .07}); const hm = new THREE.Mesh(hg, [skinM, skinM]); hm.castShadow = true; hh.add(hm, outline(hg, .075)); a.headMesh = hm;
    const fg = hg.clone(); fg.clearGroups(); fg.setIndex(Array.from(hg.index.array).slice(0, hg.groups[0].count));
    const fp = fg.attributes.position; for (let i = 0; i < fp.count; i++) fp.setXYZ(i, fp.getX(i) * 1.012, fp.getY(i) * 1.012, fp.getZ(i) * 1.02 + .012);
    a.faceMat = new THREE.MeshBasicMaterial({map: a.face.smirk, transparent: true, depthWrite: false, color: '#ffffff'});
    a.faceMesh = new THREE.Mesh(fg, a.faceMat); a.faceMesh.renderOrder = 2; hh.add(a.faceMesh);
    a.headTop = hh; a.skin = skin;
    // tangan & kaki (bertulang, dibentuk ulang tiap frame)
    a.limbs = [0, 1, 2, 3].map(() => { const o = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({color: INK})); o.castShadow = true; o.frustumCulled = false; a.rig.add(o); return o; });
    a.hands = [0, 1].map(() => ball(.17, new THREE.MeshBasicMaterial({color: INK}), a.rig, 0, 0, 0));
    a.feet = [0, 1].map(() => ball(.22, new THREE.MeshBasicMaterial({color: INK}), a.rig, 0, 0, 0, 1.15, .6, 1.6));
    a.joints = Array.from({length: 8}, (_, i) => ball(i < 4 ? .092 : .112, new THREE.MeshBasicMaterial({color: INK}), a.rig, 0, 0, 0));
    return a;
  }
  limb(i, p0, p1, p2, r) {
    const d = p2.clone().sub(p0).normalize(), k = Math.min(p0.distanceTo(p1), p1.distanceTo(p2)) * .25;
    const c = new THREE.CurvePath();
    c.add(new THREE.CubicBezierCurve3(p0, p0.clone().lerp(p1, .4), p1.clone().addScaledVector(d, -k), p1));
    c.add(new THREE.CubicBezierCurve3(p1, p1.clone().addScaledVector(d, k), p2.clone().lerp(p1, .4), p2));
    this.limbs[i].geometry.dispose(); this.limbs[i].geometry = new THREE.TubeGeometry(c, 20, r, 8, false);
  }
  apply(s, t) {
    const G = this.G, F = this.F, ph = this.seed * 1.7;
    this.root.position.set(s.x, s.y, s.z); this.root.rotation.y = s.yaw;
    this.tilt.position.set(0, Math.abs(s.lie), 0); this.tilt.rotation.z = -s.lie * Math.PI / 2;
    const breathe = Math.sin(t * 2.6 + ph), hipY = this.hipY - s.crouch + s.hop;
    this.torso.position.set(s.sway, hipY, 0); this.torso.rotation.set(s.lean, s.twist, s.side + .015 * Math.sin(t * 1.7 + ph));
    this.torso.scale.set(1 - .008 * breathe, 1 + .016 * breathe + s.squash, 1);
    this.head.rotation.set(s.hp + .025 * Math.sin(t * 2.1 + ph), s.hy + .05 * Math.sin(t * .9 + ph), s.hr + .03 * Math.sin(t * 1.4 + ph));
    this.root.updateMatrixWorld(true);
    const toRig = v => this.rig.worldToLocal(this.torso.localToWorld(v));
    const knees = [];
    [[G.hipL, s.fl, -1], [G.hipR, s.fr, 1]].forEach(([hp, f, sg], i) => {
      const p0 = toRig(V(hp[0] - this.cx, .12, 0));
      const tg = V(sg * .44 + f[0], .13 + f[1], f[2]);
      const [kn, ft] = ik(p0, tg, 1.17, 1.12, V(sg * .3, 0, 1));
      knees.push(kn); this.limb(2 + i, p0, kn, ft, .112);
      this.joints[4 + i * 2].position.copy(p0); this.joints[5 + i * 2].position.copy(kn);
      this.feet[i].position.set(ft.x, ft.y - .01, ft.z + .16);
    });
    [[G.shL, s.hl, -1, s.tl, s.wl, s.bl, s.bwl, s.kl], [G.shR, s.hr_, 1, s.tr, s.wr, s.br, s.bwr, s.kr]].forEach(([sh, h, sg, world, w, body_, bw, knee], i) => {
      const base = V(sg * (G.bw * .97 - .03), (F - sh[1]) - this.hipY, 0);   // bahu tepat di sisi badan
      const p0 = toRig(base.clone().add(V(sg * .08, 0, 0)));
      const local = base.clone().add(V(h[0], h[1], h[2]));
      if (Math.abs(local.x) < G.bw + .3 && local.z < .95 && local.y > -.1 && local.y < 1.9) local.z = .95;   // jangan tembus badan
      const tg = toRig(local);
      if (bw > 0) tg.lerp(toRig(V(...body_)), bw);
      if (knee > 0) tg.lerp(knees[i].clone().add(V(0, .05, .14)), knee);
      let max = 1.15; if (w > 0 && world) { tg.lerp(this.rig.worldToLocal(world.clone()), w); max = 1.6; }
      const [el, hd] = ik(p0, tg, .84, .8, V(sg, -.3, -.12), max);
      this.limb(i, p0, el, hd, .092); this.hands[i].position.copy(hd);
      this.joints[i * 2].position.copy(p0); this.joints[i * 2 + 1].position.copy(el);
    });
    let e = s.face, v = '';
    const blink = ((t * 24 + this.seed * 29) % (60 + this.seed % 4 * 11)) < 3;
    if (s.talk) v = s.talk > 1 ? '_t' : ''; else if (blink && !['laugh', 'grin'].includes(e)) v = '_b';
    this.faceMat.map = this.face[e + v]; this.faceMat.color.copy(FACE_TINT);
    this.root.updateMatrixWorld(true);
  }
  hand(i) { return this.hands[i].getWorldPosition(V(0, 0, 0)); }
}
const FACE_TINT = new THREE.Color('#ffffff');

// ---------------------------------------------------------------- pose & lintasan
const BASE = {face: 'smirk', lean: 0, side: 0, twist: 0, sway: 0, crouch: 0, hop: 0, squash: 0, lie: 0, hp: 0, hy: 0, hr: 0,
  hl: [-.35, -1.45, .15], hr_: [.35, -1.45, .15], fl: [0, 0, 0], fr: [0, 0, 0], bl: [-.3, .6, .9], br: [.3, .6, .9], bwl: 0, bwr: 0, kl: 0, kr: 0};
const P = o => ({...BASE, ...o});
function mix(a, b, k) {
  const r = {};
  for (const key in b) r[key] = typeof b[key] === 'number' ? lerp(a[key], b[key], k) : Array.isArray(b[key]) ? b[key].map((v, i) => lerp(a[key][i], v, k)) : (k > .35 ? b[key] : a[key]);
  return r;
}
function poseAt(keys, t) {   // [mulai, pose, lama_transisi]
  let i = 0; while (i < keys.length - 1 && t >= keys[i + 1][0]) i++;
  const [t0, p, d = .28] = keys[i]; if (!i) return {...p};
  const k = seg(t, t0, t0 + d), over = k < 1 ? Math.sin(k * Math.PI) * .12 : 0;
  return mix(keys[i - 1][1], p, clamp(ease(k) + over, 0, 1.12));
}
function pathAt(keys, t) {   // [t, x, z, yaw, y]
  let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1], k = seg(t, a[0], b[0]), e = ease(k);
  return {x: lerp(a[1], b[1], e), z: lerp(a[2], b[2], e), yaw: lerp(a[3], b[3], ease(clamp(k * 2.5))), y: lerp(a[4] || 0, b[4] || 0, e)};
}


function instanced(geo, material, n, place, cast = false) {
  const m = new THREE.InstancedMesh(geo, material, n), d = new THREE.Object3D(); m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false;
  for (let i = 0; i < n; i++) { place(d, i, m); d.updateMatrix(); m.setMatrixAt(i, d.matrix); }
  scene.add(m); return m;
}
function tuftGeo(blades, h, spread, w) {
  const v = [], c = [];
  for (let b = 0; b < blades; b++) { const a = b * 2.4, r = spread * (b % 3) / 2, x = Math.cos(a) * r, z = Math.sin(a) * r, hh = h * (.7 + .3 * rnd(b)), lx = Math.cos(a) * h * .35, lz = Math.sin(a) * h * .2;
    v.push(x - w, 0, z, x + w, 0, z, x + lx, hh, z + lz); c.push(.55, .55, .55, .55, .55, .55, 1.15, 1.15, 1.15); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(v.map((_, i) => [0, .8, .6][i % 3]), 3)); return g;
}
const leafMat = color => new THREE.MeshStandardMaterial({color, vertexColors: true, side: THREE.DoubleSide, roughness: .72, envMapIntensity: .5, emissive: color, emissiveIntensity: .1});
function frond(len, wid, color, parent) {   // daun melengkung
  const N = 14, v = [], c = [];
  const pt = (i, s) => { const k = i / N, w = wid * Math.sin(Math.PI * Math.min(.96, k * .92 + .04)) * (i % 2 ? 1 : .72); return [k * len, Math.sin(k * 2.4) * len * .28 - k * k * len * .3, s * w]; };
  for (let i = 0; i < N; i++) for (const s of [-1, 1]) { v.push(...pt(i, 0), ...pt(i + 1, 0), ...pt(i, s), ...pt(i, s), ...pt(i + 1, 0), ...pt(i + 1, s)); for (let j = 0; j < 6; j++) { const k = s > 0 ? 1.1 : .82; c.push(k, k, k); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals();
  return mesh(g, leafMat(color), parent);
}
const sway = [];
const sun = new THREE.DirectionalLight(), hemi = new THREE.HemisphereLight('#b8d8ff', '#7a5a34', 1), rim = new THREE.DirectionalLight('#bfe0ff', 1.0);
let post = null;
rim.position.set(6, 4, -8);
const U = {bulbs: [], lights: [], gondolas: []};
const glow = (hex, k = 2.4) => new THREE.MeshBasicMaterial({color: new THREE.Color(hex).multiplyScalar(k)});
const BULB = {};
function bulb(p, x, y, z, hex, r = .06) { const m = BULB[hex] || (BULB[hex] = glow(hex, 2.2)); const o = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), m); o.position.set(x, y, z); p.add(o); return o; }
const COL = ['#ffd24a', '#ff4a5a', '#4ad8ff', '#6aff7a', '#ff7ae0', '#fff2d0'];
function stripes(a, b, n = 12) { const t = canvasTex(256, 64, g => { for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? a : b; g.fillRect(i * 256 / n, 0, 256 / n + 1, 64); } }); t.wrapS = THREE.RepeatWrapping; return new THREE.MeshStandardMaterial({map: t, roughness: .8, side: THREE.DoubleSide}); }
function signTex(text, bg, fg, w = 1024, h = 256, size = 120) { return canvasTex(w, h, g => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = fg; g.lineWidth = 14; g.strokeRect(18, 18, w - 36, h - 36); g.fillStyle = fg; g.font = `900 ${size}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 6); }); }
function sign(p, tex_, w, h, x, y, z) { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({map: tex_, side: THREE.DoubleSide, color: '#e8e8e8'})); o.position.set(x, y, z); p.add(o); return o; }
function deco() { return U.deco || (U.deco = group(scene)); }
const CR = {tex: [], meta: null, cards: [], fw: [], beams: [], swing: null};
let SOFT = null;
const mix3 = (a, b, k) => V(...a).lerp(V(...b), ease(k) * .65 + k * .35);
function person(i, x, z, h = 1.62, o = {}) {
  const ph = h * 7.8 / 5.95, k = i % CR.tex.length, geo = new THREE.PlaneGeometry(ph * 6 / 7.8, ph);
  geo.translate(0, ph * (CR.meta.foot[k] - .5), 0);
  const m = new THREE.MeshBasicMaterial({map: CR.tex[k], alphaTest: .5, side: THREE.DoubleSide});
  const c = new THREE.Mesh(geo, m); (o.parent || scene).add(c); c.position.set(x, o.y || 0, z); if (o.flip) c.scale.x = -1;
  CR.cards.push({c, m, tint: o.tint || '#a890a8', sil: !!o.sil});
  if (!o.parent && !o.y) { const sh = new THREE.Mesh(new THREE.PlaneGeometry(h * .55, h * .35), new THREE.MeshBasicMaterial({map: SOFT, transparent: true, depthWrite: false})); sh.rotation.x = -Math.PI / 2; sh.position.set(x, .03, z); scene.add(sh); }
  return c;
}
function accessories() {
  const k = U.kab, a = U.abah;
  // Kabayan: ikat kepala batik + sarung diselempangkan
  const ik_ = group(k.headTop, k.G.neck[0] * 0, 0, 0);
  const band = mesh(new THREE.TorusGeometry(.9, .15, 10, 36), '#5a3418', ik_, 0, .66, 0); band.rotation.x = Math.PI / 2; band.scale.set(1.02, .98, 1.4);
  for (let i = 0; i < 18; i++) { const an = i / 18 * 6.283; ball(.05, '#e8c87a', ik_, Math.cos(an) * 1.05, .66, Math.sin(an) * 1.0); }
  const top = ball(.72, '#6a3e1c', ik_, 0, .8, -.04, 1.12, .48, 1.05); inkHull(top, .05);
  for (const [x, r] of [[.7, -.7], [.95, -1.2]]) { const c = mesh(new THREE.ConeGeometry(.18, .6, 8), '#5a3418', ik_, x, .98, -.45); c.rotation.z = r; }
  const sarungTex = canvasTex(128, 32, g => { g.fillStyle = '#2c6a5a'; g.fillRect(0, 0, 128, 32); g.fillStyle = '#d8c060'; for (let x = 0; x < 128; x += 16) g.fillRect(x, 0, 3, 32); g.fillStyle = '#a83c2c'; g.fillRect(0, 8, 128, 4); g.fillRect(0, 22, 128, 4); });
  sarungTex.wrapS = sarungTex.wrapT = THREE.RepeatWrapping; sarungTex.repeat.set(3, 1);
  const sm = new THREE.MeshToonMaterial({map: sarungTex, gradientMap: grad});
  const sar = mesh(new THREE.TorusGeometry(.54, .13, 10, 40), sm, k.torso, 0, .2, 0); sar.rotation.x = Math.PI / 2; sar.scale.set(1.04, .8, 1.25);   // sarung dililit di pinggang (tidak memotong lengan)
  // Abah: peci hitam + sarung di pinggang
  const pc = group(a.headTop, 0, .98, -.04); inkHull(cyl(.66, .76, .62, '#1c1a24', pc, 0, .08, 0, 28), .05); pc.scale.set(1.08, 1, 1); pc.rotation.z = -.05;
  const s2 = sarungTex.clone(); s2.repeat.set(5, 3); s2.needsUpdate = true;
  const low = mesh(new THREE.CylinderGeometry(.74, .9, 1.25, 26, 1, true), new THREE.MeshToonMaterial({map: s2, gradientMap: grad, side: THREE.DoubleSide, color: '#e8c0a0'}), a.torso, 0, -.45, 0); low.scale.z = .75; inkHull(low, .02);
}
function setPose(a, o, t = 1.3) { a.apply({...BASE, x: 0, y: 0, z: 0, yaw: 0, talk: 0, ...o}, t); }
function toLocal(a, o, w) { a.root.position.set(o.x, o.y, o.z); a.root.rotation.y = o.yaw; a.tilt.rotation.z = 0; a.tilt.position.set(0, 0, 0); a.root.updateMatrixWorld(true); return a.rig.worldToLocal(w.clone()); }
const sets = {}, sways = [];
const std = (color, o = {}) => new THREE.MeshStandardMaterial({color, roughness: .7, ...o});
function ground(g, color, r, y = 0, z = 0) { const m = mesh(new THREE.CircleGeometry(r, 64), color, g, 0, y, z, false); m.rotation.x = -Math.PI / 2; return m; }
function palm(g, x, z, h, lean = .5) { const top = V(x + lean, h, z); rod(V(x, 0, z), top, .15, '#9a7a50', g);
  for (let j = 0; j < 9; j++) { const a = j * .7; const m1 = top.clone().add(V(Math.cos(a), .35, Math.sin(a))), m2 = top.clone().add(V(Math.cos(a) * 2.1, -.45, Math.sin(a) * 2.1)); rod(top, m1, .08, '#3f8a34', g); rod(m1, m2, .06, '#4c9a38', g); foliage(g, m1.x, m1.y - .1, m1.z, .45, '#4c9a38', 14, j * 31 + Math.round(x)); }
  for (let j = 0; j < 4; j++) ball(.17, '#6a8a2a', g, top.x + Math.cos(j * 1.6) * .2, top.y - .2, top.z + Math.sin(j * 1.6) * .2); }
function house(g, x, z, ry, wall, roof, s = 1) { const h = group(g, x, 0, z); h.rotation.y = ry; h.scale.setScalar(s);
  for (const a of [-1.6, 1.6]) for (const b of [-1, 1]) cyl(.13, .15, .45, '#8a8276', h, a, .22, b);
  box(3.8, .18, 2.7, '#8a5c32', h, 0, .52, 0); box(3.5, 1.9, 2.3, wall, h, 0, 1.56, 0); for (let i = 0; i < 12; i++) box(.035, 1.9, .03, '#c09450', h, -1.65 + i * .3, 1.56, 1.16);
  box(.75, 1.4, .08, '#7a4a24', h, 0, 1.3, 1.18); for (const a of [-1.12, 1.12]) { box(.7, .7, .06, '#5a3a20', h, a, 1.72, 1.19); box(.56, .56, .08, '#3a7aa0', h, a, 1.72, 1.2); box(.05, .56, .1, wall, h, a, 1.72, 1.21); }
  const sh = new THREE.Shape(); sh.moveTo(-2.35, 0); sh.lineTo(2.35, 0); sh.lineTo(0, 1.5); sh.closePath(); mesh(new THREE.ExtrudeGeometry(sh, {depth: 3.1, bevelEnabled: false}), roof, h, 0, 2.5, -1.55);
  for (let i = 0; i < 3; i++) box(1.0, .16, .32, '#8a5c32', h, 0, .46 - i * .17, 1.5 + i * .28); }
function water(g, color, y, w, d, seg_, amp) { const geo = new THREE.PlaneGeometry(w, d, seg_, seg_); geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, surface(color, 'water', {roughness: .2, metalness: .15, envMapIntensity: .9})); m.position.y = y; m.receiveShadow = true; g.add(m); const base = geo.attributes.position.array.slice();
  return {m, amp, update(t) { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = base[i * 3], z = base[i * 3 + 2]; p.setY(i, this.amp * (Math.sin(x * .9 + t * 2) * .55 + Math.sin(z * 1.3 - t * 1.6) * .35 + Math.sin((x + z) * 2.3 + t * 3) * .18)); } p.needsUpdate = true; geo.computeVertexNormals(); }}; }
const mouth = (name, s, t) => { if (!LINES[name].some(([a, b]) => t >= a && t < b)) return; const e = ENV[Math.floor(t * 30 + 1e-6)] || 0; s.talk = e > .16 ? (Math.floor(t * 9.6) % 3 ? 2 : 1) : 1; s.hp = (s.hp || 0) + (e - .3) * .12; s.squash = (s.squash || 0) + e * .02; };
const walk = (t, o = {}) => ({fl: [0, .34 * Math.max(0, Math.sin(t * 9)), .36 * Math.cos(t * 9)], fr: [0, .34 * Math.max(0, -Math.sin(t * 9)), -.36 * Math.cos(t * 9)], hl: [-.4, -1.35, -.4 * Math.cos(t * 9)], hr_: [.4, -1.35, .4 * Math.cos(t * 9)], hop: .07 * Math.abs(Math.sin(t * 9)), ...o});
function setRod(o, a, b) { const d = b.clone().sub(a), L = d.length() || .001; o.position.copy(a).addScaledVector(d, .5); o.scale.set(1, L, 1); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.divideScalar(L)); }
// ================================================================ pengisi dunia: detail padat di semua lokasi
function scatter(g, geo, m, n, place, cast = false) { const im = instanced(geo, m, n, place, cast); g.add(im); return im; }
const tintMat = (kind = 'plain', o = {}) => surface('#ffffff', kind, o);
function paint(g, geo, m, n, cols, place, cast = false) { const c = new THREE.Color(); const im = scatter(g, geo, m, n, (d, i, mm) => { d.rotation.set(0, 0, 0); d.scale.set(1, 1, 1); place(d, i); mm.setColorAt(i, c.set(cols[Math.floor(rnd(i * 3.7 + 1) * cols.length)])); }, cast); return im; }
const spread = (i, x0, x1, z0, z1) => [x0 + rnd(i + .13) * (x1 - x0), z0 + rnd(i + 57.7) * (z1 - z0)];
function pebbles(g, n, box_, cols, s = .09, seed = 0) { paint(g, new THREE.DodecahedronGeometry(1, 0), tintMat('stone'), n, cols, (d, i) => { const [x, z] = spread(i + seed, ...box_); d.position.set(x, .015, z); const k = s * (.4 + rnd(i + seed + 3)); d.scale.set(k * 1.3, k * .45, k); d.rotation.y = rnd(i + 9) * 6; }); }
function litter(g, n, box_, cols, s = .09, seed = 0) { const geo = new THREE.CircleGeometry(1, 6); geo.rotateX(-Math.PI / 2); paint(g, geo, tintMat('leaf', {side: THREE.DoubleSide}), n, cols, (d, i) => { const [x, z] = spread(i + seed + 200, ...box_); d.position.set(x, .012 + rnd(i) * .004, z); d.scale.set(s * (1 + rnd(i + 2)), 1, s * .5); d.rotation.y = rnd(i + 4) * 6; }); }
function tufts(g, n, box_, color, h = .3, keep = null, seed = 0) { scatter(g, bladeGeo(6, h, .09, .014), leafMat(color), n, (d, i) => { let [x, z] = spread(i + seed + 400, ...box_); if (keep && keep(x, z)) x = x < 0 ? x - 4.5 : x + 4.5; d.position.set(x, 0, z); d.scale.setScalar(.6 + rnd(i + 5) * .8); d.rotation.set(0, rnd(i + 6) * 6, 0); }); }
function flowers(g, n, box_, keep = null, seed = 0) { const pos = i => { let [x, z] = spread(i + seed + 600, ...box_); if (keep && keep(x, z)) x = x < 0 ? x - 4 : x + 4; return [x, z, .14 + rnd(i + 8) * .16]; };
  scatter(g, new THREE.CylinderGeometry(.008, .012, 1, 5), mat('#4c8a34'), n, (d, i) => { const [x, z, h] = pos(i); d.position.set(x, h / 2, z); d.scale.set(1, h, 1); });
  paint(g, new THREE.IcosahedronGeometry(.05, 0), tintMat('plain'), n, ['#ff4a5a', '#ffd23c', '#ffffff', '#ff7ae0', '#ff8a2a', '#a86ae8'], (d, i) => { const [x, z, h] = pos(i); d.position.set(x, h + .02, z); d.scale.set(1.2, .7, 1.2); }); }
function tree(g, x, z, h, r, color = '#3f8a34', fruit = null, seed = 1) { rod(V(x, 0, z), V(x + .15, h * .65, z), r * .14, '#7a5230', g); for (const a of [-1, 1]) rod(V(x + .1, h * .45, z), V(x + a * r * .7, h * .8, z + a * .2), r * .06, '#7a5230', g);
  [[0, h, 0, 1], [-.75, h - .35, .1, .78], [.8, h - .25, -.1, .8], [.1, h + .55, -.2, .7]].forEach(([dx, y, dz, k], i) => foliage(g, x + dx * r, y, z + dz * r, r * k, i % 2 ? color : '#5aa83c', 46, seed + i * 17));
  if (fruit) for (let i = 0; i < 16; i++) ball(.09, fruit, g, x + (rnd(i + seed) - .5) * r * 2.1, h - .65 + rnd(i + 3) * .8, z + r * .55 + rnd(i + 5) * .4, 1, 1.25, 1); }
function banana(g, x, z, s = 1, seed = 1) { const p = group(g, x, 0, z); p.scale.setScalar(s); cyl(.09, .14, 1.5, '#8aaa4a', p, 0, .75, 0);
  for (let i = 0; i < 8; i++) { const a = group(p, 0, 1.35 + rnd(i + seed) * .25, 0); a.rotation.y = i * .8 + rnd(seed); const f = frond(1.2 + rnd(i) * .5, .28, i % 2 ? '#4ea038' : '#6ab83a', a); f.rotation.z = .35 + rnd(i + seed + 2) * .6; }
  ball(.14, '#e8c832', p, .1, 1.15, .18, 1, 1.7, 1); sways.push({o: p, a: .025, f: 1.3 + rnd(seed)}); }
function bush(g, x, z, r, color = '#3f8a34', bloom = null, seed = 3) { foliage(g, x, r * .65, z, r, color, 40, seed); if (bloom) for (let i = 0; i < 12; i++) ball(.055, bloom, g, x + (rnd(i + seed) - .5) * r * 1.7, r * (.4 + rnd(i + 2) * .9), z + r * .7 + rnd(i + 4) * .12); }
function pot(g, x, z, c, seed) { cyl(.19, .13, .3, '#b8603a', g, x, .15, z); cyl(.21, .21, .05, '#c8704a', g, x, .31, z); bush(g, x, z, .001, '#3f8a34', null, seed); foliage(g, x, .5, z, .22, '#4c9a38', 18, seed); for (let i = 0; i < 6; i++) ball(.05, c, g, x + (rnd(i + seed) - .5) * .32, .52 + rnd(i + 2) * .18, z + .18); }
function flagLine(g, a, b, n, sag, cols = ['#e8242c', '#ffffff']) { let prev = a; for (let i = 1; i <= n; i++) { const k = i / n, p = a.clone().lerp(b, k); p.y -= Math.sin(k * Math.PI) * sag; rod(prev, p, .008, '#e8e0d0', g).castShadow = false; const mid = prev.clone().add(p).multiplyScalar(.5);
    const fl = mesh(new THREE.ConeGeometry(.14, .34, 3), cols[i % cols.length], g, mid.x, mid.y - .19, mid.z); fl.rotation.x = Math.PI; fl.scale.z = .12; sways.push({o: fl, a: .13, f: 2 + rnd(i) * 1.5}); prev = p; } }
function lamps(g, a, b, n, sag) { let prev = a; for (let i = 1; i <= n; i++) { const k = i / n, p = a.clone().lerp(b, k); p.y -= Math.sin(k * Math.PI) * sag; rod(prev, p, .006, '#4a4040', g).castShadow = false; bulb(g, p.x, p.y - .07, p.z, COL[i % COL.length], .06); prev = p; } }
function crate(g, x, z, ry, s = 1) { const c = group(g, x, 0, z); c.rotation.y = ry; c.scale.setScalar(s); box(.55, .42, .45, '#a8743c', c, 0, .21, 0); for (const y of [.06, .36]) box(.59, .06, .49, '#8a5a2c', c, 0, y, 0); }
function basket(g, x, z, n, color) { cyl(.34, .24, .3, '#c9a04e', g, x, .15, z, 16); const r = mesh(new THREE.TorusGeometry(.34, .035, 8, 24), '#a8803c', g, x, .31, z); r.rotation.x = Math.PI / 2; for (let i = 0; i < n; i++) { const f = group(g, x + (rnd(i) - .5) * .35, .33 + rnd(i + 2) * .06, z + (rnd(i + 3) - .5) * .35); f.rotation.y = rnd(i) * 6; ball(.07, color, f, 0, 0, 0, 2, .6, .8); const tl = mesh(new THREE.ConeGeometry(.055, .1, 3), color, f, -.17, 0, 0); tl.rotation.z = -Math.PI / 2; } }
function hills(g, list, seed = 0) { const spots = [];
  for (const [x, z, r, h, c] of list) { const m = mesh(new THREE.SphereGeometry(1, 40, 20, 0, 6.29, 0, 1.571), c, g, x, -.4, z, false); m.scale.set(r, h, r * .6); for (let i = 0; i < 90; i++) { const a = rnd(i + x + seed) * 3.14, q = .25 + .72 * rnd(i + 5 + x); spots.push([x + Math.cos(a) * q * r, Math.sqrt(1 - q * q) * h - .5, z + Math.sin(a) * q * r * .6 + .1, .4 + rnd(i + 9) * .7]); } }
  paint(g, new THREE.ConeGeometry(.55, 1.5, 7), tintMat('leaf'), spots.length, ['#2f6a3a', '#3f7a3a', '#4a8a3a', '#2a5a44'], (d, i) => { const [x, y, z, s] = spots[i]; d.position.set(x, y + s * .6, z); d.scale.setScalar(s); }); }
function crowd(g, list) { for (const [i, x, z, h = 1.5, y = 0] of list) person(i, x, z, h, {parent: g, y, tint: '#f4ece8'}); }
function bigClouds(g, seed) { for (let i = 0; i < 7; i++) { const c = group(g, -52 + i * 17 + rnd(i + seed) * 8, 5 + rnd(i + seed + 1) * 9, -105 - rnd(i + seed + 2) * 20); for (let j = 0; j < 9; j++) ball(3.2 - Math.abs(j - 4) * .5 + rnd(j + i), mat('#ffffff', {emissive: '#a8b4c4'}), c, (j - 4) * 2.3, rnd(i * 9 + j) * 1.8, rnd(j) * 2, 1, .72, .6).castShadow = false; } }
const clear = (x, z) => Math.abs(x) < 3.3 && z > -2.4;


// ================================================================ dunia kampung malam
let ENV = [];
const LINES = {rt: [[7.3, 11.2], [54.5, 57.05], [65.2, 70.6]], kab: [[11.7, 16.0], [30.0, 31.9], [57.55, 60.6], [61.65, 64.55], [76.5, 79.3]], mal: [[74.85, 75.6]]};
const POS = V(1.95, 0, -1.15), KENT = V(.72, 1.5, -.28), BAMBU = V(-3.0, 0, -3.0), KANDANG = V(40, 0, -.9);
const flat = () => { const g = new THREE.CircleGeometry(1, 16); g.rotateX(-Math.PI / 2); return g; };
const lit = [];   // lampu titik hangat
function plight(x, y, z, int, col = '#ffa040', dist = 9) { const l = new THREE.PointLight(col, int, dist, 1.6); l.position.set(x, y, z); scene.add(l); lit.push({l, int}); return l; }
function halo(p, x, y, z, s, col = '255,180,80', op = .6) { const t = canvasTex(128, 128, g => { const r = g.createRadialGradient(64, 64, 4, 64, 64, 63); r.addColorStop(0, `rgba(${col},1)`); r.addColorStop(.35, `rgba(${col},.35)`); r.addColorStop(1, `rgba(${col},0)`); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
  const o = new THREE.Sprite(new THREE.SpriteMaterial({map: t, transparent: true, depthWrite: false, opacity: op, blending: THREE.AdditiveBlending, fog: false})); o.position.set(x, y, z); o.scale.setScalar(s); p.add(o); return o; }
const flames = [];
function flame(p, x, y, z, s = 1) { const f = group(p, x, y, z); f.scale.setScalar(s); const a = mesh(new THREE.ConeGeometry(.085, .28, 10), glow('#ff6a10', 1.25), f, 0, .14, 0, false); mesh(new THREE.ConeGeometry(.045, .17, 8), glow('#ffc830', 1.6), f, 0, .09, .03, false); halo(f, 0, .14, 0, .9, '255,140,40', .5); flames.push(f); return f; }
function obor(g, x, z, h = 1.55) { rod(V(x, 0, z), V(x, h, z), .045, '#c9a04e', g); for (let i = 1; i < 4; i++) cyl(.055, .055, .03, '#8a6a30', g, x, h * i / 4, z); cyl(.075, .055, .12, '#5a4030', g, x, h + .02, z); flame(g, x, h + .07, z); }
function lantern(p, x, y, z) { cyl(.09, .11, .06, '#6a6a72', p, x, y - .14, z); const gl = mesh(new THREE.CylinderGeometry(.075, .085, .2, 12), glow('#ffc860', 1.9), p, x, y, z, false); cyl(.05, .1, .09, '#6a6a72', p, x, y + .15, z); const h = mesh(new THREE.TorusGeometry(.09, .01, 6, 16), '#6a6a72', p, x, y + .24, z); halo(p, x, y, z, 1.3, '255,170,70', .55); return gl; }
function houseLit(g, x, z, ry, wall, roof, s = 1) { house(g, x, z, ry, wall, roof, s); const h = group(g, x, 0, z); h.rotation.y = ry; h.scale.setScalar(s);
  for (const a of [-1.12, 1.12]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(.54, .54), glow('#ffb840', 1.5)); w.position.set(a, 1.72, 1.245); h.add(w); box(.05, .56, .02, '#5a3a20', h, a, 1.72, 1.26); box(.56, .05, .02, '#5a3a20', h, a, 1.72, 1.26); halo(h, a, 1.72, 1.35, 1.6, '255,160,60', .4); }
  lantern(h, .65, 2.05, 1.3); }
function chicken(p, body = '#c8682a', tail = '#3a2418') { const c = group(p); ball(.16, body, c, 0, .24, 0, .9, .95, 1.2); const h = group(c, 0, .34, .15); ball(.08, body, h, 0, .07, .02); const bk = mesh(new THREE.ConeGeometry(.03, .08, 8), '#ffb020', h, 0, .065, .11); bk.rotation.x = Math.PI / 2;
  for (const [y, z, r] of [[.155, .02, .035], [.15, -.025, .03], [.14, .065, .028]]) ball(r, '#e8242c', h, 0, y, z); ball(.022, '#e8242c', h, 0, .02, .085); for (const sg of [-1, 1]) { ball(.015, '#14121c', h, sg * .065, .09, .065); ball(.1, body, c, sg * .12, .26, -.02, .35, .7, 1.2); rod(V(sg * .06, .12, 0), V(sg * .06, 0, .02), .014, '#ffb020', c); }
  for (let i = -2; i <= 2; i++) { const f = ball(.11, i % 2 ? tail : '#1f5a4a', c, i * .035, .36, -.2, .22, 1.2, .45); f.rotation.x = -.8; f.rotation.z = -i * .18; } return {g: c, h}; }
function kandang(g) { const k = group(g, KANDANG.x, 0, KANDANG.z); k.rotation.y = .35; for (const x of [-.75, .75]) for (const z of [-.45, .45]) rod(V(x, 0, z), V(x, 1.12, z), .04, '#c9a04e', k); box(1.62, .07, 1.0, '#8a5c32', k, 0, .22, 0);
  for (let i = 0; i <= 12; i++) rod(V(-.75 + i * .125, .25, -.45), V(-.75 + i * .125, 1.05, -.45), .018, '#a8803c', k); for (const x of [-.75, .75]) for (let i = 1; i < 6; i++) rod(V(x, .25, -.45 + i * .15), V(x, 1.05, -.45 + i * .15), .018, '#a8803c', k);
  rod(V(-.75, 1.05, .45), V(.75, 1.05, .45), .028, '#8a5c32', k); for (const sg of [-1, 1]) { const r = box(1.85, .08, .75, '#8a6a34', k, 0, 1.25, sg * .31); r.rotation.x = sg * .42; }
  for (let i = 0; i < 70; i++) rod(V(-.7 + rnd(i) * 1.4, .27, -.4 + rnd(i + 1) * .8), V(-.7 + rnd(i + 2) * 1.4, .3, -.4 + rnd(i + 3) * .8), .01, '#e8c84a', k);
  U.hens = [[-.45, .25, '#c8682a'], [.05, .05, '#f4ece0'], [.48, .28, '#8a3a22']].map(([x, z, c], i) => { const h = chicken(k, c); h.g.position.set(x, .25, z); h.g.rotation.y = (i - 1) * -.5; h.g.scale.setScalar(1.25); return h; });
  U.feathers = Array.from({length: 30}, (_, i) => { const f = ball(.035, i % 2 ? '#ffffff' : '#c8884a', scene, 0, 0, 0, 1.6, .18, .7); f.visible = false; f.castShadow = false; return f; }); }
function posRonda(g) { const s = group(g, POS.x, 0, POS.z); for (const x of [-1.2, 1.2]) for (const z of [-.72, .82]) rod(V(x, 0, z), V(x, 2.72, z), .075, '#8a5c32', s);
  box(2.62, .12, 1.7, '#a8743c', s, 0, .62, .03); for (let i = 0; i < 16; i++) box(.13, .045, 1.7, i % 2 ? '#c9a04e' : '#b8904a', s, -1.22 + i * .163, .7, .03);
  for (let i = 0; i < 17; i++) box(.15, 1.55, .05, i % 2 ? '#b8743c' : '#a8682f', s, -1.2 + i * .15, 1.45, -.74); box(2.5, .1, .1, '#6a4424', s, 0, 2.24, -.7);
  for (const x of [-1.2, 1.2]) for (const y of [.95, 1.25]) rod(V(x, y, -.72), V(x, y, .1), .035, '#c9a04e', s);
  const rf = group(s, 0, 2.72, .05); for (const sg of [-1, 1]) { const p = box(3.15, .1, 1.35, '#b8482e', rf, 0, .3, sg * .56); p.rotation.x = sg * .48; } rod(V(-1.6, .62, 0), V(1.6, .62, 0), .08, '#6a3424', rf);
  sign(s, signTex('POS RONDA', '#f4e8c0', '#2a5a3a', 1024, 256, 150), 1.55, .39, .05, 2.55, 1.0);
  U.posLamp = lantern(s, -.35, 2.08, .72); rod(V(-.35, 2.32, .72), V(-.35, 2.7, .72), .008, '#4a4040', s);
  // papan jadwal, jam, gambar, sarung digantung
  sign(s, canvasTex(256, 320, c => { c.fillStyle = '#f4ecd8'; c.fillRect(0, 0, 256, 320); c.fillStyle = '#c8382c'; c.fillRect(0, 0, 256, 60); c.fillStyle = '#fff'; c.font = '900 36px sans-serif'; c.textAlign = 'center'; c.fillText('JADWAL', 128, 44); c.strokeStyle = '#3a3050'; c.lineWidth = 5; for (let i = 0; i < 7; i++) { c.beginPath(); c.moveTo(24, 90 + i * 32); c.lineTo(160 + rnd(i) * 70, 90 + i * 32); c.stroke(); } }), .46, .58, .65, 1.6, -.68);
  { const j = group(s, -.6, 1.75, -.68); const d = mesh(new THREE.CylinderGeometry(.21, .21, .05, 28), '#f4f0e4', j); d.rotation.x = Math.PI / 2; mesh(new THREE.TorusGeometry(.21, .025, 8, 32), '#8a3a2a', j, 0, 0, .03); box(.02, .14, .02, '#1c1a24', j, 0, .06, .04); box(.11, .02, .02, '#1c1a24', j, .05, 0, .04); }
  // meja kecil: termos, gelas, pisang goreng
  box(.55, .05, .42, '#6a4424', s, .55, 1.0, .25); for (const x of [.33, .77]) for (const z of [.09, .41]) rod(V(x, .72, z), V(x, 1.0, z), .022, '#6a4424', s);
  cyl(.1, .1, .32, '#d8383c', s, .68, 1.19, .2); cyl(.065, .085, .07, '#e8e8f0', s, .68, 1.39, .2); cyl(.045, .038, .1, '#f4f4ff', s, .42, 1.08, .3); cyl(.13, .1, .03, '#f4f0e4', s, .52, 1.04, .12);
  for (let i = 0; i < 6; i++) { const b = ball(.04, '#e8a020', s, .47 + rnd(i) * .12, 1.08 + rnd(i + 2) * .04, .08 + rnd(i + 3) * .1, 2.1, .8, .9); b.rotation.y = rnd(i) * 3; }
  { const st = group(s, -.85, .76, -.2); box(.5, .14, .35, '#3a7ac8', st, 0, 0, 0); box(.46, .09, .3, '#f4f0e4', st, 0, .11, 0); }
  // kentongan di tiang depan
  { rod(V(POS.x - 1.2, 2.05, KENT.z), V(KENT.x, 2.05, KENT.z), .035, '#6a4424', g); const kg = U.kent = group(g, KENT.x, 2.05, KENT.z); rod(V(0, 0, 0), V(0, -.28, 0), .012, '#c8b080', kg);
    const b = cyl(.14, .13, .68, '#b8842c', kg, 0, -.62, 0, 18); inkHull(b, .018); for (const y of [-.32, -.9]) cyl(.155, .155, .06, '#7a4a1c', kg, 0, y, 0, 18); box(.055, .38, .04, '#2a160a', kg, 0, -.62, .135); ball(.09, '#8a5a24', kg, 0, -.99, 0); } }
function bambu(g) { U.bambu = group(g, BAMBU.x, 0, BAMBU.z); for (let i = 0; i < 46; i++) { const x = (rnd(i) - .5) * 3.2, z = (rnd(i + 1) - .5) * 1.7, h = 3.2 + rnd(i + 2) * 2.6, lx = (rnd(i + 3) - .5) * .7; const c = group(U.bambu, x, 0, z);
    const col = ['#6a9a3a', '#8aaa42', '#5a8a34', '#a8a848'][i % 4]; rod(V(0, 0, 0), V(lx, h, 0), .045 + rnd(i + 4) * .025, col, c); for (let j = 1; j < 9; j++) cyl(.08, .08, .035, '#c8c070', c, lx * j / 9, h * j / 9, 0, 8);
    for (let j = 0; j < 3; j++) foliage(c, lx * (.6 + j * .2) + (rnd(i + j) - .5) * .5, h * (.62 + j * .19), rnd(i + j + 7) * .3, .34, j % 2 ? '#4c9a40' : '#3a7a38', 12, i * 7 + j);
    sways.push({o: c, a: .012 + rnd(i) * .012, f: .8 + rnd(i + 5)}); } }
function sumur(g, x, z) { const s = group(g, x, 0, z); cyl(.55, .6, .62, '#9a9aa4', s, 0, .31, 0, 24); const r = mesh(new THREE.TorusGeometry(.55, .07, 10, 30), '#b8b0a8', s, 0, .63, 0); r.rotation.x = Math.PI / 2; const w = mesh(flat(), '#1a3a5a', s, 0, .58, 0, false); w.scale.setScalar(.5);
  for (const a of [-.6, .6]) rod(V(a, 0, 0), V(a, 1.75, 0), .05, '#6a4424', s); rod(V(-.7, 1.7, 0), V(.7, 1.7, 0), .045, '#6a4424', s); mesh(new THREE.TorusGeometry(.12, .035, 8, 20), '#8a8a92', s, 0, 1.56, 0); rod(V(.1, 1.56, 0), V(.1, .95, 0), .01, '#c8b080', s); cyl(.14, .11, .2, '#6a4a30', s, .1, .86, 0); }
function sepeda(g, x, z, ry) { const s = group(g, x, 0, z); s.rotation.y = ry; const c = '#2a3a4a'; for (const a of [-.55, .55]) { mesh(new THREE.TorusGeometry(.36, .035, 8, 32), '#1c1a24', s, a, .39, 0); for (let i = 0; i < 6; i++) { const an = i * .52; rod(V(a - Math.cos(an) * .34, .39 - Math.sin(an) * .34, 0), V(a + Math.cos(an) * .34, .39 + Math.sin(an) * .34, 0), .006, '#c8d0d8', s); } }
  for (const [a, b] of [[[-.55, .39], [-.2, .82]], [[-.2, .82], [.38, .8]], [[.38, .8], [-.05, .39]], [[-.05, .39], [-.2, .82]], [[-.05, .39], [-.55, .39]], [[.55, .39], [.34, .98]]]) rod(V(a[0], a[1], 0), V(b[0], b[1], 0), .025, c, s);
  box(.22, .06, .1, '#6a3a20', s, -.24, .9, 0); rod(V(.34, .98, -.22), V(.34, .98, .22), .022, '#c8d0d8', s); crate(s, -.6, 0, 0, .45); s.children[s.children.length - 1].position.y = .74; }
function jemuran(g) { for (const x of [-4.9, -3.0]) rod(V(x, 0, .9), V(x, 1.8, .9), .045, '#c9a04e', g); rod(V(-4.9, 1.72, .9), V(-3.0, 1.72, .9), .012, '#e8e0d0', g);
  [['#e8424a', .36, .5], ['#3a9ad8', .3, .66], ['#ffd23c', .4, .42], ['#6ac85a', .28, .56]].forEach(([c, w, h], i) => { const p = group(g, -4.65 + i * .45, 1.72, .9); box(w, h, .025, c, p, 0, -h / 2, 0); for (let k = 0; k < 2; k++) box(w, .035, .032, '#ffffff', p, 0, -h * (.4 + k * .3), 0); sways.push({o: p, a: .07, f: 1.4 + i * .3}); }); }
function ghostSheet() { const g = group(scene), prof = [[.001, 2.42], [.2, 2.38], [.36, 2.2], [.4, 1.95], [.34, 1.7], [.42, 1.45], [.54, 1.0], [.62, .55], [.74, .08]].map(([x, y]) => new THREE.Vector2(x, y));
  const geo = new THREE.LatheGeometry(prof.reverse(), 40), p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + .09 * Math.sin(a * 9) * clamp(1.6 - y); p.setXYZ(i, x * k, y + (y < .2 ? .09 * Math.sin(a * 11) : 0), z * k); } geo.computeVertexNormals();
  const body = mesh(geo, new THREE.MeshStandardMaterial({color: '#e8ecf4', emissive: '#8a9ac8', emissiveIntensity: .32, roughness: .9, side: THREE.DoubleSide}), g);
  const face = group(g, 0, 2.02, .37); for (const sg of [-1, 1]) { ball(.095, new THREE.MeshBasicMaterial({color: '#14101c'}), face, sg * .14, .04, 0, 1, 1.25, .4); ball(.035, glow('#ff5a20', 3), face, sg * .14, .03, .05); halo(face, sg * .14, .03, .07, .34, '255,90,30', .8); } ball(.085, new THREE.MeshBasicMaterial({color: '#14101c'}), face, 0, -.2, .02, .9, 1.4, .35);
  const arms = [-1, 1].map(sg => { const a = group(g, sg * .36, 1.55, .05); const c = mesh(new THREE.ConeGeometry(.17, .8, 14), body.material, a, sg * .36, 0, .05); c.rotation.z = sg * Math.PI / 2; ball(.09, body.material, a, sg * .76, 0, .05); return a; });
  U.ghost = {g, face, arms}; }
function karung() { const k = group(scene), prof = [[.001, 0], [.3, .03], [.36, .22], [.3, .46], [.13, .58], [.17, .7]].map(([x, y]) => new THREE.Vector2(x, y)); const b = mesh(new THREE.LatheGeometry(prof, 20), new THREE.MeshStandardMaterial({color: '#b89060', roughness: 1, side: THREE.DoubleSide}), k);
  const r = mesh(new THREE.TorusGeometry(.14, .025, 8, 20), '#6a4424', k, 0, .58, 0); r.rotation.x = Math.PI / 2; const h = chicken(k, '#f4ece0'); h.g.position.set(0, .42, .02); h.g.scale.setScalar(.95); U.karung = {g: k, hen: h}; }
function buildYard(g) {
  const X = 40, m = mesh(new THREE.PlaneGeometry(14, 12), '#8a6444', g, X, .004, 1, false); m.rotation.x = -Math.PI / 2;
  pebbles(g, 420, [X - 5, X + 5, -3.6, 5.5], ['#7a6a66', '#b8a498', '#5a4a48'], .055, 77); litter(g, 380, [X - 5, X + 5, -3.6, 5], ['#b8802a', '#8a5a1a', '#5a8a3a'], .075, 91);
  tufts(g, 700, [X - 8, X + 8, -4.6, 6], '#3f8a44', .27, (x, z) => Math.abs(x - X) < 2.2 && z > -1.8, 61); tufts(g, 120, [X - 3, X + 3, -1.8, 3.5], '#5a9a44', .13, (x, z) => Math.abs(x - X) < 1.2 && z > -1.5, 67); flowers(g, 90, [X - 6, X + 6, -3.5, 5], (x, z) => Math.abs(x - X) < 2.2 && z > -1.8, 71);
  house(g, X + 3.2, -5.2, -.4, '#8a9ac0', '#6a3a4a', 1.05); house(g, X - 4.4, -6.4, .45, '#a89068', '#4a3a6a', 1.05); house(g, X - 11, -10, .3, '#8ab0a8', '#7a3a2a'); house(g, X + 10, -11, -.3, '#c0a888', '#3a4a7a');
  for (const [x0, x1, z] of [[-6, 6, -3.0], [-6, -2.6, 2.4]]) { for (let x = x0; x <= x1; x += .28) rod(V(X + x, 0, z), V(X + x, .78 + rnd(x + z) * .14, z), .04, '#c9a04e', g); rod(V(X + x0, .5, z + .05), V(X + x1, .5, z + .05), .03, '#8a5c32', g); }
  for (const [x, z, sc, i] of [[-3.1, -2.2, 1.15, 11], [2.7, -2.3, 1.05, 12], [-4.6, .6, 1, 13], [4.4, .2, .9, 14], [-2.4, -4.4, 1.2, 15]]) banana(g, X + x, z, sc, i);
  for (const [x, z, h, l] of [[-6.5, -4, 5.6, .7], [6, -3.4, 5.4, -.6], [-2, -11, 6.4, .5], [3, -12, 6, -.5], [9, -7, 6.6, -.4], [-9, -7, 6, .6]]) palm(g, X + x, z, h, l);
  tree(g, X + 6.4, -6.5, 3.8, 1.8, '#2a6a38', null, 41); tree(g, X - 7.5, -8.5, 4, 1.8, '#2f6a3a', '#d8443c', 43);
  for (const [x, z, r] of [[-2.0, -1.9, .42], [2.1, -1.6, .46], [-3.4, 1.6, .5], [3.3, 2.0, .55], [1.2, -2.6, .5]]) bush(g, X + x, z, r, '#2a6a3a', null, Math.round(x * 7 + 80));
  sumur(g, X + 3.9, -.6); pot(g, X - 1.55, -.9, '#ff4a5a', 17); crate(g, X + 1.55, -1.2, .5, .7); basket(g, X - 1.7, .3, 0, '#8ab83a');
  obor(g, X + 1.7, -2.1, 1.5); plight(X + 1.5, 1.8, -1.3, 4.5, '#ff8a30', 7);
  for (let i = 0; i < 14; i++) palm(g, X - 20 + i * 3, -20 - rnd(i + 9) * 4, 4.5 + rnd(i + 3) * 3, i % 2 ? .6 : -.6);
  hills(g, [[X + 2, -44, 26, 12, '#20345e']], 9);
  U.fire2 = Array.from({length: 18}, (_, i) => { const o = new THREE.Mesh(new THREE.SphereGeometry(.018, 6, 4), glow('#d8ff60', 3)); scene.add(o); halo(o, 0, 0, 0, .17, '200,255,90', .8); return o; });
}
function buildWorld() {
  scene.add(sun, sun.target, hemi, rim);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, {left: -10, right: 10, top: 11, bottom: -9, near: 1, far: 60}); sun.shadow.bias = -.0003; sun.shadow.normalBias = .03;
  U.sky = new THREE.ShaderMaterial({side: THREE.BackSide, depthWrite: false, fog: false, uniforms: {top: {value: new THREE.Color('#0c1250')}, hor: {value: new THREE.Color('#5a4aa8')}},
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec3 d; uniform vec3 top,hor; void main(){ float y=max(d.y,0.); gl_FragColor=vec4(mix(hor,top,pow(clamp(y*2.4,0.,1.),.65)),1.);\n#include <colorspace_fragment>\n}'});
  U.skyM = new THREE.Mesh(new THREE.SphereGeometry(280, 32, 24), U.sky); scene.add(U.skyM);
  { const m = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({color: new THREE.Color('#e8f0ff').multiplyScalar(1.6), fog: false}), 650), d = new THREE.Object3D(); for (let i = 0; i < 650; i++) { const a = -1.57 + (rnd(i) - .5) * 3.6, e = .03 + rnd(i + 1) * .9; d.position.set(Math.cos(a) * Math.cos(e) * 240, Math.sin(e) * 240, Math.sin(a) * Math.cos(e) * 240); d.scale.setScalar(.14 + Math.pow(rnd(i + 2), 4) * .55); d.updateMatrix(); m.setMatrixAt(i, d.matrix); } m.frustumCulled = false; scene.add(m); }
  U.moon = group(scene, -17, 27, -120); { const mo = new THREE.Mesh(new THREE.SphereGeometry(5.2, 32, 24), new THREE.MeshBasicMaterial({color: new THREE.Color('#fff4c8').multiplyScalar(1.25), fog: false})); U.moon.add(mo); for (const [x, y, r] of [[-1.6, 1, 1.1], [1.5, -.6, .8], [.2, -2, .6], [1.1, 1.9, .5]]) { const c = new THREE.Mesh(new THREE.CircleGeometry(r, 20), new THREE.MeshBasicMaterial({color: '#e8d8a0', fog: false})); c.position.set(x, y, 5.25); U.moon.add(c); } halo(U.moon, 0, 0, -1, 34, '170,190,255', .55); }
  U.clouds = group(scene); for (let i = 0; i < 9; i++) { const c = group(U.clouds, -48 + i * 12, 15 + rnd(i) * 18, -100 - rnd(i + 2) * 20); c.scale.setScalar(.9 + rnd(i + 4)); for (let j = 0; j < 6; j++) { const b = ball(1.5 - Math.abs(j - 2.5) * .28, new THREE.MeshBasicMaterial({color: j % 2 ? '#3c3a80' : '#4a4690', fog: false}), c, (j - 2.5) * 1.3, rnd(i + j) * .6, 0, 1.2, .55, 1); b.castShadow = false; } }
  const g = group(scene); ground(g, '#3f6a3a', 90, -.06, -20);
  const pad = (w, d, c, x, y, z) => { const m = mesh(new THREE.PlaneGeometry(w, d), c, g, x, y, z, false); m.rotation.x = -Math.PI / 2; return m; };
  pad(9, 9, '#a8784c', 0, 0, 1.4); pad(2.6, 20, '#b08455', .3, .003, 8); pad(30, 1.7, '#8a6248', 0, .002, -3.9);
  for (let i = 0; i < 40; i++) { const s = mesh(flat(), i % 2 ? '#8a8a9a' : '#a09a98', g, -.1 + (i % 2) * .5 + (rnd(i) - .5) * .25, .014, 2.3 + i * .34, false); s.scale.set(.22 + rnd(i + 1) * .08, 1, .15); }
  pebbles(g, 520, [-4.4, 4.4, -2.2, 6.5], ['#8a7a70', '#c8b4a4', '#6a5a58', '#a8948a'], .055, 3); litter(g, 420, [-4.5, 4.5, -2.6, 6], ['#c8902a', '#a86a1a', '#6a9a3a', '#e8c84a'], .07, 3);
  tufts(g, 900, [-9, 9, -3.2, 7], '#4a9a44', .26, (x, z) => Math.abs(x) < 2.3 && z > -.8, 33); tufts(g, 120, [-3.5, 3.5, -2.4, 3.5], '#6aaa4a', .14, (x, z) => Math.abs(x) < 1.6 && z > -.5, 41); flowers(g, 170, [-6, 6, -2.6, 6], (x, z) => Math.abs(x) < 2.3 && z > -.8, 5);
  posRonda(g); buildYard(g); kandang(g); bambu(g); sumur(g, 3.9, .9); sepeda(g, 3.15, -2.9, -.4); jemuran(g); ghostSheet(); karung();
  obor(g, -3.6, .1, 1.7); obor(g, 3.75, -.55, 1.6); obor(g, -3.9, -1.7, 1.9); obor(g, 2.3, 3.6, 1.2); obor(g, -2.5, 3.9, 1.2);
  // rumah kampung, pagar, pohon
  houseLit(g, -6.9, -5.6, .55, '#e0bc7a', '#b8482c'); houseLit(g, .2, -8.2, 0, '#8ac8c0', '#2f6ab8'); houseLit(g, 6.4, -5.4, -.55, '#f4c8a0', '#8a3a70');
  houseLit(g, -10.5, -12, .3, '#f4d890', '#c8682a', 1.1); houseLit(g, 8.8, -12.5, -.3, '#ffffff', '#b8482c', 1.1);
  for (const [x0, x1, z] of [[-9, -4.6, -4.6], [3.6, 9, -3.6], [-3.6, -1.6, -5.0]]) { for (let x = x0; x <= x1; x += .3) rod(V(x, 0, z), V(x, .72 + rnd(x) * .12, z), .045, '#e8e0d0', g); rod(V(x0, .48, z + .05), V(x1, .48, z + .05), .03, '#a8803c', g); }
  for (const [x, z, h, l] of [[-8.6, -2.4, 5.4, .7], [7.8, -1.6, 5.2, -.7], [-4.2, -9.5, 6.4, .5], [4.2, -10.5, 6, -.5], [11.5, -8, 6.6, -.4], [-13, -7, 6, .6]]) palm(g, x, z, h, l);
  for (const [x, z, s, i] of [[-5.6, -.6, 1.05, 1], [-5.0, 2.6, .9, 2], [5.2, -1.4, 1.15, 3], [5.0, 2.8, .85, 4], [3.6, -5.2, 1.2, 5], [-4.0, -6.4, 1.1, 6], [6.8, 1.2, 1.2, 7]]) banana(g, x, z, s, i);
  tree(g, 5.6, -3.0, 3.4, 1.5, '#2f7a3a', '#d8443c', 29); tree(g, -8.0, -9.0, 4.2, 1.9, '#2a6a38', null, 19); tree(g, 9.6, -5.0, 4, 1.7, '#357a40', '#f0a824', 5);
  for (const [x, z, r, f] of [[-3.7, 1.9, .42, '#ff4a7a'], [3.5, 2.0, .45, '#ffd23c'], [3.55, -1.9, .5, '#ff7ae0'], [-1.3, -4.6, .5, '#ffffff'], [1.9, -4.8, .55, '#ff4a5a'], [-4.6, 4.4, .6, '#ffd23c'], [4.2, 5.0, .6, '#ff4a5a'], [-6.4, -3.2, .6, null]]) bush(g, x, z, r, '#2f7a3a', f, Math.round(x * 5 + 50));
  pot(g, 3.35, -.2, '#ff4a5a', 7); pot(g, -1.6, -1.9, '#ffd23c', 9); crate(g, -1.75, -1.3, .4, .75); basket(g, -3.1, 2.6, 0, '#8ab83a'); crate(g, 2.9, 1.5, -.3, .6);
  // tiang dan kabel lampu, umbul-umbul
  for (const x of [-5.4, 5.0]) rod(V(x, 0, -3.3), V(x, 4.2, -3.3), .08, '#6a4a30', g); lamps(g, V(-5.4, 4.1, -3.3), V(5.0, 4.1, -3.3), 26, .75); flagLine(g, V(-5.4, 3.3, -3.3), V(5.0, 3.3, -3.3), 30, .5, ['#e8242c', '#ffffff']);
  // warga latar, bukit, gunung
  for (let i = 0; i < 24; i++) palm(g, -34 + i * 3 + rnd(i) * 1.5, -24 - rnd(i + 1) * 5, 4.5 + rnd(i + 2) * 3, i % 2 ? .6 : -.6);
  for (let i = 0; i < 9; i++) houseLit(g, -25 + i * 6.2 + rnd(i) * 2, -30 - rnd(i + 1) * 3, (rnd(i + 2) - .5) * .8, ['#f4d890', '#8ad0d8', '#f4c8a0', '#ffffff'][i % 4], ['#c8482c', '#2f7ac8', '#c8682a', '#8a4a80'][(i + 1) % 4], 1.1);
  hills(g, [[-30, -52, 24, 12, '#27406a'], [4, -62, 30, 14, '#20345e'], [36, -52, 24, 11, '#2c4a70']], 5);
  mesh(new THREE.ConeGeometry(34, 30, 48), '#38428a', g, 24, 12, -108, false); mesh(new THREE.ConeGeometry(8, 7, 48), '#9aa8e0', g, 24, 23.6, -107.6, false); mesh(new THREE.ConeGeometry(30, 22, 48), '#414a94', g, -40, 8, -110, false);
  // kunang-kunang, kabut, burung hantu, kucing, kelelawar
  U.fire = Array.from({length: 46}, (_, i) => { const o = new THREE.Mesh(new THREE.SphereGeometry(.018, 6, 4), glow('#d8ff60', 3)); scene.add(o); halo(o, 0, 0, 0, .17, '200,255,90', .8); return o; });
  { const t = canvasTex(256, 64, c => { for (let i = 0; i < 26; i++) { const x = 30 + rnd(i) * 196, y = 26 + rnd(i + 1) * 14, r = 14 + rnd(i + 2) * 14, gr = c.createRadialGradient(x, y, 1, x, y, r); gr.addColorStop(0, 'rgba(170,185,255,.32)'); gr.addColorStop(1, 'rgba(170,185,255,0)'); c.fillStyle = gr; c.fillRect(x - r, y - r, r * 2, r * 2); } });
    U.mist = [[-3, .35, -2.1, 5], [2.5, .3, -4.4, 7], [-5, .5, -7, 10], [4, .6, -9, 11], [-2.6, .28, -1.0, 3.5]].map(([x, y, z, w]) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({map: t, transparent: true, depthWrite: false, opacity: .55})); s.position.set(x, y, z); s.scale.set(w, w * .24, 1); scene.add(s); return s; }); }
  { const o = U.owl = group(scene, -1.25, 3.05, -2.3); rod(V(-1.3, -.32, -.2), V(.45, -.25, 0), .06, '#5a3a20', o); ball(.2, '#8a6a4a', o, 0, 0, 0, .9, 1.2, .8); ball(.13, '#e8d0a8', o, 0, -.04, .09, .9, 1.2, .6); const h = U.owlH = group(o, 0, .28, 0); ball(.17, '#8a6a4a', h, 0, 0, 0, 1.1, .95, .9); for (const sg of [-1, 1]) { ball(.075, '#f4f0e0', h, sg * .075, .02, .13, 1, 1, .4); ball(.036, glow('#ffb020', 1.6), h, sg * .075, .02, .165); ball(.017, '#14121c', h, sg * .075, .02, .198); const e = mesh(new THREE.ConeGeometry(.05, .13, 8), '#6a4a30', h, sg * .12, .17, 0); e.rotation.z = -sg * .35; } const b = mesh(new THREE.ConeGeometry(.03, .08, 8), '#ffa020', h, 0, -.055, .16); b.rotation.x = Math.PI; }
  { const c = U.cat = group(scene, 3.9, .66, .9); ball(.17, '#e8922a', c, 0, .13, 0, 1, .85, 1.25); const h = group(c, 0, .3, .17); ball(.12, '#e8922a', h); for (const sg of [-1, 1]) { mesh(new THREE.ConeGeometry(.05, .1, 6), '#e8922a', h, sg * .07, .11, 0); ball(.022, glow('#8aff60', 1.6), h, sg * .045, .02, .105); } ball(.02, '#ff8a9a', h, 0, -.025, .12); c.scale.setScalar(1.2); U.catTail = group(c, 0, .12, -.2); rod(V(0, 0, 0), V(.05, .3, -.12), .04, '#d8801a', U.catTail); c.position.set(3.55, .66, .9); c.rotation.y = -.6; }
  U.bats = Array.from({length: 7}, () => { const b = group(scene); ball(.07, '#181430', b, 0, 0, 0, 1, 1, 1.4); const w = [-1, 1].map(sg => { const p = group(b); const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(sg * .34, .1); s.lineTo(sg * .3, -.05); s.lineTo(sg * .2, -.02); s.lineTo(sg * .12, -.09); s.closePath(); mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({color: '#181430', side: THREE.DoubleSide}), p); return p; }); return {b, w}; });
  plight(POS.x - .35, 2.0, POS.z + 1.0, 5.8, '#ffa850', 8); plight(-3.3, 2.0, .5, 6, '#ff8a30', 8); plight(3.6, 1.9, -.3, 6, '#ff8a30', 8); U.key = plight(.2, 2.8, 4.6, 5.5, '#ffd0a0', 12);
  U.torchL = plight(-1.6, 2.4, 1.6, 0, '#ff9030', 9); U.ghostL = plight(-1.5, 1.8, -.8, 0, '#8ab0ff', 7);
}
function sil(on) { const c = U.mal, S = U.sil; if (S.on === on) return; S.on = on; c.root.traverse(o => { if (!o.isMesh || o === c.faceMesh) return; for (let p = o; p; p = p.parent) if (p === S.eyes) return; o.userData.orig = o.userData.orig || o.material; o.material = on ? S.sm2 : o.userData.orig; }); c.faceMesh.visible = !on; S.eyes.visible = on; }
function updateCrowd(cam, t) {
  const w = V(0, 0, 0), q = new THREE.Quaternion();
  for (const {c, m, tint} of CR.cards) { if (!c.visible) continue; if (c.userData.y0 === undefined) c.userData.y0 = c.position.y; c.position.y = c.userData.y0 + .04 * Math.max(0, Math.sin(t * 5 + c.id % 17)); c.getWorldPosition(w); c.parent.getWorldQuaternion(q); c.rotation.set(0, Math.atan2(cam.x - w.x, cam.z - w.z), 0); c.quaternion.premultiply(q.invert()); m.color.set(tint); }
}
// ================================================================ animasi
const run = (t, o = {}) => ({fl: [0, .55 * Math.max(0, Math.sin(t * 15)), .5 * Math.cos(t * 15)], fr: [0, .55 * Math.max(0, -Math.sin(t * 15)), -.5 * Math.cos(t * 15)], hl: [-.6, -.7, -.7 * Math.cos(t * 15)], hr_: [.6, -.7, .7 * Math.cos(t * 15)], hop: .13 * Math.abs(Math.sin(t * 15)), lean: .18, ...o});
const sitP = (o = {}) => ({crouch: .55, fl: [-.05, .12, .75], fr: [.05, .12, .75], ...o});
window.renderAt = t => {
  const k = U.kab, a = U.abah, m = U.mal, em = U.em, it = U.it;
  for (const o of [U.q, U.bang, U.angry, ...U.stars, ...U.drops, U.stick, U.glass, U.hood, U.ropes, U.dust, U.torchA, U.torchB, U.boo]) o.visible = false;
  const hw = c => c.head.getWorldPosition(V(0, 0, 0));
  const pop = (o, a_, b_, pos, sz) => { if (t < a_ || t >= b_) return; o.visible = true; const g = seg(t, a_, a_ + .2), s_ = sz * (ease(g) + Math.sin(g * 3.14) * .4); o.position.copy(pos); o.scale.set(s_, s_, 1); };
  const spark = (c, n, r, sz) => U.stars.slice(0, n).forEach((o, i) => { const an = i / n * 6.283 + t * 2.6; o.visible = true; o.position.set(c.x + Math.cos(an) * r, c.y + Math.sin(an) * r * .3, c.z + Math.sin(an) * .3); o.scale.setScalar(Math.max(.001, sz * (.6 + .4 * Math.abs(Math.sin(t * 5 + i))))); });
  const sweat = c => { const h = hw(c); U.drops.forEach((o, i) => { const age = (t * 1.6 + i / 4) % 1, sg = i % 2 ? 1 : -1; o.visible = true; o.position.set(h.x + sg * (.34 + age * .25), h.y + .22 - age * age * .5, h.z + .34); }); };
  let cam, look, fov = 45;
  const shot = (t0, t1, p0, l0, p1, l1, f = 45) => { const u = seg(t, t0, t1); cam = mix3(p0, p1, u); look = mix3(l0, l1, u); fov = f; };
  const deep = seg(t, 16.2, 17.4), scary = seg(t, 22.9, 25) * (1 - seg(t, 45.6, 46.6));
  U.sky.uniforms.top.value.set('#14206a').lerp(new THREE.Color('#080c3c'), deep).lerp(new THREE.Color('#0a0430'), scary);
  U.sky.uniforms.hor.value.set('#8a5ab0').lerp(new THREE.Color('#4a4ab0'), deep).lerp(new THREE.Color('#2a6a90'), scary);
  sun.color.set('#a8c0ff').lerp(new THREE.Color('#88b0e8'), scary); sun.intensity = 2.3 - scary * .5;
  hemi.color.set('#8090ff'); hemi.groundColor.set('#6a4038'); hemi.intensity = 1.25 - scary * .2; rim.color.set('#70a0ff'); rim.intensity = 1.5; scene.environmentIntensity = 1.0;
  FACE_TINT.set('#cabcbc').lerp(new THREE.Color('#bcc6de'), scary * .7);
  const flash = t < 4.5;
  if (flash) { U.sky.uniforms.top.value.set('#05081e'); U.sky.uniforms.hor.value.set('#2a3c6a'); sun.intensity = 1.9; hemi.intensity = .8; rim.intensity = 2.4; FACE_TINT.set('#9098b8'); }
  U.moon.position.x = flash ? 26 : -17;
  lit.forEach(({l, int}, i) => l.intensity = int * (.92 + .08 * Math.sin(t * 13 + i * 2) + .05 * Math.sin(t * 29 + i)));
  flames.forEach((f, i) => { f.scale.y = f.scale.x * (1 + .22 * Math.sin(t * 17 + i * 2.1) + .1 * Math.sin(t * 31 + i)); f.rotation.z = .1 * Math.sin(t * 9 + i); });
  U.clouds.position.x = t * .14 - 6; sways.forEach((s, i) => s.o.rotation.z = s.a * Math.sin(t * s.f + i));
  U.bambu.children.forEach((c, i) => { const sh = (t >= 22.9 && t < 26.2) ? (1 - seg(t, 25.4, 26.2)) : 0; c.rotation.z += sh * .09 * Math.sin(t * 27 + i * 1.7); });
  U.fire.forEach((f, i) => f.position.set(-5 + rnd(i) * 10 + .5 * Math.sin(t * .6 + i * 2), .35 + rnd(i + 1) * 2.4 + .25 * Math.sin(t * 1.1 + i), -3.5 + rnd(i + 2) * 5.5 + .4 * Math.cos(t * .7 + i)));
  U.mist.forEach((s, i) => s.position.x += 0 * i);
  U.owlH.rotation.y = .7 * Math.sin(t * .9) * (t < 22.9 ? 1 : .2); U.catTail.rotation.z = .35 * Math.sin(t * 2.2);
  U.bats.forEach((o, i) => { const u = (t * (.09 + rnd(i) * .04) + rnd(i + 3)) % 1; o.b.position.set((i % 2 ? 1 : -1) * (11 - u * 22), 5.2 + rnd(i + 1) * 3 + .4 * Math.sin(t * 3 + i), -9 - rnd(i + 2) * 6); o.w.forEach((w, j) => w.rotation.z = (j ? 1 : -1) * .7 * Math.sin(t * 18 + i)); });
  // ayam hilang satu per satu
  const gone = [3.0, 3.45, 3.9];
  U.hens.forEach((h, i) => { h.g.visible = t < gone[i];
    if (t >= 2.7 && t < gone[i]) h.g.position.y = .25 + .06 * Math.abs(Math.sin(t * 17 + i)); else h.g.position.y = .25; h.h.rotation.x = Math.max(0, Math.sin(t * 3 + i * 2)) * .8; });
  U.feathers.forEach((f, i) => { const j = Math.floor(i / 10), age = t - gone[j]; f.visible = age >= 0 && age < 1.1 && t < 4.5; if (f.visible) { const p = U.hens[j].g.getWorldPosition(V(0, 0, 0)); const an = rnd(i) * 6.28; f.position.set(p.x + Math.cos(an) * age * .6, p.y + .3 + rnd(i + 2) * age * .8 - age * age * .5, p.z + Math.sin(an) * age * .4 + .1); f.rotation.set(t * 5 + i, t * 3, i); } });
  const stage = t => {
    U.ghost.g.visible = false; U.karung.g.visible = false; U.torchL.intensity = 0; U.ghostL.intensity = 0; U.boo.visible = false; U.boo.intensity = 0;
  const A = {x: -4, z: -1, yaw: 0, face: 'smirk'}, K = {x: .7, z: 1.0, yaw: -.45, face: 'smirk'}, M = {x: -9, z: -9, yaw: 0, face: 'sly'}, E1 = {x: -1.62, z: -.15, yaw: .6, face: 'shock'}, I1 = {x: 1.6, z: 0, yaw: -.6, face: 'shock'};
  a.root.visible = m.root.visible = em.root.visible = it.root.visible = false; let kv = true;
  const G = U.ghost.g; G.visible = false; let pile = false; U.karung.g.visible = false; U.torchL.intensity = 0; U.ghostL.intensity = 0;
  if (t < 4.5) {   // kilas balik: maling mengendap-endap
    m.root.visible = t >= 1.45; const u = ease(seg(t, 1.45, 2.75)), go = seg(t, 3.95, 4.5), sn = t * 9.5;
    const tip = {fl: [0, .5 * Math.max(0, Math.sin(sn)), .42 * Math.cos(sn)], fr: [0, .5 * Math.max(0, -Math.sin(sn)), -.42 * Math.cos(sn)], crouch: .55, lean: .26, hl: [-.55, -.45 + .12 * Math.sin(sn), 1.0], hr_: [.55, -.45 - .12 * Math.sin(sn), 1.0], hop: .06 * Math.abs(Math.sin(sn))};
    Object.assign(M, {x: lerp(43.1, 40.95, u), z: lerp(.9, .15, u), yaw: -1.35, face: 'sly'}, u < 1 ? tip : {crouch: .6, lean: .2});
    if (u >= 1) { const look1 = Math.sin((t - 2.75) * 13); Object.assign(M, {yaw: -2.15, hy: t < 3.0 ? .9 * look1 : 0, hl: [-.3, -.55, 1.15], hr_: [.3, -.55, 1.15]});
      if (t >= 2.85) { const grab = Math.abs(Math.sin((t - 3.0) * 7)); M.hr_ = [.15, -.55 - .2 * grab, .8 + .65 * grab]; M.lean = .22 + .12 * grab; } }
    if (go > 0) Object.assign(M, tip, {x: lerp(40.95, 42.5, go), z: lerp(.15, 1.0, go), yaw: 1.45, hy: -.5 * Math.sin(go * 6)});
    K.x = 1.35;
  } else if (t < 16.3) {   // warga berkumpul, Pak RT menunjuk Kabayan
    a.root.visible = em.root.visible = it.root.visible = true;
    const scan = ease(seg(t, 4.6, 5.9)), pt = ease(seg(t, 5.75, 6.15)) * (1 - seg(t, 11.3, 11.7));
    Object.assign(A, {x: -.62, z: .85, yaw: lerp(-.9, .45, scan * scan), face: t < 5.75 ? 'sad' : 'sly', hl: [-.55, -1.05, .35], hr_: [lerp(.45, 1.55, pt), lerp(-1.15, .8, pt), lerp(.4, .5, pt)]});
    Object.assign(E1, {x: -1.55, z: -.35, yaw: .75, face: 'sad', hr_: [-.1, -.35, 1.0]}); Object.assign(I1, {x: -2.3, z: -.85, yaw: .8, face: 'sad', hl: [.05, -.3, 1.0]});
    if (t < 6.6) Object.assign(K, sitP({x: 1.35, y: .3, z: -.55, yaw: -.5, face: t < 6.0 ? 'grin' : 'shock', hl: [-.4, -1.1, .5], hr_: [.4, -1.1, .5], hp: t < 6.0 ? .3 + .07 * Math.sin(t * 3) : -.08, hr: t < 6.0 ? .18 : 0}));
    else if (t < 7.7) { const j = seg(t, 6.75, 7.65); Object.assign(K, {x: lerp(1.35, .72, ease(j)), y: lerp(.3, 0, j) + Math.sin(j * Math.PI) * .45, z: lerp(-.55, 1.0, ease(j)), yaw: -.45, face: 'shock', hr_: j < .1 ? [-.1, -.35, 1.0] : [.6, -.4, .6], hl: [-.6, -.4, .6], crouch: .55 * (1 - j)}); }
    if (t >= 9.3 && t < 11.3) { A.hr_ = [.7, .75, .55]; A.face = 'grin'; A.yaw = .8; }
    if (t >= 11.5) { A.face = 'smirk'; A.hl = [-.4, -1.35, .15]; A.hr_ = [.35, -1.45, .15]; E1.face = I1.face = t > 14.2 ? 'laugh' : 'smirk'; E1.hr_ = [.35, -1.45, .15]; I1.hl = [-.35, -1.45, .15]; }
    if (t >= 7.7 && t < 11.6) { K.face = 'shock'; K.lean = -.07; K.hl = [-.4, -1.0, .5]; K.hr_ = [.4, -1.0, .5]; }
    else if (t >= 11.6) { const s_ = ease(seg(t, 11.65, 12.0)); Object.assign(K, {face: 'laugh', lean: -.12, hp: -.1, hr_: [lerp(.35, .12, s_), lerp(-1.45, -.25, s_), lerp(.15, 1.0, s_)], hl: [-.55, -.95, .2]});
      if (t >= 13.6) { const fx = ease(seg(t, 13.6, 14.0)); K.hl = [lerp(-.55, -1.15, fx), lerp(-.95, .65, fx), .35]; K.hr_ = [lerp(.12, 1.15, fx), lerp(-.25, .65, fx), lerp(1, .35, fx)]; K.face = 'grin'; K.hop = .05 * Math.abs(Math.sin(t * 9)); } }
    mouth('rt', A, t); if (A.talk) A.face = 'shout';
  } else if (t < 19.4) {   // warga pulang, Kabayan berjaga
    a.root.visible = em.root.visible = it.root.visible = true;
    const bye = seg(t, 16.4, 19.3), go = ease(seg(t, 16.5, 18.4)), sit = ease(seg(t, 18.4, 19.1));
    Object.assign(A, {x: -.62 - bye * 3.2, z: .85 - bye * .6, yaw: -1.4, face: 'smirk'}, walk(t * .75)); Object.assign(E1, {x: -1.55 - bye * 2.8, z: -.35, yaw: -1.5, face: 'smirk'}, walk(t * .72));
    Object.assign(I1, {x: -2.3 - bye * 2.4, z: -.85 - bye * 1.0, yaw: -1.9, face: 'smirk'}, walk(t * .7));
    Object.assign(K, {x: lerp(.72, 1.35, go), z: lerp(1.0, .15, go), yaw: lerp(2.4, -.25, ease(seg(t, 18.0, 18.6))), face: 'smirk'}, go < 1 ? walk(t * .85) : {});
    if (sit > 0) Object.assign(K, sitP({y: .3 * sit, z: lerp(.15, -.55, sit), crouch: .55 * sit, hop: Math.sin(sit * Math.PI) * .35, hl: [-.45, -1.1, .5], hr_: [.45, -.75, .9]}));
  } else if (t < 30.0) {   // ronda, ngopi
    const sip = Math.pow(Math.max(0, Math.sin((t - 17) * 1.5)), 4), heard = t >= 22.95, see = t >= 24.65;
    Object.assign(K, sitP({x: 1.35, y: .3, z: -.55, yaw: -.25, face: see ? 'shock' : heard ? 'sad' : t % 3 > 1.6 ? 'grin' : 'smirk', hl: [-.45, -1.1, .5], hr_: [lerp(.45, .12, sip), lerp(-.75, .15, sip), lerp(.9, 1.0, sip)], hp: -.15 * sip}));
    if (heard) Object.assign(K, {yaw: -.85, hr_: [.35, -.6, .95], hy: -.25, lean: see ? -.14 : .02});
    if (see) { const sh = Math.sin(t * 24) * .05; K.hl = [-.4 + sh, -.5, .9]; K.hr_ = [.4 + sh, -.5, .9]; }
    if (see) { const u = ease(seg(t, 24.7, 27.6)); G.visible = true; G.position.set(lerp(-1.75, -.95, ease(seg(t, 26.6, 29.9))), lerp(-2.6, .08 + .08 * Math.sin(t * 2.4), u), lerp(-2.7, -.9, ease(seg(t, 26.6, 29.9)))); G.scale.setScalar(1.12); G.rotation.set(0, .55, .06 * Math.sin(t * 1.9));
      const r = ease(seg(t, 28.0, 29.0)); U.ghost.arms.forEach((ar, i) => ar.rotation.z = (i ? 1 : -1) * (-.9 + r * 1.3 + .12 * Math.sin(t * 7 + i))); U.ghostL.intensity = 9 * u; U.ghostL.position.set(G.position.x + .3, 1.8, G.position.z + .9); }
  } else if (t < 45.55) {
    const gz = V(-1.05, 0, -.45);
    G.visible = true; G.position.set(gz.x + .12 * Math.sin(t * 1.5), .08 + .09 * Math.sin(t * 2.4), gz.z + .25 * seg(t, 41.8, 45.5)); G.scale.setScalar(1.12); G.rotation.set(0, .6, .07 * Math.sin(t * 2.1)); U.ghost.arms.forEach((ar, i) => ar.rotation.z = (i ? 1 : -1) * (.3 + .2 * Math.sin(t * 6 + i))); U.ghostL.intensity = 8; U.ghostL.position.set(gz.x + .3, 1.8, gz.z + .9);
    if (t < 32.3) { const j = seg(t, 30.0, 30.7); Object.assign(K, {x: lerp(1.35, .55, ease(j)), y: lerp(.3, 0, j) + Math.sin(j * Math.PI) * .75, z: lerp(-.55, .55, ease(j)), yaw: -.55, face: 'shout', hl: [-.9, .9, .4], hr_: [.9, .9, .4], fl: [-.2, .3 * (1 - j), .2], fr: [.2, .3 * (1 - j), .2], hop: j >= 1 ? .12 * Math.abs(Math.sin(t * 14)) : 0}); }
    else if (t < 37.9) { const sh = Math.sin(t * 34), self = t >= 35.9, hit = Math.pow(Math.abs(Math.sin((t - 33.0) * 4.2)), .4);
      Object.assign(K, {x: .08 + .025 * sh, z: .2, yaw: self ? .05 : .85, face: self ? 'sad' : 'shock', lean: .05 * sh * .5, hl: [-.55 + .06 * sh, -.45, .7], hr_: [.5 + .07 * sh, -.15 + .45 * hit, .85], fl: [.04 * sh, 0, 0], fr: [-.04 * sh, 0, 0]});
      if (self) { const b = Math.max(0, Math.sin(seg(t, 35.9, 36.4) * Math.PI)); K.hr_ = [.45, lerp(.55, 1.25, b), .7]; K.hr = .22 * b + .05 * sh; K.squash = -.08 * b; K.face = 'sad'; } }
    else if (t < 42.2) { const on = ease(seg(t, 39.1, 39.9)); Object.assign(K, {x: .5, z: .6, yaw: -.4, face: 'sad', hl: [-.45, lerp(-.3, 1.05, on), .75], hr_: [.45, lerp(-.3, 1.05, on), .75], lean: .08});
      if (t >= 40.3) Object.assign(K, run(t, {hl: [-.45, .55, .9], hr_: [.45, .55, .9]}), {yaw: -1.45 + .5 * Math.sin(t * 7), x: .5 + .18 * Math.sin(t * 5), face: 'sad'}); }
    else { const u = seg(t, 42.2, 45.5); const path = u < .4 ? [lerp(.5, 1.0, u / .4), lerp(.6, 2.0, u / .4), 1.4] : u < .65 ? [lerp(1.0, -.2, (u - .4) / .25), lerp(2.0, 2.0, (u - .4) / .25), -1.5] : [lerp(-.2, -.75, (u - .65) / .35), lerp(2.0, -.05, (u - .65) / .35), -2.85];
      Object.assign(K, run(t, {hl: [-.6, -.1, 1.0], hr_: [.6, -.1, 1.0]}), {x: path[0], z: path[1], yaw: path[2], face: 'sad'}); }
  } else if (t < 49.0) {   // tabrakan, warga datang
    const u = ease(seg(t, 45.55, 46.1)), up = ease(seg(t, 47.7, 48.6));
    Object.assign(K, {x: lerp(-.6, .7, u), z: lerp(.1, 1.15, u), y: Math.sin(u * Math.PI) * .7 + .12 * (1 - up), yaw: -.2, lie: .95 * u * (1 - up), face: 'sad', hl: [-1.0, .2, .4], hr_: [1.0, .2, .4], fl: [-.3, .2, .3], fr: [.3, .5, .3], crouch: .8 * (1 - up) * u});
    Object.assign(M, {x: lerp(-.95, -.95, u), z: lerp(-.35, .6, u), yaw: .5, face: 'sad', crouch: 1.45, fl: [-.2, 0, 1.0], fr: [.2, 0, 1.1], hl: [-.8, -.7, .6], hr_: [.8, -.7, .6], hr: .25 * Math.sin(t * 6)}); m.root.visible = t > 46.1;
    if (t < 46.1) { G.visible = true; G.position.set(lerp(-1.05, -1.1, u), 0, lerp(-.2, .3, u)); G.scale.setScalar(1.12 - .12 * u); G.rotation.set(-.4 * u, .6, .6 * u); U.ghost.arms.forEach((ar, i) => ar.rotation.z = (i ? 1 : -1) * 1.0); }
    else pile = true;
    if (t >= 46.5) { const w = ease(seg(t, 46.5, 48.2)); a.root.visible = em.root.visible = it.root.visible = true;
      Object.assign(A, {x: lerp(-3.6, .05, w), z: lerp(-.3, .05, w), yaw: lerp(1.3, 0, seg(t, 47.8, 48.4)), face: 'shock'}, w < 1 ? walk(t * 1.2) : {}); Object.assign(E1, {x: lerp(-4.6, -1.62, w)}, w < 1 ? walk(t * 1.15) : {}); Object.assign(I1, {x: lerp(4.4, 1.6, w)}, w < 1 ? walk(t * 1.1) : {});
      A.hl = [-.7, .2, .5]; E1.hr_ = [.55, .25, .65]; I1.hl = [-.55, .25, .65]; }
  } else {
    const late = t >= 70.7;
    m.root.visible = true; pile = true; U.ropes.visible = true;
    Object.assign(M, {x: -.82, z: .85, yaw: .35, face: 'sad', crouch: 1.3, fl: [-.2, 0, .95], fr: [.2, 0, 1.0], hl: [-.12, -1.35, .75], hr_: [.12, -1.35, .75], hr: .06 * Math.sin(t * 1.3)});
    Object.assign(K, {x: .8, z: 1.05, yaw: -.4, face: 'grin'}); U.karung.g.visible = true; U.karung.g.position.set(-1.32, .02, 1.55); U.karung.g.rotation.y = .6;
    if (!late) { a.root.visible = em.root.visible = it.root.visible = true; const bye = ease(seg(t, 68.6, 70.6));
      Object.assign(A, {x: .02, z: .05, yaw: .15, face: 'grin', hl: [-.45, -1.2, .3], hr_: [.45, -1.2, .3]});
      E1.x = -1.62 - bye * 2.6; I1.x = 1.6 + bye * 2.6; if (bye > 0 && bye < 1) { Object.assign(E1, walk(t), {yaw: -1.5}); Object.assign(I1, walk(t), {yaw: 1.5}); } else { E1.face = I1.face = t > 57.5 ? 'laugh' : 'shock'; const cl = t > 58 && t < 61 ? Math.abs(Math.sin(t * 14)) : 0; if (cl) { E1.hl = [-.08 - cl * .3, -.3, 1.0]; E1.hr_ = [.08 + cl * .3, -.3, 1.0]; I1.hl = E1.hl; I1.hr_ = E1.hr_; } } }
    if (t < 54.4) { const sur = ease(seg(t, 51.4, 51.9)); A.face = 'shock'; A.yaw = -.55; A.hr_ = [.9, -.2, .65]; K.face = t > 51 ? 'sly' : 'shock'; K.hr = -.1; M.hy = .2; M.face = t > 50 ? 'sad' : 'shock'; A.lean = .06 * sur; }
    else if (t < 57.4) { A.yaw = .7; A.hr_ = [.85, .75 + .1 * Math.sin(t * 8), .55]; A.hop = .06 * Math.abs(Math.sin(t * 9)); K.face = 'laugh'; K.hr = .12; K.hl = [-.2, -.5, .95]; }
    else if (t < 61.5) { const s_ = ease(seg(t, 57.5, 57.9)), sw = Math.sin((t - 57.9) * 3.4); Object.assign(K, {face: 'sly', hl: [lerp(-.35, -1.15, s_), lerp(-1.45, .2 + .5 * sw, s_), .6], hr_: [lerp(.35, .55, s_), lerp(-1.45, .2 - .5 * sw, s_), lerp(.15, 1.0, s_)], fl: [-.3 * s_, .35 * s_ * Math.max(0, sw), .1], fr: [.2 * s_, 0, 0], crouch: .2 * s_, side: .08 * sw}); if (t > 59.6) K.face = 'laugh'; A.face = 'grin'; A.yaw = .7; }
    else if (t < 65.1) { const s_ = ease(seg(t, 61.55, 62.0)); Object.assign(K, {x: lerp(.8, .68, s_), face: t > 63.6 ? 'grin' : 'sad', yaw: -.75, hl: [-.1, lerp(-1.4, -.2, s_), 1.05], hr_: [.1, lerp(-1.4, -.2, s_), 1.05], crouch: .3 * s_, lean: .1 * s_, hr: .14 * Math.sin(t * 3)}); A.face = 'smirk'; A.yaw = .7; }
    else if (t < 70.7) { const s_ = ease(seg(t, 66.0, 66.5)); A.yaw = .35; A.face = t > 68.2 ? 'sly' : 'grin'; A.hr_ = [lerp(.45, .6, s_), lerp(-1.2, .7, s_), .65]; if (t > 68.2) A.hr_ = [-.55, -.15, 1.0];
      K.face = t < 66.2 ? 'laugh' : t < 68.4 ? 'grin' : 'shock'; K.hop = t < 66.2 ? .22 * Math.abs(Math.sin(t * 11)) : 0; if (t < 66.2) { K.hl = [-.9, .8, .4]; K.hr_ = [.9, .8, .4]; } if (t >= 68.4) { K.hl = [-.55, -1.0, .4]; K.hr_ = [.55, -1.0, .4]; K.lean = -.05; } }
    else {   // tinggal berdua
      const turn = ease(seg(t, 72.0, 73.9)), lean = ease(seg(t, 73.6, 74.7));
      Object.assign(K, sitP({x: .55, z: .95, y: 0, crouch: 1.3, yaw: -.25, face: 'sad', hl: [-.3, -1.0, .9], hr_: [.3, -1.0, .9], fl: [-.15, 0, .9], fr: [.15, 0, 1.0], hp: .12 + .1 * Math.sin(t * 2.2)}));
      Object.assign(M, {yaw: .35 + .75 * turn, hy: .25 * turn, lean: .14 * lean, side: -.1 * lean, face: t < 72.6 ? 'sad' : t < 74.8 ? 'sly' : 'grin'});
      if (t >= 73.4) { K.face = 'shock'; K.hy = -.55 * ease(seg(t, 73.4, 74.2)); K.hp = 0; }
      if (t >= 74.85 && t < 76.45) { U.boo.visible = true; U.boo.intensity = 2.6; const p = hw(m); U.boo.position.set(p.x + .2, p.y - .55, p.z + .7); }
      if (t >= 76.45) { const j = seg(t, 76.45, 77.1), r = seg(t, 77.3, 79.6); Object.assign(K, {crouch: 1.3 * (1 - j), y: Math.sin(j * Math.PI) * 1.25, face: 'shout', hl: [-.95, .95, .35], hr_: [.95, .95, .35], fl: [-.25, .45, .2], fr: [.25, .25, -.2], hp: 0, hy: 0, yaw: 0});
        if (t >= 77.2) Object.assign(K, run(t, {hl: [-.9, .85, .3], hr_: [.9, .85, .3]}), {x: lerp(.55, 5.2, r), z: lerp(.95, -.4, r), yaw: 1.55, crouch: 0, face: 'shout'}); M.face = 'laugh'; M.hop = .08 * Math.abs(Math.sin(t * 12)); }
      mouth('mal', M, t); if (M.talk) M.face = 'sly'; }
    if (t < 70.7) { mouth('rt', A, t); if (A.talk && A.face !== 'shock') A.face = t > 68.2 && t < 70.7 ? 'grin' : 'shout'; }
  }
    const vis = {a: a.root.visible, m: m.root.visible, em: em.root.visible, it: it.root.visible};
    return {A, K, M, E1, I1, pile, vis};
  };
  // haluskan gerak: rata-rata pose beberapa saat sebelumnya (tidak melewati pergantian adegan)
  const CUTS = [4.5, 16.3, 45.55, 49, 70.7, 76.45], sc = x => CUTS.filter(c => x >= c).length;
  const past = [.2, .15, .1, .05].map(d => t - d).filter(x => x >= 0 && sc(x) === sc(t)).map(stage);
  const now = stage(t), {pile, vis} = now; let {A, K, M, E1, I1} = now;
  const smooth = (cur, key) => { const list = [...past.map(q => q[key]), cur], out = {...cur}; for (const f in BASE) { const bv = BASE[f], get = q => q[f] === undefined ? bv : q[f];
      if (typeof bv === 'number') out[f] = list.reduce((n, q) => n + get(q), 0) / list.length; else if (Array.isArray(bv)) out[f] = bv.map((_, i) => list.reduce((n, q) => n + get(q)[i], 0) / list.length); }
    for (const f of ['x', 'y', 'z', 'yaw']) out[f] = list.reduce((n, q) => n + (q[f] || 0), 0) / list.length; return out; };
  A = smooth(A, 'A'); K = smooth(K, 'K'); M = smooth(M, 'M'); E1 = smooth(E1, 'E1'); I1 = smooth(I1, 'I1');
  a.root.visible = vis.a; m.root.visible = vis.m; em.root.visible = vis.em; it.root.visible = vis.it; k.root.visible = t >= 4.5;
  const G = U.ghost.g;
  sil(t < 4.5);
  mouth('kab', K, t); if (K.talk && (t >= 76.45 || (t >= 30 && t < 31.9))) K.face = 'shout';
  if (t < 30) { delete K.talk; } if (t >= 11.7 && t < 16) mouth('kab', K, t);
  setPose(k, K, t); setPose(a, A, t); setPose(m, M, t); setPose(em, E1, t); setPose(it, I1, t);
  // ---------- benda di tangan
  const putStick = (hand, dir) => { U.stick.visible = true; setRod(U.stick, hand.clone().addScaledVector(dir, -.08), hand.clone().addScaledVector(dir, .46)); };
  if (t >= 19.4 && t < 30) { U.glass.visible = true; U.glass.position.copy(k.hand(1)).add(V(0, .06, .02)); U.glass.rotation.set(0, 0, 0); if (t >= 24.65) U.glass.rotation.z = .2 * Math.sin(t * 30); }
  if (t >= 30 && t < 31.6) { const u = t - 30; U.glass.visible = true; U.glass.position.set(1.1 + u * .5, 1.5 + u * 1.9 - u * u * 2.3, -.3 + u * .4); U.glass.rotation.set(u * 9, 0, u * 12); }
  if (t >= 32.3 && t < 38.6) { const h = k.hand(1); const tgt = t >= 35.9 ? hw(k).add(V(.1, .2, .1)) : KENT.clone().add(V(0, -.6, .15)); putStick(h, tgt.sub(h).normalize()); }
  if (t >= 36.05 && t < 39.0) { const h = hw(k); spark(h.add(V(0, .55, .1)), 6, .42, .17); }
  U.kent.rotation.z = t >= 32.6 && t < 35.9 ? .05 * Math.sin(t * 22) : .02 * Math.sin(t * 1.3);
  if (t >= 39.0 && t < 45.7) { U.hood.visible = true; const on = ease(seg(t, 39.0, 40.0)); U.hood.position.y = lerp(2.2, 0, on); }
  // kain jatuh
  U.pile.visible = pile; if (pile) { U.pile.position.set(t < 49 ? -1.55 : -1.75, .02, t < 49 ? .1 : -.15); }
  if (t >= 45.55 && t < 47.0) { const u = seg(t, 45.55, 47.0); U.dust.visible = true; U.dust.children.forEach((d, i) => { const an = i / 14 * 6.283; d.position.set(-.55 + Math.cos(an) * (.2 + u * 1.3), .3 + Math.abs(Math.sin(an)) * u * .9, .4 + Math.sin(an) * u * .5); d.scale.setScalar(Math.max(.001, (.28 + rnd(i) * .2) * Math.sin(Math.min(1, u * 1.15) * Math.PI))); }); }
  if (t >= 46.5 && t < 70.7) { const put = (o, c, i) => { if (!c.root.visible) return; const h = c.hand(i); o.visible = true; setRod(o.userData.pole, h.clone().add(V(0, -.2, 0)), h.clone().add(V(0, .55, 0))); o.userData.fl.position.copy(h).add(V(0, .56, 0)); };
    put(U.torchA, em, 1); put(U.torchB, it, 0); U.torchL.intensity = 8 + Math.sin(t * 17); }
  for (const c of U.warga) c.visible = (t >= 4.5 && t < 16.4) || (t >= 46.8 && t < 70.3);
  if (t >= 1.45 && t < 4.5) { U.karung.g.visible = true; m.root.updateMatrixWorld(true); const q = m.torso.localToWorld(V(.1, .55, -1.05)); U.karung.g.position.copy(q); U.karung.g.rotation.set(-.25, m.root.rotation.y, .08 * Math.sin(t * 19)); U.karung.g.scale.setScalar(.6 + .35 * seg(t, 3.0, 4.0)); U.karung.hen.g.visible = t >= 3.0; }
  else { U.karung.g.rotation.set(0, .6, 0); U.karung.g.scale.setScalar(1); U.karung.hen.g.visible = true; }
  if (U.fire2) U.fire2.forEach((f, i) => f.position.set(36 + rnd(i) * 8 + .4 * Math.sin(t * .7 + i * 2), .4 + rnd(i + 1) * 2 + .2 * Math.sin(t * 1.2 + i), -3 + rnd(i + 2) * 5));
  if (t >= 49 && t < 70.7 && t >= 51) U.karung.hen.h.rotation.x = .5 * Math.max(0, Math.sin(t * 5));
  U.stool.visible = t >= 49; U.stool2.visible = t >= 70.7 && t < 76.45;
  // ---------- kamera
  if (t < 1.5) shot(0, 1.5, [37.2, 4.6, 11], [40.2, 1.4, -4], [38.8, 3.0, 8.2], [40.3, 1.1, -2], 47);
  else if (t < 2.75) shot(1.5, 2.75, [40.2, 1.7, 6.8], [41.7, 1.05, .2], [39.9, 1.6, 5.9], [40.7, 1.0, -.2], 46);
  else if (t < 3.9) shot(2.75, 3.9, [38.5, 2.1, 3.3], [40.5, .85, -.5], [38.9, 1.8, 2.7], [40.45, .8, -.6], 47);
  else if (t < 4.5) shot(3.9, 4.5, [39.6, 1.8, 5.2], [40.8, .9, 0], [39.4, 1.9, 5.8], [41.2, .9, .2], 46);
  else if (t < 5.7) shot(4.5, 5.7, [-1.3, 2.9, 9.0], [-.3, 1.3, -.3], [-.5, 2.4, 7.6], [-.2, 1.4, .1], 46);
  else if (t < 7.3) shot(5.7, 7.3, [-.2, 2.4, 8.4], [.2, 1.45, 0], [.2, 2.2, 7.4], [.35, 1.5, .1], 46);
  else if (t < 9.3) shot(7.3, 9.3, [.8, 1.9, 6.6], [.05, 1.6, .9], [.55, 1.85, 6.0], [-.05, 1.6, .9], 45);
  else if (t < 11.55) shot(9.3, 11.55, [.3, 1.9, 6.8], [.1, 1.65, .3], [.6, 1.9, 6.2], [.2, 1.6, .2], 46);
  else if (t < 16.3) { shot(11.55, 16.3, [.3, 1.6, 5.4], [.4, 1.5, 1], [.9, 1.5, 4.4], [.6, 1.55, 1], 45); if (t > 13.8) spark(hw(k).add(V(0, .1, 0)), 7, .66, .15); }
  else if (t < 19.4) shot(16.3, 19.4, [-1.8, 3.8, 10.6], [-.4, 1.5, -1.5], [-.1, 2.4, 7.0], [.9, 1.5, -.5], 46);
  else if (t < 22.9) shot(19.4, 22.9, [.2, 2.0, 4.6], [1.45, 1.65, -.6], [.6, 1.9, 3.5], [1.35, 1.7, -.6], 45);
  else if (t < 24.65) { shot(22.9, 24.65, [.3, 2.2, 6.0], [-.8, 1.6, -1.6], [-.1, 2.1, 5.2], [-1.3, 1.6, -2], 46); pop(U.q, 23.1, 24.65, hw(k).add(V(.25, .7, 0)), .38); }
  else if (t < 30.0) shot(24.65, 30.0, [-.5, 1.3, 4.4], [-2.2, 1.5, -2.4], [.9, 2.2, 6.0], [-.35, 1.65, -.9], 47);
  else if (t < 32.3) { shot(30.0, 32.3, [.4, 1.8, 5.6], [.2, 1.6, .3], [.5, 1.6, 4.3], [.5, 1.75, .5], 46); pop(U.bang, 30.0, 31.9, hw(k).add(V(.55, .6, 0)), .46); }
  else if (t < 35.9) { shot(32.3, 35.9, [.6, 1.8, 5.0], [.35, 1.5, .1], [1.0, 1.75, 4.0], [.4, 1.5, 0], 45); sweat(k); }
  else if (t < 39.1) shot(35.9, 39.1, [.5, 1.9, 4.6], [.15, 1.75, .2], [.7, 1.9, 4.0], [.2, 1.8, .2], 45);
  else if (t < 42.2) shot(39.1, 42.2, [.3, 1.8, 6.0], [.2, 1.55, .3], [0, 2.1, 6.8], [0, 1.45, .2], 46);
  else if (t < 45.55) shot(42.2, 45.55, [.9, 3.2, 8.2], [.1, 1.1, .4], [.2, 2.4, 6.8], [-.5, 1.35, -.1], 46);
  else if (t < 46.5) shot(45.55, 46.5, [.1, 2.1, 6.2], [-.2, 1.1, .6], [.1, 2.0, 5.6], [-.2, 1.1, .6], 46);
  else if (t < 49.0) shot(46.5, 49.0, [1.0, 2.8, 9.4], [0, 1.2, -.2], [.5, 2.3, 8.0], [0, 1.35, .2], 46);
  else if (t < 51.6) shot(49.0, 51.6, [.2, 1.7, 4.7], [-.75, 1.05, .9], [-.1, 1.6, 4.2], [-.8, 1.05, .9], 45);
  else if (t < 54.4) shot(51.6, 54.4, [.9, 2.6, 6.4], [-.9, .7, 1.1], [.2, 2.3, 7.4], [-.2, 1.15, .7], 46);
  else if (t < 57.4) shot(54.4, 57.4, [-.4, 2.0, 7.0], [0, 1.4, .5], [-.1, 1.9, 6.2], [.15, 1.45, .5], 45);
  else if (t < 61.5) { shot(57.4, 61.5, [-.1, 1.5, 5.0], [.55, 1.45, 1], [.5, 1.6, 5.8], [.35, 1.45, .8], 45); if (t > 58) spark(hw(k).add(V(0, .2, 0)), 7, .66, .15); }
  else if (t < 65.1) shot(61.5, 65.1, [-.3, 1.8, 5.8], [.25, 1.45, .7], [-.5, 1.7, 4.9], [.3, 1.45, .7], 45);
  else if (t < 68.3) shot(65.1, 68.3, [.2, 2.0, 7.0], [0, 1.35, .5], [.4, 2.0, 6.4], [-.1, 1.35, .6], 45);
  else if (t < 70.7) { shot(68.3, 70.7, [.4, 2.2, 6.4], [0, 1.3, .5], [.6, 2.6, 8.2], [0, 1.25, .3], 46); if (t > 68.6) sweat(k); }
  else if (t < 73.6) shot(70.7, 73.6, [1.3, 3.4, 9.6], [0, 1.5, -.8], [.1, 1.6, 5.2], [-.15, 1.15, .9], 45);
  else if (t < 76.45) { shot(73.6, 76.45, [.3, 1.35, 4.5], [-.2, 1.15, .9], [.0, 1.3, 3.8], [-.3, 1.2, .9], 45); if (t >= 74.85) spark(hw(m).add(V(0, .45, 0)), 5, .5, .1); }
  else { shot(76.45, 80.3, [.2, 1.8, 6.0], [.3, 1.7, .9], [.8, 3.6, 10.8], [.2, 1.5, -.8], 47); pop(U.bang, 76.5, 78.2, hw(k).add(V(.5, .6, 0)), .5); }
  for (const [at, amp] of [[30.0, .09], [36.15, .08], [45.55, .18], [74.85, .06], [76.5, .11]]) if (t > at && t < at + .5) { const f = 1 - (t - at) / .5; cam.x += Math.sin(t * 70) * amp * f; cam.y += Math.cos(t * 60) * amp * f; }
  cam.x += .012 * Math.sin(t * 1.3); cam.y += .008 * Math.sin(t);
  camera.fov = fov; camera.position.copy(cam); camera.lookAt(look); camera.updateProjectionMatrix();
  sun.position.set(look.x - 6, 13, 7); sun.target.position.set(look.x, 0, Math.max(look.z, -5));
  scene.fog = new THREE.Fog(new THREE.Color('#2a2a70').lerp(new THREE.Color('#1c3a60'), scary), 16, 130);
  updateCrowd(cam, t);
  post(scene, camera, cam.distanceTo(look), 1.24);
  const g2 = OUT.getContext('2d'); g2.filter = flash ? 'saturate(.66) contrast(1.14) brightness(.96)' : 'contrast(1.08) brightness(1.04)'; g2.drawImage(renderer.domElement, 0, 0); g2.filter = 'none';
  const vg = g2.createRadialGradient(W / 2, H * .46, H * .27, W / 2, H * .5, H * .66); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, flash ? 'rgba(2,2,14,.78)' : 'rgba(8,4,30,.4)'); g2.fillStyle = vg; g2.fillRect(0, 0, W, H);
  if (t >= 45.55 && t < 45.75) { g2.fillStyle = `rgba(255,255,255,${1 - (t - 45.55) / .2})`; g2.fillRect(0, 0, W, H); }
  const cut = Math.max(0, 1 - Math.abs(t - 16.3) / .25, 1 - Math.abs(t - 4.5) / .3, t < .5 ? 1 - t / .5 : 0, 1 - Math.abs(t - 70.7) / .25);
  if (cut > 0) { g2.fillStyle = `rgba(6,4,20,${Math.min(1, cut)})`; g2.fillRect(0, 0, W, H); }
  return OUT.toDataURL('image/jpeg', .94);
};
window.boot = async env => {
  ENV = env || [];
  CR.meta = await (await fetch('assets/crowd/crowd.json')).json();
  for (let i = 0; i < CR.meta.foot.length; i++) { const t = new THREE.Texture(await img(`assets/crowd/c${String(i).padStart(2, '0')}.png`)); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; t.anisotropy = 8; CR.tex.push(t); }
  const soft = rgb => canvasTex(64, 64, g => { const r = g.createRadialGradient(32, 32, 3, 32, 32, 31); r.addColorStop(0, `rgba(${rgb},.55)`); r.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
  SOFT = soft('10,4,20');
  buildWorld(); post = makePost(renderer, W, H);
  { const es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 24), U.sky)); const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(es, 0, .1, 100).texture; }
  U.kab = await Actor.make('hand2', 1.68, 2); U.abah = await Actor.make('hand3', 1.76, 5); U.mal = await Actor.make('warung', 1.7, 9); U.em = await Actor.make('emak', 1.62, 4); U.it = await Actor.make('iteung', 1.6, 7);
  accessories();
  for (const c of [U.kab, U.abah, U.mal, U.em, U.it]) { const seen = new Set(); c.root.traverse(o => { if (o.isMesh && o !== c.faceMesh) for (const m of [].concat(o.material)) if (m.isMeshToonMaterial && !seen.has(m)) { seen.add(m); m.color.multiplyScalar(.74); if (m.emissiveIntensity) m.emissiveIntensity = .04; } }); }
  U.warga = [[3, -2.7, -1.9], [8, -1.9, -2.4], [12, -.9, -2.3], [17, .1, -2.6], [20, -3.4, -.9], [5, 3.5, .3], [15, -3.5, .6]].map(([i, x, z]) => { const c = person(i, x, z, 1.55, {parent: scene, y: .001, tint: '#d8c0c8'}); c.visible = false; return c; });
  // penutup kepala maling
  { const cap = group(U.mal.headTop, 0, .72, -.02); const d = ball(.9, '#1c1a28', cap, 0, .08, 0, 1.14, .62, 1.08); inkHull(d, .04); const r = mesh(new THREE.TorusGeometry(.93, .11, 10, 36), '#2c2a3c', cap, 0, -.02, 0); r.rotation.x = Math.PI / 2; r.scale.set(1.06, 1.0, 1.3); ball(.16, '#e8424a', cap, 0, .64, 0); }
  const sarTex = canvasTex(128, 128, g => { g.fillStyle = '#2c6a5a'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#d8c060'; for (let x = 0; x < 128; x += 32) { g.fillRect(x, 0, 5, 128); g.fillRect(0, x, 128, 5); } g.fillStyle = '#a83c2c'; for (let x = 16; x < 128; x += 32) { g.fillRect(x, 0, 8, 128); g.fillRect(0, x, 128, 8); } });
  sarTex.wrapS = sarTex.wrapT = THREE.RepeatWrapping; sarTex.repeat.set(3, 1.5);
  const sm = new THREE.MeshToonMaterial({map: sarTex, gradientMap: grad, side: THREE.DoubleSide});
  U.hood = group(U.kab.headTop, 0, 0, 0); { const c = mesh(new THREE.CylinderGeometry(1.22, 1.36, 2.3, 30, 1, true), sm, U.hood, 0, .12, 0); inkHull(c, .045); const top = mesh(new THREE.SphereGeometry(1.22, 30, 12, 0, 6.29, 0, 1.571), sm, U.hood, 0, 1.27, 0); top.scale.y = .45; ball(.3, sm, U.hood, .15, 1.85, 0, 1, 1.3, 1); }
  U.ropes = group(U.mal.torso); for (const y of [.35, .8, 1.25]) { const r = mesh(new THREE.TorusGeometry(.78, .12, 10, 36), sm, U.ropes, 0, y, 0); r.rotation.x = Math.PI / 2; r.scale.set(1.04, .72, 1); }
  U.stool = group(scene, -.82, 0, .72); box(.55, .09, .45, '#8a5c32', U.stool, 0, .34, 0); for (const x of [-.2, .2]) for (const z of [-.15, .15]) rod(V(x, 0, z), V(x, .34, z), .035, '#6a4424', U.stool);
  U.stool2 = group(scene, .55, 0, .88); box(.5, .08, .42, '#a8743c', U.stool2, 0, .22, 0); for (const x of [-.18, .18]) for (const z of [-.14, .14]) rod(V(x, 0, z), V(x, .22, z), .033, '#6a4424', U.stool2);
  U.pile = group(scene); { const wm = new THREE.MeshStandardMaterial({color: '#e8ecf4', emissive: '#5a6a98', emissiveIntensity: .25, roughness: .9}); for (let i = 0; i < 12; i++) ball(.2 + rnd(i) * .1, wm, U.pile, (rnd(i + 1) - .5) * .7, .07 + rnd(i + 2) * .08, (rnd(i + 3) - .5) * .45, 1.3, .45, 1); }
  U.stick = cyl(.04, .05, 1, '#8a5c32', scene, 0, 0, 0, 10);
  U.glass = group(scene); cyl(.07, .055, .15, new THREE.MeshStandardMaterial({color: '#e8f4ff', transparent: true, opacity: .55, roughness: .15}), U.glass); cyl(.058, .048, .1, '#5a2e14', U.glass, 0, -.015, 0);
  U.dust = group(scene); for (let i = 0; i < 14; i++) { const d = ball(1, new THREE.MeshStandardMaterial({color: '#c8b4a8', transparent: true, opacity: .8, roughness: 1}), U.dust); d.castShadow = false; }
  const torch = () => { const g = group(scene); const pole = cyl(.035, .03, 1, '#a8803c', g); const fl = group(g); flame(fl, 0, 0, 0, 1.75); g.userData = {pole, fl}; return g; };
  U.torchA = torch(); U.torchB = torch();
  U.boo = new THREE.PointLight('#b0ff80', 0, 4, 1.5); scene.add(U.boo);
  { const sm2 = new THREE.MeshStandardMaterial({color: '#0e0c1e', roughness: .85}); const eyes = group(U.mal.headTop, 0, .08, 1.08); for (const sg of [-1, 1]) { ball(.17, glow('#f4f8ff', 1.1), eyes, sg * .3, 0, 0, 1.15, .7, .3); ball(.07, new THREE.MeshBasicMaterial({color: '#08060e'}), eyes, sg * .26, 0, .07); }
    U.sil = {on: false, sm2, eyes}; eyes.visible = false; }
  const sym = (ch, col = '#ffd83c') => { const o = new THREE.Sprite(new THREE.SpriteMaterial({map: canvasTex(128, 128, g => { g.font = '900 112px sans-serif'; g.textAlign = 'center'; g.lineWidth = 14; g.strokeStyle = INK; g.strokeText(ch, 64, 106); g.fillStyle = col; g.fillText(ch, 64, 106); }), depthTest: false, fog: false})); scene.add(o); o.layers.set(1); return o; };
  U.q = sym('?'); U.bang = sym('!!'); U.angry = sym('!'); U.stars = Array.from({length: 12}, () => sym('\u2726'));
  U.drops = Array.from({length: 4}, () => { const o = mesh(new THREE.SphereGeometry(.055, 10, 8), new THREE.MeshBasicMaterial({color: '#8ad8ff'}), scene, 0, 0, 0, false); o.scale.set(.8, 1.4, .8); o.layers.set(1); return o; });
};
window.ready = true;
