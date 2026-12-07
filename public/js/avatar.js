// Shared avatar builder: used by the museum and the live preview on the create page.
import * as THREE from 'three';

export const lerpA = (a, b, t) => a + (b - a) * t;
const std = (color, rough = .8, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra });
const canvasTex = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const add = (geo, m, x, y, z, parent) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); parent.add(o); return o; };
function radialTex(inner, outer, size = 128) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'), g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner); g.addColorStop(1, outer); x.fillStyle = g; x.fillRect(0, 0, size, size);
  return canvasTex(c);
}
const shadeHex = (hex, f) => { const c = new THREE.Color(hex); c.multiplyScalar(f); return c; };

export const DEFAULTS = {
  m: { body: 'm', skin: '#e8b894', hair: '#4a2e1f', style: 'short', eyes: '#5a3d2b', top: '#7a5a3c', bottom: '#8b6b4a' },
  f: { body: 'f', skin: '#f1d0b5', hair: '#e2c27a', style: 'long', eyes: '#4f7fb0', top: '#f5f2ee', bottom: '#3d6ea8' }
};

// ---------------------------------------------------------------- hair
function strandTexture(opaque) {
  const W = 256, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  if (opaque) { x.fillStyle = '#8a8a8a'; x.fillRect(0, 0, W, H); }
  let seed = opaque ? 7 : 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < (opaque ? 520 : 260); i++) {
    const x0 = rnd() * W, len = opaque ? H : H * (.55 + rnd() * .45), w = .7 + rnd() * 2.2, b = 120 + rnd() * 135, wav = rnd() * 6, a0 = opaque ? .9 : .95;
    const g = x.createLinearGradient(0, 0, 0, len);
    g.addColorStop(0, `rgba(${b},${b},${b},${a0})`); g.addColorStop(.75, `rgba(${b},${b},${b},${a0})`); g.addColorStop(1, `rgba(${b},${b},${b},${opaque ? a0 : 0})`);
    x.strokeStyle = g; x.lineWidth = w; x.beginPath(); x.moveTo(x0, 0);
    for (let y = 0; y <= len; y += 16) x.lineTo(x0 + Math.sin(y / 60 + i) * wav, y);
    x.stroke();
  }
  const hg = x.createLinearGradient(0, 0, 0, H); hg.addColorStop(.12, 'rgba(255,255,255,0)'); hg.addColorStop(.22, 'rgba(255,255,255,.1)'); hg.addColorStop(.32, 'rgba(255,255,255,0)');
  x.globalCompositeOperation = 'source-atop'; x.fillStyle = hg; x.fillRect(0, 0, W, H);
  const t = canvasTex(c); t.wrapS = THREE.RepeatWrapping; return t;
}
let STRAND_TEX, SHELL_TEX;
function buildHair(style, male, color, hr, RX, RY, RZ) {
  STRAND_TEX = STRAND_TEX || strandTexture(false); SHELL_TEX = SHELL_TEX || strandTexture(true);
  const g = new THREE.Group(), col = new THREE.Color(color);
  const shellM = new THREE.MeshStandardMaterial({ color: col, map: SHELL_TEX, roughness: .5 });
  const cardM = new THREE.MeshStandardMaterial({ color: col, map: STRAND_TEX, alphaTest: .32, side: THREE.DoubleSide, roughness: .5 });
  const shell = new THREE.Mesh(new THREE.SphereGeometry(hr * 1.045, 40, 28, 0, Math.PI * 2, 0, Math.PI * .38), shellM);
  shell.scale.set(.93, 1.12, 1.02); shell.position.set(0, .004, -.01); shell.rotation.x = -.32; g.add(shell);
  const back = new THREE.Mesh(new THREE.SphereGeometry(hr * 1.04, 36, 24, Math.PI * .5 + .82, Math.PI * 2 - 1.64, Math.PI * .08, Math.PI * (style === 'long' ? .64 : .42)), shellM);
  back.scale.set(.93, 1.12, 1.02); back.position.z = -.006; if (style !== 'long') { back.rotation.x = -.38; back.position.y = -.012; } g.add(back);
  if (style === 'bun') { const bun = new THREE.Mesh(new THREE.SphereGeometry(hr * .46, 24, 16), shellM); bun.position.set(0, hr * 1.02, -hr * .58); g.add(bun); }

  let seed = male ? 11 : 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pos = [], uv = [], idx = [];
  const E = (p, k) => (p.x / (RX * k)) ** 2 + (p.y / (RY * k)) ** 2 + (p.z / (RZ * k)) ** 2;
  const pushOut = (p, k) => { const e = E(p, k); if (e < 1) p.multiplyScalar(1 / Math.sqrt(e)); };
  const face = p => p.z > RZ * .2 && p.y < RY * .72 && p.y > -RY * 1.1 && Math.abs(p.x) < RX * .88;
  function card(path, w0, w1) {
    const base = pos.length / 3, n = path.length;
    for (let i = 0; i < n; i++) {
      const p = path[i], t = path[Math.min(n - 1, i + 1)].clone().sub(path[Math.max(0, i - 1)]).normalize();
      const out = new THREE.Vector3(p.x, p.y * .3, p.z).normalize();
      const side = new THREE.Vector3().crossVectors(t, out).normalize(), w = w0 + (w1 - w0) * (i / (n - 1));
      pos.push(p.x - side.x * w, p.y - side.y * w, p.z - side.z * w, p.x + side.x * w, p.y + side.y * w, p.z + side.z * w);
      uv.push(0, 1 - i / (n - 1), 1, 1 - i / (n - 1));
      if (i < n - 1) { const a = base + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
  }
  const scalp = (az, ph, k = 1.03) => new THREE.Vector3(Math.sin(ph) * Math.sin(az) * RX * k, Math.cos(ph) * RY * k, Math.sin(ph) * Math.cos(az) * RZ * k);
  if (style === 'long') {
    for (let i = 0; i < 190; i++) {
      const az = Math.PI * (.32 + rnd() * 1.36), ph = Math.PI * (.08 + rnd() * .38);
      const p = scalp(az, ph); const path = [p.clone()], len = .34 + rnd() * .16, segs = 12;
      const dir = p.clone().normalize().multiplyScalar(.42).add(new THREE.Vector3(0, -.58, 0)).normalize(), ph0 = rnd() * 6;
      for (let k = 0; k < segs; k++) {
        dir.lerp(new THREE.Vector3(p.x * .25, -1, Math.min(0, p.z) * .3).normalize(), .4).normalize();
        const q = path[path.length - 1].clone().addScaledVector(dir, len / segs);
        const wv = Math.sin(k * 1.1 + ph0) * .006 * (k / segs + .3); q.x += wv * Math.cos(Math.atan2(q.z, q.x)); q.z -= wv * .3;
        pushOut(q, 1.1);
        if (q.y < -RY * .55) { const t = Math.min(1, (-RY * .55 - q.y) / (RY * .7)); q.z = Math.min(q.z, lerpA(q.z, -.1, t)); q.x = lerpA(q.x, Math.max(-.15, Math.min(.15, q.x)), t); }
        if (face(q)) q.x = Math.sign(q.x || 1) * RX * .9;
        path.push(q);
      }
      card(path, .032, .02);
    }
    for (const sgn of [-1, 1]) for (let i = 0; i < 10; i++) {
      const az = sgn * Math.PI * (.3 + rnd() * .1), ph = Math.PI * (.2 + rnd() * .12);
      const p = scalp(az, ph); const path = [p.clone()], len = .26 + rnd() * .06;
      for (let k = 1; k <= 9; k++) {
        const q = path[k - 1].clone().add(new THREE.Vector3(sgn * .006, -len / 9, -.002));
        pushOut(q, 1.08); if (face(q)) q.x = sgn * RX * .92; if (q.y < -RY * 1.1) q.z = Math.min(q.z, -.02); path.push(q);
      }
      card(path, .022, .012);
    }
    for (let i = 0; i < 40; i++) {
      const ph = .05 + rnd() * .2, path = [scalp(.15, ph * .3, 1.05)];
      const tgtAz = (rnd() < .5 ? -1 : 1) * Math.PI * (.35 + rnd() * .3);
      for (let k = 1; k <= 8; k++) { const f = k / 8; path.push(scalp(.15 + (tgtAz - .15) * f, ph * .3 + f * Math.PI * .42, 1.06 + f * .02)); }
      card(path, .03, .022);
    }
  } else if (style === 'short' || style === 'bun') {
    const count = style === 'bun' ? 120 : 340;
    for (let i = 0; i < count; i++) {
      const az = (rnd() * 2 - 1) * Math.PI, ph = Math.PI * (.03 + rnd() * (Math.abs(az) < Math.PI * .45 ? .32 : Math.abs(az) > Math.PI * .8 ? .56 : .4));
      const p = scalp(az, ph, 1.035), path = [p.clone()];
      const front = Math.cos(az) > .2 && ph < Math.PI * .3;
      const tgt = male ? (front ? new THREE.Vector3((rnd() - .5) * .8, .7, .25) : new THREE.Vector3(Math.sin(az) * .5 + (rnd() - .5) * .6, ph < Math.PI * .25 ? .3 : -.5, -1 + rnd() * .6)) : new THREE.Vector3(Math.sin(az) * .2, -.4, -1);
      const len = male ? .06 + rnd() * .06 : .06 + rnd() * .05;
      for (let k = 1; k <= 5; k++) {
        const prev = path[k - 1], nrm = prev.clone().normalize();
        const d = tgt.clone().sub(nrm.clone().multiplyScalar(tgt.dot(nrm))).normalize();
        const q = prev.clone().addScaledVector(d, len / 5).addScaledVector(nrm, male ? (front ? .006 : .0035) : .001);
        pushOut(q, 1.035 + k * .004); if (face(q)) q.y = Math.max(q.y, RY * .74); path.push(q);
      }
      card(path, male ? .024 : .02, male ? .01 : .012);
    }
  }
  if (pos.length) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals(); g.add(new THREE.Mesh(geo, cardM));
  }
  return g;
}

// ---------------------------------------------------------------- face
const eyeTexCache = {};
function eyeTexture(iris) {
  if (eyeTexCache[iris]) return eyeTexCache[iris];
  const W = 512, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  x.fillStyle = '#f6f2ee'; x.fillRect(0, 0, W, H);
  const cx = W * .25, cy = H / 2, r = 54;               // u = .25 is the front of a sphere
  const g = x.createRadialGradient(cx, cy, r * .2, cx, cy, r);
  const ic = new THREE.Color(iris), d = ic.clone().multiplyScalar(.45), l = ic.clone().lerp(new THREE.Color('#ffffff'), .25);
  g.addColorStop(0, '#' + l.getHexString()); g.addColorStop(.7, '#' + ic.getHexString()); g.addColorStop(1, '#' + d.getHexString());
  x.fillStyle = g; x.beginPath(); x.ellipse(cx, cy, r, r, 0, 0, Math.PI * 2); x.fill();
  x.strokeStyle = 'rgba(0,0,0,.18)'; x.lineWidth = 1.5;                    // iris fibres
  for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; x.beginPath(); x.moveTo(cx + Math.cos(a) * r * .35, cy + Math.sin(a) * r * .35); x.lineTo(cx + Math.cos(a) * r * .92, cy + Math.sin(a) * r * .92); x.stroke(); }
  x.fillStyle = '#0d0907'; x.beginPath(); x.arc(cx, cy, r * .42, 0, Math.PI * 2); x.fill();
  x.fillStyle = 'rgba(255,255,255,.95)'; x.beginPath(); x.arc(cx + r * .3, cy - r * .3, r * .16, 0, Math.PI * 2); x.fill();
  x.fillStyle = 'rgba(255,255,255,.6)'; x.beginPath(); x.arc(cx - r * .25, cy + r * .28, r * .07, 0, Math.PI * 2); x.fill();
  return (eyeTexCache[iris] = canvasTex(c));
}
const blushTex = radialTex('rgba(255,120,120,.55)', 'rgba(255,120,120,0)');

