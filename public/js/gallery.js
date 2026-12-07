import * as THREE from 'three';

const $ = id => document.getElementById(id);
const id = location.pathname.split('/').filter(Boolean).pop();

// ---------- helpers ----------
function textTexture(lines, w, h, opt = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.fillStyle = opt.bg || '#f4efe8'; x.fillRect(0, 0, w, h);
  x.fillStyle = opt.fg || '#1b1620'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const total = lines.length; let y = h / 2 - ((total - 1) * (opt.lh || 40)) / 2;
  lines.forEach(l => { x.font = l.font; x.fillStyle = l.color || opt.fg || '#1b1620'; x.fillText(l.text, w / 2, y); y += opt.lh || 40; });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function wrap(text, font, maxW) {
  const x = document.createElement('canvas').getContext('2d'); x.font = font;
  const words = String(text).split(/\s+/), out = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (x.measureText(t).width > maxW && cur) { out.push(cur); cur = w; } else cur = t; }
  if (cur) out.push(cur); return out.slice(0, 3);
}
function nameSprite(name) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 80;
  const x = c.getContext('2d'); x.font = '600 34px system-ui,sans-serif';
  const w = Math.min(240, x.measureText(name).width + 40);
  x.fillStyle = 'rgba(15,12,17,.75)'; x.beginPath(); x.roundRect((256 - w) / 2, 14, w, 52, 26); x.fill();
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name, 128, 41);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false }));
  s.scale.set(1.6, .5, 1); s.renderOrder = 10; return s;
}

// ---------- load gift ----------
let gift;
try {
  const r = await fetch('/api/gifts/' + encodeURIComponent(id));
  if (!r.ok) throw 0; gift = await r.json();
} catch (e) { $('err').style.display = 'grid'; $('intro').style.display = 'none'; throw e; }

document.title = `${gift.from} & ${gift.to} · Our Museum`;
$('iFrom').textContent = gift.from; $('iTo').textContent = gift.to;

const photos = gift.photos;
let loaded = 0;
await Promise.all(photos.map(p => new Promise(ok => {
  const img = new Image(); img.crossOrigin = 'anonymous';
  img.onload = img.onerror = () => { p.img = img; p.aspect = (img.width / img.height) || 1; loaded++; $('prog').style.width = (loaded / photos.length * 100) + '%'; ok(); };
  img.src = p.src;
})));
const faceImgs = { from: null, to: null };
await Promise.all(['from', 'to'].map(k => new Promise(ok => {
  const src = gift.avatars && gift.avatars[k] && gift.avatars[k].faceSrc; if (!src) return ok();
  const img = new Image(); img.onload = () => { faceImgs[k] = img; ok(); }; img.onerror = () => ok(); img.src = src;
})));
$('prog').style.width = '100%'; $('enter').style.display = 'inline-block';

// ---------- scene ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x120d14);
scene.fog = new THREE.Fog(0x120d14, 14, 46);
const camera = new THREE.PerspectiveCamera(60, 1, .1, 100);

scene.add(new THREE.HemisphereLight(0xfff1e6, 0x2a1d2c, 1.7));
const sun = new THREE.DirectionalLight(0xffe9d6, 1.1); sun.position.set(2, 8, 4); scene.add(sun);

const HALL_START = 6, W = 8, H = 5;
const n = photos.length;
const L = Math.max(16, Math.ceil(n / 2) * 6 + 8);       // hall ends at z = -L
const CIN_D = 12, CIN_W = 12;                            // cinema room
const mat = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); scene.add(o); return o; };