const _ray = new THREE.Raycaster();
function buildFace(head, a, male, RX, RY, RZ, skinM, skull) {
  const zs = (x, y) => { // depth of the sculpted head surface at (x, y)
    _ray.set(new THREE.Vector3(x, y, 1), new THREE.Vector3(0, 0, -1));
    const h = _ray.intersectObject(skull, false)[0];
    return h ? h.point.z : RZ * Math.sqrt(Math.max(0, 1 - (x / RX) ** 2 - (y / RY) ** 2));
  };
  const browM = std(shadeHex(a.hair, male ? .55 : .7), .7), lashM = std(0x1a1412, .5);
  const lipM = std(male ? 0xb5837a : 0xc0797a, .45), lipM2 = std(male ? 0xbf8d84 : 0xca8584, .45);
  // eyes
  for (const s of [-1, 1]) {
    const ex = s * .036, ey = .013, ez = zs(ex, ey) - .008, rot = s * .3;
    const eye = add(new THREE.SphereGeometry(.0172, 32, 20), new THREE.MeshStandardMaterial({ map: eyeTexture(a.eyes || '#5a3d2b'), roughness: .15 }), ex, ey, ez, head);
    eye.rotation.y = rot;
    // upper lid (skin) + lash line
    const lid = add(new THREE.SphereGeometry(.0181, 24, 12, 0, Math.PI * 2, 0, Math.PI * .35), skinM, ex, ey, ez, head);
    lid.rotation.set(.32, rot, 0);
    const lash = add(new THREE.TorusGeometry(.0178, male ? .001 : .0015, 6, 24, Math.PI * .9), lashM, ex, ey + .001, ez + .004, head);
    lash.rotation.set(-.35, rot, Math.PI * .05);
    if (!male) { const wing = add(new THREE.CylinderGeometry(.0006, .0016, .006, 6), lashM, ex + s * .019, ey + .007, ez + .006, head); wing.rotation.z = -s * 1.0; }
    const low = add(new THREE.SphereGeometry(.0177, 24, 8, 0, Math.PI * 2, Math.PI * .73, Math.PI * .27), skinM, ex, ey, ez, head);
    low.rotation.set(-.2, rot, 0);
    // eyebrow (curved tube)
    const pts = [[.018, .041], [.037, .05], [.057, .043]].map(([x, y]) => new THREE.Vector3(s * x, y, zs(s * x, y) + .0025));
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, male ? .0034 : .0024, 6, false), browM, 0, 0, 0, head);
    // cheek blush
    const bl = add(new THREE.PlaneGeometry(.04, .03), new THREE.MeshBasicMaterial({ map: blushTex, transparent: true, depthWrite: false, opacity: male ? .12 : .32 }), s * .054, -.028, zs(s * .054, -.028) + .002, head);
    bl.rotation.y = s * .55;
  }
  // nose
  const bridge = add(new THREE.CapsuleGeometry(.0055, .026, 4, 10), skinM, 0, -.006, zs(0, -.006) - .001, head); bridge.rotation.x = .3;
  const tip = add(new THREE.SphereGeometry(.0092, 18, 12), skinM, 0, -.023, zs(0, -.023) + .0025, head); tip.scale.set(1.1, .9, .9);
  for (const s of [-1, 1]) { const w = add(new THREE.SphereGeometry(.0068, 12, 8), skinM, s * .0098, -.026, zs(s * .0098, -.026) - .001, head); w.scale.set(1, .8, .8); }
  // lips
  const up = add(new THREE.CapsuleGeometry(.0052, .025, 4, 12), lipM, 0, -.049, zs(0, -.049) + .0015, head); up.rotation.z = Math.PI / 2; up.scale.set(1, 1, .7);
  const lo = add(new THREE.CapsuleGeometry(.0064, .019, 4, 12), lipM2, 0, -.0595, zs(0, -.0595) + .001, head); lo.rotation.z = Math.PI / 2; lo.scale.set(1, 1, .7);
  const line = add(new THREE.TorusGeometry(.017, .0011, 6, 20, Math.PI * .55), std(0x6e3a36, .6), 0, -.0385, zs(0, -.054) + .0045, head);
  line.rotation.z = Math.PI + Math.PI * .225;
}

// ---------------------------------------------------------------- avatar
const shadowTex = radialTex('rgba(40,30,20,.45)', 'rgba(40,30,20,0)');
export function makeAvatar(cfg) {
  const a = { ...DEFAULTS[cfg.body === 'm' ? 'm' : 'f'], ...cfg };
  const male = a.body === 'm';
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const skinM = std(a.skin, .55), topM = std(a.top, .85), botM = std(a.bottom, .85);
  const sleeveM = male ? std(0xf3f0ea, .85) : topM; // long sleeves on both looks
  const shoeM = std(male ? 0x3a2a20 : 0xf6f6f4, male ? .45 : .6);
  const cap = (r, len, m) => new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 16), m);
  const limb = (r1, r2, len, m) => {
    const out = [];
    for (let i = 0; i <= 6; i++) { const t = i / 6 * Math.PI / 2; out.push(new THREE.Vector2(r2 * Math.sin(t) + .0005, -len - r2 * .6 * Math.cos(t))); }
    for (let i = 0; i <= 6; i++) { const t = i / 6 * Math.PI / 2; out.push(new THREE.Vector2(r1 * Math.cos(t) + .0005, r1 * .6 * Math.sin(t))); }
    return new THREE.Mesh(new THREE.LatheGeometry(out, 18), m);
  };
  const J = {};
  const prof = male
    ? [[.001, .9], [.158, .9], [.165, 1.0], [.16, 1.12], [.178, 1.26], [.19, 1.35], [.205, 1.41], [.2, 1.45], [.13, 1.49], [.06, 1.515], [.001, 1.52]]
    : [[.001, .9], [.145, .9], [.15, .98], [.122, 1.1], [.142, 1.24], [.15, 1.31], [.163, 1.38], [.17, 1.425], [.12, 1.465], [.058, 1.495], [.001, 1.5]];
  const tg = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 36), TP = tg.attributes.position;
  for (let i = 0; i < TP.count; i++) { const y = TP.getY(i), f = y < 1.28 ? .7 : lerpA(.7, .5, Math.min(1, (y - 1.28) / .2)); TP.setZ(i, TP.getZ(i) * f); }
  tg.computeVertexNormals();
  const torso = new THREE.Mesh(tg, topM); body.add(torso);
  if (male) {
    const collar = add(new THREE.CylinderGeometry(.075, .085, .06, 16), sleeveM, 0, 1.495, 0, body); collar.scale.z = .85;
    for (const by of [1.32, 1.22, 1.12, 1.02]) add(new THREE.SphereGeometry(.0085, 8, 6), std(0x2e2018, .4), 0, by, ({1.32: .127, 1.22: .125, 1.12: .116, 1.02: .119})[by], body);
  }
  const pprof = male
    ? [[.001, .78], [.09, .785], [.155, .84], [.168, .92], [.163, .97], [.001, .975]]
    : [[.001, .78], [.09, .785], [.148, .84], [.158, .92], [.151, .985], [.155, 1.005], [.152, 1.025], [.001, 1.03]];
  const pel = new THREE.Mesh(new THREE.LatheGeometry(pprof.map(([r, y]) => new THREE.Vector2(r, y)), 36), botM);
  pel.scale.z = .72; body.add(pel);
  if (!male) { const btn = add(new THREE.SphereGeometry(.007, 8, 6), std(0xc9a46a, .3, { metalness: .6 }), 0, 1.005, .11, body); }
  J.legs = [-1, 1].map(s => {
    const hipJ = new THREE.Group(); hipJ.position.set(s * (male ? .092 : .085), .92, 0); body.add(hipJ);
    hipJ.add(limb(male ? .09 : .085, male ? .07 : .064, .42, botM));
    const knee = new THREE.Group(); knee.position.y = -.42; hipJ.add(knee);
    add(new THREE.SphereGeometry(male ? .07 : .064, 16, 12), botM, 0, 0, 0, knee);
    knee.add(limb(male ? .066 : .06, male ? .05 : .045, .4, botM));
    const shoe = cap(.046, .13, shoeM); shoe.rotation.x = Math.PI / 2; shoe.scale.set(1, 1, .78); shoe.position.set(0, -.44, .04); knee.add(shoe);
    if (!male) add(new THREE.BoxGeometry(.1, .018, .24), std(0xdedbd6), 0, -.474, .04, knee);
    return { hipJ, knee };
  });
  J.arms = [-1, 1].map(s => {
    const sh = new THREE.Group(); sh.position.set(s * (male ? .198 : .168), 1.405, 0); sh.rotation.z = s * .08; body.add(sh);
    add(new THREE.SphereGeometry(male ? .054 : .046, 18, 14), sleeveM, 0, 0, 0, sh);
    sh.add(limb(male ? .054 : .046, male ? .043 : .036, .29, sleeveM));
    const el = new THREE.Group(); el.position.y = -.29; sh.add(el);
    add(new THREE.SphereGeometry(male ? .043 : .036, 14, 10), sleeveM, 0, 0, 0, el);
    el.add(limb(male ? .042 : .035, male ? .034 : .028, .235, sleeveM));
    add(new THREE.CylinderGeometry(male ? .03 : .025, male ? .029 : .024, .03, 12), skinM, 0, -.255, 0, el);
    const hand = add(new THREE.SphereGeometry(.04, 16, 12), skinM, 0, -.295, .004, el); hand.scale.set(.7, 1.25, .48);
    const thumb = add(new THREE.CapsuleGeometry(.0105, .022, 4, 8), skinM, -s * .02, -.285, .018, el); thumb.rotation.z = s * .5;
    return { sh, el, s };
  });
  // neck + head
  add(new THREE.CylinderGeometry(.046, .052, .12, 14), skinM, 0, 1.53, .005, body);
  const head = new THREE.Group(); head.position.set(0, 1.665, .012); body.add(head); J.head = head;
  const hr = .118, RX = hr * .9, RY = hr * 1.1, RZ = hr * .98;
  // one smooth sculpted head: ellipsoid narrowed into cheeks, jaw and chin (no seams)
  const hg = new THREE.SphereGeometry(hr, 64, 48), P = hg.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i); v.x *= .9; v.y *= 1.1; v.z *= .98;
    const ty = v.y / RY;
    if (ty < 0) {
      const t = -ty, front = Math.max(0, v.z / RZ);
      v.x *= 1 - (male ? .2 : .27) * t * t;                       // jaw narrows toward the chin
      v.z *= 1 - .12 * t * t * (1 - front);                        // flatter under the jaw at the back
      v.z += front * t * t * hr * (male ? .1 : .08);               // chin comes forward
      v.y -= front * t * t * hr * .02;
    } else { v.z += Math.max(0, v.z / RZ) * ty * hr * .02; }       // gentle forehead
    if (v.z > 0) { const cx = Math.abs(v.x) / RX, cyy = v.y / RY; v.z += hr * .045 * Math.exp(-((cx - .52) ** 2 + (cyy + .18) ** 2) / .03) * (v.z / RZ); } // cheekbones
    P.setXYZ(i, v.x, v.y, v.z);
  }
  hg.computeVertexNormals();
  const skull = new THREE.Mesh(hg, skinM); head.add(skull); skull.updateMatrixWorld(true);
  for (const s of [-1, 1]) {
    const e = add(new THREE.SphereGeometry(.026, 14, 10), skinM, s * RX * .97, -.008, -.008, head); e.scale.set(.42, 1.08, .78); e.rotation.y = s * .35;
    const lobe = add(new THREE.SphereGeometry(.011, 10, 8), skinM, s * RX * .99, -.034, -.002, head); lobe.scale.set(.6, 1, .8);
  }
  buildFace(head, a, male, RX, RY, RZ, skinM, skull);
  if (a.style !== 'none') head.add(buildHair(a.style, male, a.hair, hr, RX, RY, RZ));
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(.9, .9), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = .013;
  root.userData = { J, body, shadow: sh, walk: 0, speed: 0, state: 'idle', danceT: 0 };
  return root;
}