// floor with soft grid
const fc = document.createElement('canvas'); fc.width = fc.height = 256;
{ const x = fc.getContext('2d'); x.fillStyle = '#e8e1d7'; x.fillRect(0, 0, 256, 256); x.strokeStyle = '#d3cabd'; x.lineWidth = 3; x.strokeRect(0, 0, 256, 256); }
const ft = new THREE.CanvasTexture(fc); ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.repeat.set(W / 2, (L + HALL_START) / 2); ft.colorSpace = THREE.SRGBColorSpace;
add(new THREE.PlaneGeometry(W, L + HALL_START), new THREE.MeshLambertMaterial({ map: ft }), 0, 0, (HALL_START - L) / 2).rotation.x = -Math.PI / 2;
// ceiling
add(new THREE.PlaneGeometry(W, L + HALL_START), mat(0x15111a), 0, H, (HALL_START - L) / 2).rotation.x = Math.PI / 2;
// walls
const wallM = mat(0x17121b);
add(new THREE.BoxGeometry(.3, H, L + HALL_START), wallM, -W / 2 - .15, H / 2, (HALL_START - L) / 2);
add(new THREE.BoxGeometry(.3, H, L + HALL_START), wallM, W / 2 + .15, H / 2, (HALL_START - L) / 2);
add(new THREE.BoxGeometry(W + .6, H, .3), wallM, 0, H / 2, HALL_START + .15);
// end wall with doorway
const DOOR = 3.4, seg = (W - DOOR) / 2;
add(new THREE.BoxGeometry(seg, H, .3), wallM, -(DOOR / 2 + seg / 2), H / 2, -L);
add(new THREE.BoxGeometry(seg, H, .3), wallM, (DOOR / 2 + seg / 2), H / 2, -L);
add(new THREE.BoxGeometry(DOOR, H - 3.6, .3), wallM, 0, 3.6 + (H - 3.6) / 2, -L);
// warm door glow
const glow = add(new THREE.PlaneGeometry(DOOR + .3, 3.7), new THREE.MeshBasicMaterial({ color: 0xff8fa8, transparent: true, opacity: .09 }), 0, 1.85, -L + .2);

// cinema room
const cz = -L - CIN_D / 2;
add(new THREE.PlaneGeometry(CIN_W, CIN_D), mat(0x3a1621), 0, 0, cz).rotation.x = -Math.PI / 2;
add(new THREE.PlaneGeometry(CIN_W, CIN_D), mat(0x0c090e), 0, H, cz).rotation.x = Math.PI / 2;
add(new THREE.BoxGeometry(.3, H, CIN_D), wallM, -CIN_W / 2 - .15, H / 2, cz);
add(new THREE.BoxGeometry(.3, H, CIN_D), wallM, CIN_W / 2 + .15, H / 2, cz);
add(new THREE.BoxGeometry(CIN_W + .6, H, .3), wallM, 0, H / 2, -L - CIN_D - .15);
// screen + slideshow
const SW = 7, SH = SW * 9 / 16;
const sc = document.createElement('canvas'); sc.width = 1280; sc.height = 720;
const sx = sc.getContext('2d'); const stex = new THREE.CanvasTexture(sc); stex.colorSpace = THREE.SRGBColorSpace;
add(new THREE.BoxGeometry(SW + .3, SH + .3, .1), mat(0x050407), 0, 2.9, -L - CIN_D + .02);
add(new THREE.PlaneGeometry(SW, SH), new THREE.MeshBasicMaterial({ map: stex }), 0, 2.9, -L - CIN_D + .09);
// bench
add(new THREE.BoxGeometry(3.2, .45, .9), mat(0x4a2a35), 0, .25, -L - 7);
add(new THREE.BoxGeometry(3.2, .9, .2), mat(0x4a2a35), 0, .7, -L - 7.5);
// cinema lights
const pl = new THREE.PointLight(0xff9db5, 35, 16, 2); pl.position.set(0, 4, cz); scene.add(pl);
// hall lights
for (let z = 2; z > -L; z -= 8) { const p = new THREE.PointLight(0xffe2c4, 28, 14, 2); p.position.set(0, 4.4, z); scene.add(p); }

// plaque near the entrance
{
  const lines = [{ text: 'For ' + gift.to, font: '600 64px Georgia,serif' }];
  if (gift.plaque) wrap(gift.plaque, 'italic 34px Georgia,serif', 520).forEach(t => lines.push({ text: t, font: 'italic 34px Georgia,serif', color: '#6b5560' }));
  lines.push({ text: 'with love, ' + gift.from, font: '30px Georgia,serif', color: '#b0476a' });
  const t = textTexture(lines, 640, 380, { lh: 58 });
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.3, .1), mat(0x201a24)));
  const p = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 1.2), new THREE.MeshBasicMaterial({ map: t })); p.position.z = .06; g.add(p);
  g.position.set(-W / 2 + .1, 2.4, -1); g.rotation.y = Math.PI / 2; scene.add(g);
}

// photo frames
const pickables = [];
photos.forEach((p, i) => {
  const left = i % 2 === 0, k = Math.floor(i / 2), z = -5 - k * 6;
  const maxW = 2.7, maxH = 2.3;
  let w = maxW, h = w / p.aspect; if (h > maxH) { h = maxH; w = h * p.aspect; }
  const tex = new THREE.Texture(p.img); tex.needsUpdate = true; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(w + .28, h + .28, .1), mat(0xd9b27c)));
  const inner = new THREE.Mesh(new THREE.BoxGeometry(w + .14, h + .14, .12), mat(0x0d0a0f)); g.add(inner);
  const pic = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex })); pic.position.z = .07; pic.userData.i = i; g.add(pic); pickables.push(pic);
  if (p.caption) {
    const lines = wrap(p.caption, '30px Georgia,serif', 420).map(t => ({ text: t, font: 'italic 30px Georgia,serif' }));
    const ct = textTexture(lines, 480, 40 + lines.length * 40, { lh: 40 });
    const ch = (40 + lines.length * 40) / 480 * 1.5;
    const cap = new THREE.Mesh(new THREE.PlaneGeometry(1.5, ch), new THREE.MeshBasicMaterial({ map: ct }));
    cap.position.set(0, -(h / 2) - .3 - ch / 2, .06); g.add(cap);
  }
  g.position.set(left ? -W / 2 + .06 : W / 2 - .06, 2.35, z);
  g.rotation.y = left ? Math.PI / 2 : -Math.PI / 2; scene.add(g);
  // little spotlight glow on the wall
  const gl = new THREE.Mesh(new THREE.PlaneGeometry(w + 1.2, h + 1.2), new THREE.MeshBasicMaterial({ color: 0xffe2c4, transparent: true, opacity: .06 }));
  gl.position.z = .03; g.add(gl);
});