export function pose(av, dt, t) {
  const u = av.userData, J = u.J, k = Math.min(1, dt * 10);
  let tgt; const st = u.state;
  if (st === 'sit') {
    tgt = { hip: [-1.5, -1.5], knee: [1.5, 1.5], sh: [-.45, -.45], shz: 0, el: [-.85, -.85], y: -.385, bodyRZ: 0, bodyRX: 0, headRX: -.05 };
  } else if (st === 'dance') {
    const d = u.danceT * 5.2, b = Math.sin(d);
    tgt = { hip: [-.25 * Math.max(0, b), -.25 * Math.max(0, -b)], knee: [.4 * Math.max(0, b), .4 * Math.max(0, -b)],
      sh: [-.3 + .25 * Math.sin(d * .5), -.3 - .25 * Math.sin(d * .5)], shz: 1.05 + .35 * Math.sin(d), el: [-1.1, -1.1],
      y: -Math.abs(Math.sin(d)) * .05, bodyRZ: Math.sin(d * .5) * .12, bodyRX: 0, headRX: Math.sin(d) * .08 };
  } else {
    const w = u.walk, sp = u.speed;
    tgt = { hip: [-Math.sin(w) * .55 * sp, Math.sin(w) * .55 * sp], knee: [(.15 + .55 * Math.max(0, Math.sin(w + 1.6))) * sp, (.15 + .55 * Math.max(0, -Math.sin(w + 1.6))) * sp],
      sh: [Math.sin(w) * .45 * sp, -Math.sin(w) * .45 * sp], shz: 0, el: [-.25 - .2 * sp, -.25 - .2 * sp],
      y: Math.abs(Math.sin(w)) * .035 * sp, bodyRZ: 0, bodyRX: .05 * sp, headRX: 0 };
    tgt.sh[0] += Math.sin(t * 1.6) * .03 * (1 - sp); tgt.sh[1] -= Math.sin(t * 1.6) * .03 * (1 - sp);
  }
  J.legs.forEach((l, i) => { l.hipJ.rotation.x = lerpA(l.hipJ.rotation.x, tgt.hip[i], k); l.knee.rotation.x = lerpA(l.knee.rotation.x, tgt.knee[i], k); });
  J.arms.forEach((a, i) => { a.sh.rotation.x = lerpA(a.sh.rotation.x, tgt.sh[i], k); a.sh.rotation.z = lerpA(a.sh.rotation.z, a.s * (.1 + tgt.shz), k); a.el.rotation.x = lerpA(a.el.rotation.x, tgt.el[i], k); });
  u.body.position.y = lerpA(u.body.position.y, tgt.y, k);
  u.body.rotation.z = lerpA(u.body.rotation.z, tgt.bodyRZ, k); u.body.rotation.x = lerpA(u.body.rotation.x, tgt.bodyRX, k);
  J.head.rotation.x = lerpA(J.head.rotation.x, tgt.headRX, k);
  u.body.scale.set(1, 1 + Math.sin(t * 2.2) * .008, 1);
  u.shadow.position.x = av.position.x; u.shadow.position.z = av.position.z;
  u.shadow.scale.setScalar(st === 'sit' ? 1.3 : 1);
}