// ---------- people ----------
// Head texture: the customer's face photo is feathered into their skin colour and wrapped on the front of the head.
function headTexture(img, skin) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const x = c.getContext('2d'); x.fillStyle = skin; x.fillRect(0, 0, 1024, 512);
  const D = 330, cx = 256, cy = 262;               // u = .25 is the front of a three.js sphere
  const t = document.createElement('canvas'); t.width = t.height = D;
  const tx = t.getContext('2d'); tx.drawImage(img, 0, 0, D, D);
  tx.globalCompositeOperation = 'destination-in';
  const g = tx.createRadialGradient(D / 2, D / 2, D * .30, D / 2, D / 2, D / 2);
  g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  tx.fillStyle = g; tx.fillRect(0, 0, D, D);
  x.drawImage(t, cx - D / 2, cy - D / 2);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; return tex;
}
// Real 3D face: MediaPipe's 468 landmarks (x, y, depth) become a mesh with the photo as its texture.
const OVAL = [10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109];
function faceMesh3D(m, img, hr, rx, ry, rz) {
  const N = 468, X = i => m[i * 3], Y = i => m[i * 3 + 1], Z = i => m[i * 3 + 2];
  let minx = 9, maxx = -9, miny = 9, maxy = -9, zRef = 0;
  OVAL.forEach(i => { minx = Math.min(minx, X(i)); maxx = Math.max(maxx, X(i)); miny = Math.min(miny, Y(i)); maxy = Math.max(maxy, Y(i)); zRef += Z(i) / OVAL.length; });
  const Wn = maxx - minx, cx = (minx + maxx) / 2, cy = (miny + maxy) / 2, sc = (1.5 * rx) / Wn;
  const pos = new Float32Array(N * 3), uv = new Float32Array(N * 2), col = new Float32Array(N * 4), pts = [];
  const poly = OVAL.map(i => [X(i), Y(i)]);
  const segDist = (px, py) => { let best = 9; for (let k = 0; k < poly.length; k++) { const [ax, ay] = poly[k], [bx, by] = poly[(k + 1) % poly.length]; const dx = bx - ax, dy = by - ay; const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy))); best = Math.min(best, Math.hypot(px - ax - t * dx, py - ay - t * dy)); } return best; };
  const inside = (px, py) => { let c = false; for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) { const [ax, ay] = poly[a], [bx, by] = poly[b]; if ((ay > py) !== (by > py) && px < (bx - ax) * (py - ay) / (by - ay) + ax) c = !c; } return c; };
  for (let i = 0; i < N; i++) {
    const wx = (X(i) - cx) * sc, wy = -(Y(i) - cy) * sc;
    const surf = rz * Math.sqrt(Math.max(.06, 1 - (wx / rx) ** 2 - (wy / ry) ** 2));
    const relief = -(Z(i) - zRef) * sc * .65;
    pos.set([wx, wy, surf + relief + .004], i * 3); uv.set([X(i), 1 - Y(i)], i * 2);
    const a = Math.min(1, segDist(X(i), Y(i)) / (Wn * .11)); col.set([1, 1, 1, a * a * (3 - 2 * a)], i * 4);
    pts.push([X(i), Y(i)]);
  }
  const tri = window.Delaunator.from(pts).triangles, idx = [];
  for (let t = 0; t < tri.length; t += 3) {
    const a = tri[t], b = tri[t + 1], c = tri[t + 2];
    const mx = (X(a) + X(b) + X(c)) / 3, my = (Y(a) + Y(b) + Y(c)) / 3;
    if (!inside(mx, my)) continue;
    if (Math.max(Math.hypot(X(a) - X(b), Y(a) - Y(b)), Math.hypot(X(b) - X(c), Y(b) - Y(c)), Math.hypot(X(a) - X(c), Y(a) - Y(c))) > Wn * .4) continue;
    idx.push(a, b, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  geo.setIndex(idx); geo.computeVertexNormals();
  const tex = new THREE.Texture(img); tex.needsUpdate = true; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const mm = new THREE.MeshLambertMaterial({ map: tex, vertexColors: true, transparent: true, side: THREE.DoubleSide });
  mm.polygonOffset = true; mm.polygonOffsetFactor = -2;
  return new THREE.Mesh(geo, mm);
}
function person(a, faceImg) {
  const g = new THREE.Group(), m = c => mat(c);
  const col = v => new THREE.Color(v);
  const part = (geo, c, x, y, z) => { const o = new THREE.Mesh(geo, m(c)); o.position.set(x, y, z); g.add(o); return o; };
  part(new THREE.CylinderGeometry(.27, .3, .8, 14), col(a.top), 0, 1.15, 0);
  part(new THREE.CylinderGeometry(.09, .1, .2, 10), col(a.skin), 0, 1.6, 0);
  // head
  const hr = faceImg ? .3 : .24;
  const hasMesh = !!(faceImg && a.mesh && window.Delaunator);
  const headMat = faceImg && !hasMesh ? new THREE.MeshLambertMaterial({ map: headTexture(faceImg, a.skin) }) : m(col(a.skin));
  const head = new THREE.Mesh(new THREE.SphereGeometry(hr, 40, 28), headMat);
  head.scale.set(.92, 1.12, 1); head.position.set(0, 1.62 + hr * 1.12, 0); g.add(head);
  const hy = head.position.y;
  if (hasMesh) { const fm = faceMesh3D(a.mesh, faceImg, hr, hr * .92, hr * 1.12, hr); fm.position.set(0, hy, 0); g.add(fm); }
  // hair
  const hairM = m(col(a.hair));
  if (a.style !== 'none') {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(hr * 1.06, 32, 20, 0, Math.PI * 2, 0, Math.PI * (faceImg ? .36 : .55)), hairM);
    cap.scale.set(.92, 1.12, 1); cap.position.set(0, hy + .005, faceImg ? -.025 : -.02); cap.rotation.x = faceImg ? -.32 : 0; g.add(cap);
    if (faceImg) { // cover the back of the head
      const back = new THREE.Mesh(new THREE.SphereGeometry(hr * 1.05, 32, 20, Math.PI * .5 + .82, Math.PI * 2 - 1.64, Math.PI * .08, Math.PI * .66), hairM);
      back.scale.set(.92, 1.12, 1); back.position.set(0, hy, -.01); g.add(back);
    }
  }
  if (a.style === 'long') { const h = new THREE.Mesh(new THREE.BoxGeometry(hr * 1.9, .62, .14), hairM); h.position.set(0, hy - .22, -hr * .85); g.add(h); }
  if (a.style === 'bun') { const h = new THREE.Mesh(new THREE.SphereGeometry(hr * .42, 16, 12), hairM); h.position.set(0, hy + hr * 1.1, -hr * .45); g.add(h); }
  if (!faceImg) {
    part(new THREE.SphereGeometry(.03, 8, 8), 0x111111, -.08, hy + .02, .22);
    part(new THREE.SphereGeometry(.03, 8, 8), 0x111111, .08, hy + .02, .22);
  }
  g.userData.headY = hy + hr * 1.12;
  const limb = (x, y, r, len, c) => { const p = new THREE.Group(); p.position.set(x, y, 0); const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), m(c)); o.position.y = -len / 2; p.add(o); g.add(p); return p; };
  g.userData.arms = [limb(-.38, 1.5, .07, .7, col(a.top)), limb(.38, 1.5, .07, .7, col(a.top))];
  g.userData.legs = [limb(-.14, .78, .1, .78, col(a.bottom)), limb(.14, .78, .1, .78, col(a.bottom))];
  return g;
}
const me = person(gift.avatars.to, faceImgs.to);
const buddy = person(gift.avatars.from, faceImgs.from);
const meL = nameSprite(gift.to), buL = nameSprite(gift.from);
meL.position.y = me.userData.headY + .35; buL.position.y = buddy.userData.headY + .35; me.add(meL); buddy.add(buL);
scene.add(me, buddy);
me.position.set(-.4, 0, 2.2); buddy.position.set(1.5, 0, -1.2); buddy.rotation.y = Math.PI * .85;
let myFace = 0;

// ---------- controls ----------
let yaw = 0, pitch = .28;
const keys = new Set(); let stick = { x: 0, y: 0 };
addEventListener('keydown', e => { keys.add(e.key.toLowerCase()); if (e.key === 'Escape') closeLB(); });
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));

const stickEl = $('stick'), knob = $('knob'); let stickId = null;
stickEl.addEventListener('pointerdown', e => { stickId = e.pointerId; stickEl.setPointerCapture(e.pointerId); mvStick(e); e.stopPropagation(); });
stickEl.addEventListener('pointermove', e => { if (e.pointerId === stickId) mvStick(e); });
const endStick = e => { if (e.pointerId === stickId) { stickId = null; stick = { x: 0, y: 0 }; knob.style.transform = ''; } };
stickEl.addEventListener('pointerup', endStick); stickEl.addEventListener('pointercancel', endStick);
function mvStick(e) {
  const r = stickEl.getBoundingClientRect(); let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
  const d = Math.hypot(dx, dy), max = 50; if (d > max) { dx *= max / d; dy *= max / d; }
  stick = { x: dx / max, y: dy / max }; knob.style.transform = `translate(${dx}px,${dy}px)`;
}

if (location.search.includes('debug')) window.__cam = { set yaw(v) { yaw = v; }, set pitch(v) { pitch = v; } };
const cv = $('c'); let drag = null;
cv.addEventListener('pointerdown', e => { drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now() }; cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  yaw -= (e.clientX - drag.x) * .006; pitch = Math.min(.9, Math.max(.05, pitch + (e.clientY - drag.y) * .004));
  drag.x = e.clientX; drag.y = e.clientY;
});
cv.addEventListener('pointerup', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const moved = Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy), dt = performance.now() - drag.t; drag = null;
  if (moved < 8 && dt < 500) pick(e.clientX, e.clientY);
});
cv.addEventListener('pointercancel', () => drag = null);

const ray = new THREE.Raycaster();
function pick(cx, cy) {
  ray.setFromCamera(new THREE.Vector2(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1), camera);
  const hit = ray.intersectObjects(pickables)[0];
  if (hit) openLB(hit.object.userData.i);
}
function openLB(i) { $('lbImg').src = photos[i].src; $('lbCap').textContent = photos[i].caption || ''; $('lb').classList.add('on'); }
function closeLB() { $('lb').classList.remove('on'); }
$('lb').addEventListener('click', closeLB);

// collision
function ok(x, z) {
  if (z > HALL_START - 2.5) return false;
  if (z > -L + .6) return Math.abs(x) <= W / 2 - .7;
  if (z > -L - .6) return Math.abs(x) <= DOOR / 2 - .35;
  if (Math.abs(x) < 1.9 && z < -L - 6.2) return false;   // bench
  return Math.abs(x) <= CIN_W / 2 - .8 && z >= -L - CIN_D + 2.2;
}
function clampCam(v) {
  if (v.z > -L - .2) { v.x = Math.min(W / 2 - .3, Math.max(-W / 2 + .3, v.x)); v.z = Math.min(HALL_START - .3, v.z); }
  else { v.x = Math.min(CIN_W / 2 - .3, Math.max(-CIN_W / 2 + .3, v.x)); }
  v.y = Math.min(H - .3, v.y); return v;
}

// ---------- slideshow ----------
let slide = 0, slideT = 0, prevSlide = -1, fade = 1;
function drawSlide(idx, alpha) {
  const p = photos[idx]; if (!p || !p.img) return;
  sx.globalAlpha = alpha;
  const s = Math.min(1280 / p.img.width, 720 / p.img.height), w = p.img.width * s, h = p.img.height * s;
  sx.drawImage(p.img, (1280 - w) / 2, (720 - h) / 2, w, h);
  sx.globalAlpha = 1;
}
sx.fillStyle = '#000'; sx.fillRect(0, 0, 1280, 720); drawSlide(0, 1); stex.needsUpdate = true;

// ---------- loop ----------
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

let started = false, walkT = 0, last = performance.now();
const camPos = new THREE.Vector3(0, 3, 6.5), tmp = new THREE.Vector3();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(.05, (now - last) / 1000); last = now;

  if (started && !$('lb').classList.contains('on')) {
    let f = 0, r = 0;
    if (keys.has('w') || keys.has('arrowup')) f += 1; if (keys.has('s') || keys.has('arrowdown')) f -= 1;
    if (keys.has('d')) r += 1; if (keys.has('a')) r -= 1;
    if (keys.has('arrowleft')) yaw += 1.8 * dt; if (keys.has('arrowright')) yaw -= 1.8 * dt;
    if (keys.has('q')) yaw += 1.8 * dt; if (keys.has('e')) yaw -= 1.8 * dt;
    f += -stick.y; r += stick.x;
    const mag = Math.min(1, Math.hypot(f, r));
    if (mag > .05) {
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
      let dx = fx * f + rx * r, dz = fz * f + rz * r; const d = Math.hypot(dx, dz); dx /= d; dz /= d;
      const sp = (keys.has('shift') ? 6 : 3.6) * mag * dt;
      const nx = me.position.x + dx * sp, nz = me.position.z + dz * sp;
      if (ok(nx, me.position.z)) me.position.x = nx;
      if (ok(me.position.x, nz)) me.position.z = nz;
      myFace = Math.atan2(dx, dz); walkT += dt * 9 * mag;
    }
    var moving = mag > .05;
  }
  // smooth turn
  let dA = ((myFace - me.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI; me.rotation.y += dA * Math.min(1, dt * 12);

  // buddy walks beside you (to your right), turning to face you when you stop
  const rx = Math.cos(yaw), rz = -Math.sin(yaw);
  const tx = me.position.x + rx * 1.5, tz = me.position.z + rz * 1.5 - Math.cos(yaw) * .4;
  const bx = tx - buddy.position.x, bz = tz - buddy.position.z, bd = Math.hypot(bx, bz);
  let buMoving = false;
  if (bd > .25) {
    const sp = Math.min(5, bd * 2.4 + .6) * dt, nx = buddy.position.x + bx / bd * sp, nz = buddy.position.z + bz / bd * sp;
    if (ok(nx, buddy.position.z)) buddy.position.x = nx; if (ok(buddy.position.x, nz)) buddy.position.z = nz; buMoving = true;
    var buFace = Math.atan2(bx, bz);
  } else { buFace = Math.atan2(me.position.x - buddy.position.x, me.position.z - buddy.position.z); }
  { let d2 = ((buFace - buddy.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI; buddy.rotation.y += d2 * Math.min(1, dt * 8); }
  // limb swing
  const swing = (g, on, t) => { const a = on ? Math.sin(t) * .7 : 0; g.userData.legs[0].rotation.x = a; g.userData.legs[1].rotation.x = -a; g.userData.arms[0].rotation.x = -a * .8; g.userData.arms[1].rotation.x = a * .8; };
  swing(me, !!moving, walkT); swing(buddy, buMoving, performance.now() / 110);
  me.position.y = moving ? Math.abs(Math.sin(walkT)) * .04 : 0;

  // camera
  const dist = 4.2, ch = 1.6 + pitch * 4.2;
  tmp.set(me.position.x + Math.sin(yaw) * dist * Math.cos(pitch * .6), ch, me.position.z + Math.cos(yaw) * dist * Math.cos(pitch * .6));
  clampCam(tmp); camPos.lerp(tmp, 1 - Math.pow(.0005, dt)); camera.position.copy(camPos);
  camera.lookAt(me.position.x, 1.4, me.position.z);

  // slideshow
  slideT += dt;
  if (photos.length > 1 && slideT > 4) { slideT = 0; prevSlide = slide; slide = (slide + 1) % photos.length; fade = 0; }
  if (fade < 1) { fade = Math.min(1, fade + dt / .8); sx.fillStyle = '#000'; sx.fillRect(0, 0, 1280, 720); drawSlide(prevSlide, 1 - fade); drawSlide(slide, fade); stex.needsUpdate = true; }

  // final message
  const inCinema = me.position.z < -L - 2;
  $('msg').classList.toggle('on', started && inCinema);
  glow.material.opacity = .08 + Math.sin(now / 600) * .03;

  renderer.render(scene, camera);
}
requestAnimationFrame(loop);

// ---------- start ----------
$('msgText').textContent = gift.message || 'Every picture here is a memory of us.';
$('msgFrom').textContent = '— ' + gift.from;
$('enter').onclick = () => {
  started = true; $('intro').classList.add('hide');
  setTimeout(() => $('hint').classList.add('off'), 7000);
};
