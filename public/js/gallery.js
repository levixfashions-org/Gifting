import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const $ = id => document.getElementById(id);
const gid = location.pathname.split('/').filter(Boolean).pop();
const DEBUG = location.search.includes('debug');

// ======================================================================
// helpers
// ======================================================================
function canvasTex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
function wrap(text, font, maxW, maxLines = 3) {
  const x = document.createElement('canvas').getContext('2d'); x.font = font;
  const words = String(text).split(/\s+/), out = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (x.measureText(t).width > maxW && cur) { out.push(cur); cur = w; } else cur = t; }
  if (cur) out.push(cur); return out.slice(0, maxLines);
}
function radialTex(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)', size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'), g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner); g.addColorStop(1, outer); x.fillStyle = g; x.fillRect(0, 0, size, size);
  return canvasTex(c);
}
const lerpA = (a, b, t) => a + (b - a) * t;
const std = (color, rough = .8, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra });

// ======================================================================
// load gift
// ======================================================================
let gift;
try {
  const r = await fetch('/api/gifts/' + encodeURIComponent(gid));
  if (!r.ok) throw 0; gift = await r.json();
} catch (e) { $('err').style.display = 'grid'; $('intro').style.display = 'none'; throw e; }

document.title = `For ${gift.to} · Our Museum`;
$('iFrom').textContent = gift.from; $('iTo').textContent = gift.to;

const photos = gift.photos;
let loaded = 0; const total = photos.length + 2;
const tick = () => { loaded++; $('prog').style.width = Math.min(100, loaded / total * 100) + '%'; };
await Promise.all(photos.map(p => new Promise(ok => {
  const img = new Image();
  img.onload = img.onerror = () => { p.img = img; p.aspect = (img.width / img.height) || 1; tick(); ok(); };
  img.src = p.src;
})));
const faceImgs = { from: null, to: null };
await Promise.all(['from', 'to'].map(k => new Promise(ok => {
  const src = gift.avatars && gift.avatars[k] && gift.avatars[k].faceSrc; if (!src) { tick(); return ok(); }
  const img = new Image(); img.onload = () => { faceImgs[k] = img; tick(); ok(); }; img.onerror = () => { tick(); ok(); }; img.src = src;
})));

// ======================================================================
// renderer / scene
// ======================================================================
const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xe9e5de);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;
scene.fog = new THREE.Fog(0xe9e5de, 26, 60);
const camera = new THREE.PerspectiveCamera(55, 1, .05, 120);

scene.add(new THREE.HemisphereLight(0xffffff, 0xd8cfc2, .75));
const key = new THREE.DirectionalLight(0xfff4e6, .8); key.position.set(3, 9, 5); scene.add(key);
const fill = new THREE.DirectionalLight(0xfff8f0, .55); fill.position.set(-3, 7, -8); scene.add(fill);

const add = (geo, m, x, y, z, parent = scene) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); parent.add(o); return o; };

// ----- layout -----
const n = photos.length;
const heroCount = Math.min(2, n);
const sideCount = n - heroCount;
const W = 14, H = 5.4, START = 5.6;
const SIDE_Z0 = -6.6, SIDE_STEP = 4.4;
const lastSideZ = sideCount ? SIDE_Z0 - (Math.ceil(sideCount / 2) - 1) * SIDE_STEP : -4;
const L = Math.max(16, -lastSideZ + 8.5);          // end wall at z = -L
const BENCH_Z = -L + 3.6, TV_Y = 2.05;
const obstacles = [];                                // {x0,x1,z0,z1}
const block = (x0, x1, z0, z1) => obstacles.push({ x0, x1, z0, z1 });

// ----- floor -----
{
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d');
  x.fillStyle = '#d9d3c9'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2500; i++) { x.fillStyle = `rgba(${Math.random() < .5 ? '255,255,255' : '120,105,90'},${Math.random() * .05})`; x.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 6, 2 + Math.random() * 6); }
  x.strokeStyle = 'rgba(150,138,122,.35)'; x.lineWidth = 2; x.strokeRect(1, 1, 510, 510);
  const t = canvasTex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(W / 2.4, (L + START) / 2.4);
  add(new THREE.PlaneGeometry(W, L + START), std(0xffffff, .62, { map: t }), 0, 0, (START - L) / 2).rotation.x = -Math.PI / 2;
}
// ----- ceiling (dark, like a gallery) + light tracks -----
add(new THREE.PlaneGeometry(W, L + START), std(0x2a2a2c, .9), 0, H, (START - L) / 2).rotation.x = Math.PI / 2;
const fixtureM = std(0x111111, .4), fixtureGeo = new THREE.CylinderGeometry(.07, .09, .26, 12);
// ----- walls -----
const wallM = std(0xf1eee8, .95, { emissive: 0x4a453e });
add(new THREE.BoxGeometry(.3, H, L + START), wallM, -W / 2 - .15, H / 2, (START - L) / 2);
add(new THREE.BoxGeometry(.3, H, L + START), wallM, W / 2 + .15, H / 2, (START - L) / 2);
add(new THREE.BoxGeometry(W + .6, H, .3), wallM, 0, H / 2, START + .15);
add(new THREE.BoxGeometry(W + .6, H, .3), std(0xe9e3d9, .95, { emissive: 0x3a352e }), 0, H / 2, -L - .15);
// skirting shadow along wall bases (soft contact shadow)
{
  const c = document.createElement('canvas'); c.width = 4; c.height = 128; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, 'rgba(60,45,30,0)'); g.addColorStop(1, 'rgba(60,45,30,.28)');
  x.fillStyle = g; x.fillRect(0, 0, 4, 128);
  const sm = new THREE.MeshBasicMaterial({ map: canvasTex(c), transparent: true, depthWrite: false });
  const len = L + START;
  const l = add(new THREE.PlaneGeometry(len, .6), sm, -W / 2 + .01, .3, (START - L) / 2); l.rotation.y = Math.PI / 2;
  const r = add(new THREE.PlaneGeometry(len, .6), sm, W / 2 - .01, .3, (START - L) / 2); r.rotation.y = -Math.PI / 2;
  add(new THREE.PlaneGeometry(W, .6), sm, 0, .3, -L + .01);
}
const washTex = radialTex('rgba(255,236,205,.95)', 'rgba(255,236,205,0)');
function wash(parent, w, h, y, opacity = .55) { // warm spotlight pool on a wall
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: washTex, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
  m.position.set(0, y, .012); parent.add(m); return m;
}
const floorPoolTex = radialTex('rgba(255,240,215,.5)', 'rgba(255,240,215,0)');
function floorPool(x, z, s) { const m = add(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ map: floorPoolTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .7 }), x, .012, z); m.rotation.x = -Math.PI / 2; }
function fixture(x, z, aimX = 0) { const f = add(fixtureGeo, fixtureM, x, H - .25, z); f.rotation.z = aimX; add(new THREE.BoxGeometry(.05, .2, .05), fixtureM, x, H - .08, z); }

// ----- entrance wall lettering -----
{
  const c = document.createElement('canvas'); c.width = 2048; c.height = 512; const x = c.getContext('2d');
  x.fillStyle = '#1b1a1c'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '200px Georgia, "Times New Roman", serif'; x.fillText('Our Museum', 1024, 200);
  x.font = 'italic 64px Georgia, serif'; x.fillStyle = '#6b6258'; x.fillText(`${gift.from}  &  ${gift.to}`, 1024, 390);
  const m = add(new THREE.PlaneGeometry(7, 1.75), new THREE.MeshBasicMaterial({ map: canvasTex(c), transparent: true }), 0, 3.2, START - .01);
  m.rotation.y = Math.PI;
}

// ======================================================================
// frames
// ======================================================================
const pickables = [], frames = [];
const frameM = std(0xf8f6f1, .5), matteM = std(0xffffff, .9), backM = std(0x111111, .6);
function makeFrame(p, i, maxW, maxH, parent, x, y, z, rotY, tilt, normal) {
  let w = maxW, h = w / p.aspect; if (h > maxH) { h = maxH; w = h * p.aspect; }
  const g = new THREE.Group();
  add(new THREE.BoxGeometry(w + .36, h + .36, .07), frameM, 0, 0, .035, g);              // white frame
  add(new THREE.BoxGeometry(w + .2, h + .2, .072), backM, 0, 0, .037, g);                 // thin black inner edge
  add(new THREE.BoxGeometry(w + .18, h + .18, .074), matteM, 0, 0, .038, g);
  const tex = new THREE.Texture(p.img); tex.needsUpdate = true; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const pic = add(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), 0, 0, .077, g);
  pic.userData.i = i; pickables.push(pic);
  if (p.caption) { // small museum label next to the frame
    const lines = wrap(p.caption, 'italic 34px Georgia,serif', 520, 3);
    const c = document.createElement('canvas'); c.width = 600; c.height = 110 + lines.length * 44; const cx = c.getContext('2d');
    cx.fillStyle = '#fbfaf7'; cx.fillRect(0, 0, c.width, c.height);
    cx.fillStyle = '#9b8f82'; cx.font = '600 22px system-ui,sans-serif'; cx.fillText(`NO. ${String(i + 1).padStart(2, '0')}`, 34, 50);
    cx.fillStyle = '#26231f'; cx.font = 'italic 34px Georgia,serif'; lines.forEach((t, k) => cx.fillText(t, 34, 100 + k * 44));
    const lw = .5, lh = lw * c.height / c.width;
    add(new THREE.BoxGeometry(lw + .02, lh + .02, .015), std(0xdedad3), w / 2 + .2 + lw / 2 + .12, -h / 2 + lh / 2, .008, g);
    add(new THREE.PlaneGeometry(lw, lh), new THREE.MeshBasicMaterial({ map: canvasTex(c) }), w / 2 + .2 + lw / 2 + .12, -h / 2 + lh / 2, .017, g);
  }
  g.position.set(x, y, z); g.rotation.y = rotY; g.rotation.z = tilt; parent.add(g);
  const wp = new THREE.Vector3(); g.updateWorldMatrix(true, false); pic.getWorldPosition(wp);
  frames.push({ i, pos: wp, normal: normal.clone(), w, h, seen: false });
  return { g, w, h };
}

// ----- welcome wall: black wall on a white plinth with the first photos -----
const WZ = -3.1;
{
  const ww = heroCount > 1 ? 6.6 : 4.2;
  add(new THREE.BoxGeometry(ww + .8, .32, 1.9), std(0xf7f5f1, .7), 0, .16, WZ + .05);
  add(new THREE.BoxGeometry(ww, 3.9, .3), std(0x151516, .85), 0, .32 + 1.95, WZ);
  block(-(ww + .8) / 2, (ww + .8) / 2, WZ - .9, WZ + 1.0);
  const front = new THREE.Group(); front.position.set(0, 0, WZ + .151); scene.add(front);
  for (let i = 0; i < heroCount; i++) {
    const x = heroCount > 1 ? (i === 0 ? -1.55 : 1.55) : 0;
    makeFrame(photos[i], i, 1.75, 2.05, front, x, 2.3, 0, 0, i === 0 ? .025 : -.018, new THREE.Vector3(0, 0, 1));
    fixture(x, WZ + 2.2, 0);
    floorPool(x, WZ + 1.6, 2.4);
  }
  // back side lettering
  const back = new THREE.Group(); back.position.set(0, 0, WZ - .151); back.rotation.y = Math.PI; scene.add(back);
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#efe9df'; x.textAlign = 'center'; x.font = 'italic 70px Georgia,serif'; x.fillText('every picture, a memory of us', 512, 150);
  add(new THREE.PlaneGeometry(4, 1), new THREE.MeshBasicMaterial({ map: canvasTex(c), transparent: true }), 0, 2.4, 0, back);
}
// ----- dedication stand ("For Olivia") -----
{
  const sz = WZ + 2.15;
  add(new THREE.BoxGeometry(1.05, .92, .55), std(0xf7f5f1, .7), 0, .46, sz);
  const c = document.createElement('canvas'); c.width = 900; c.height = 520; const x = c.getContext('2d');
  x.fillStyle = '#1a191b'; x.fillRect(0, 0, 900, 520);
  x.strokeStyle = '#6d655c'; x.lineWidth = 3; x.strokeRect(28, 28, 844, 464);
  x.textAlign = 'center'; x.fillStyle = '#b9ada0'; x.font = '600 24px system-ui,sans-serif'; x.fillText('A   P R I V A T E   C O L L E C T I O N', 450, 105);
  x.fillStyle = '#f4efe7'; x.font = '92px Georgia,serif'; x.fillText('For ' + gift.to, 450, 225);
  x.font = 'italic 34px Georgia,serif'; x.fillStyle = '#d8cfc4';
  wrap(gift.plaque || 'A little museum of us, made with love.', 'italic 34px Georgia,serif', 720, 2).forEach((t, k) => x.fillText(t, 450, 300 + k * 46));
  x.fillStyle = '#e8b4a0'; x.font = '30px Georgia,serif'; x.fillText('with love, ' + gift.from, 450, 440);
  const top = add(new THREE.BoxGeometry(1.15, .66, .05), std(0x151516, .5), 0, 1.06, sz + .05); top.rotation.x = -.55;
  const face = add(new THREE.PlaneGeometry(1.08, .62), new THREE.MeshBasicMaterial({ map: canvasTex(c), toneMapped: false }), 0, 1.06, sz + .05); face.rotation.x = -.55;
  face.translateZ(.027);
  block(-.62, .62, sz - .36, sz + .4);
}
// ----- side walls -----
for (let j = 0; j < sideCount; j++) {
  const i = heroCount + j, left = j % 2 === 0, k = Math.floor(j / 2), z = SIDE_Z0 - k * SIDE_STEP - (left ? 0 : 1.1);
  const wall = new THREE.Group(); wall.position.set(left ? -W / 2 + .001 : W / 2 - .001, 0, z); wall.rotation.y = left ? Math.PI / 2 : -Math.PI / 2; scene.add(wall);
  const tilt = (((i * 7919) % 11) / 11 - .5) * .05;
  const f = makeFrame(photos[i], i, 1.55, 1.85, wall, 0, 2.15, 0, 0, tilt, new THREE.Vector3(left ? 1 : -1, 0, 0));
  wash(wall, f.w + 2.4, f.h + 2.8, 2.9, .5);
  fixture(left ? -W / 2 + 1.3 : W / 2 - 1.3, z, left ? -.5 : .5);
  floorPool(left ? -W / 2 + 1.4 : W / 2 - 1.4, z, 2.6);
}
// ----- decor: white plinths with sculptures -----
function sculpture(x, z, kind) {
  add(new THREE.BoxGeometry(.6, 1.0, .6), std(0xf7f5f1, .7), x, .5, z);
  const m = std(kind ? 0x1a1a1a : 0xd9c3a3, kind ? .3 : .5);
  if (kind) { const t = add(new THREE.TorusKnotGeometry(.16, .05, 90, 12), m, x, 1.27, z); t.rotation.x = .4; }
  else { add(new THREE.SphereGeometry(.17, 24, 16), m, x, 1.18, z); add(new THREE.SphereGeometry(.1, 20, 14), m, x + .05, 1.42, z); }
  block(x - .4, x + .4, z - .4, z + .4);
}
sculpture(-W / 2 + .9, -L + 1.2, 1);
sculpture(W / 2 - .9, -L + 1.2, 0);
sculpture(W / 2 - .9, 3.6, 1);

// ======================================================================
// cinema corner: TV on the end wall + wooden bench
// ======================================================================
const SW = 3.6, SH = SW * 9 / 16;
const sc = document.createElement('canvas'); sc.width = 1280; sc.height = 720;
const sx = sc.getContext('2d'); const stex = canvasTex(sc);
{
  const g = new THREE.Group(); g.position.set(0, TV_Y, -L + .02); scene.add(g);
  add(new THREE.BoxGeometry(SW + .16, SH + .16, .08), std(0x0d0d0e, .35), 0, 0, .04, g);
  add(new THREE.PlaneGeometry(SW, SH), new THREE.MeshBasicMaterial({ map: stex, toneMapped: false }), 0, 0, .085, g);
  wash(g, SW + 3, SH + 3, .3, .35);
  // tv glow on floor
  floorPool(0, -L + 1.6, 4);
  // bench
  const wood = std(0xc9a77c, .55), legM = std(0x2a2522, .5);
  add(new THREE.BoxGeometry(2.3, .08, .52), wood, 0, .46, BENCH_Z);
  for (const bx of [-1.0, 1.0]) add(new THREE.BoxGeometry(.06, .42, .44), legM, bx, .21, BENCH_Z);
  block(-1.2, 1.2, BENCH_Z - .3, BENCH_Z + .3);
  fixture(0, -L + 2, 0);
}
let slide = 0, slideT = 0, prevSlide = -1, fade = 1;
function drawSlide(idx, alpha) {
  const p = photos[idx]; if (!p || !p.img || !p.img.width) return;
  sx.globalAlpha = alpha;
  const cs = Math.max(1280 / p.img.width, 720 / p.img.height);
  sx.filter = 'blur(28px) brightness(.55)';
  sx.drawImage(p.img, (1280 - p.img.width * cs) / 2, (720 - p.img.height * cs) / 2, p.img.width * cs, p.img.height * cs);
  sx.filter = 'none';
  const s = Math.min(1280 / p.img.width, 720 / p.img.height), w = p.img.width * s, h = p.img.height * s;
  sx.drawImage(p.img, (1280 - w) / 2, (720 - h) / 2, w, h);
  sx.globalAlpha = 1;
}
sx.fillStyle = '#000'; sx.fillRect(0, 0, 1280, 720); drawSlide(0, 1); stex.needsUpdate = true;

// ======================================================================
// avatars
// ======================================================================
const OVAL = [10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109];
function faceMesh3D(m, img, rx, ry, rz) {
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
    pos.set([wx, wy, surf + relief + .002], i * 3); uv.set([X(i), 1 - Y(i)], i * 2);
    const a = Math.min(1, segDist(X(i), Y(i)) / (Wn * .11)); col.set([1, 1, 1, a * a * (3 - 2 * a)], i * 4);
    pts.push([X(i), Y(i)]);
  }
  const tri = window.Delaunator.from(pts).triangles, idx = [];
  for (let t = 0; t < tri.length; t += 3) {
    const a = tri[t], b = tri[t + 1], c = tri[t + 2];
    if (!inside((X(a) + X(b) + X(c)) / 3, (Y(a) + Y(b) + Y(c)) / 3)) continue;
    if (Math.max(Math.hypot(X(a) - X(b), Y(a) - Y(b)), Math.hypot(X(b) - X(c), Y(b) - Y(c)), Math.hypot(X(a) - X(c), Y(a) - Y(c))) > Wn * .4) continue;
    idx.push(a, b, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  geo.setIndex(idx); geo.computeVertexNormals();
  const tex = new THREE.Texture(img); tex.needsUpdate = true; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const mm = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: .22, vertexColors: true, transparent: true, roughness: .62, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
  return new THREE.Mesh(geo, mm);
}
function headTexture(img, skin) { // flat-photo fallback when no 3D landmarks were found
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const x = c.getContext('2d'); x.fillStyle = skin; x.fillRect(0, 0, 1024, 512);
  const D = 330, t = document.createElement('canvas'); t.width = t.height = D;
  const tx = t.getContext('2d'); tx.drawImage(img, 0, 0, D, D); tx.globalCompositeOperation = 'destination-in';
  const g = tx.createRadialGradient(D / 2, D / 2, D * .30, D / 2, D / 2, D / 2); g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
  tx.fillStyle = g; tx.fillRect(0, 0, D, D); x.drawImage(t, 256 - D / 2, 262 - D / 2);
  return canvasTex(c);
}

// ======================================================================
// hair (strand cards)
// ======================================================================
function strandTexture(opaque) {
  const W = 256, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  if (opaque) { x.fillStyle = '#8a8a8a'; x.fillRect(0, 0, W, H); }
  let seed = opaque ? 7 : 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < (opaque ? 520 : 260); i++) {
    const x0 = rnd() * W, len = opaque ? H : H * (.55 + rnd() * .45), w = .7 + rnd() * 2.2, b = 120 + rnd() * 135, wav = rnd() * 6;
    const g = x.createLinearGradient(0, 0, 0, len);
    const a0 = opaque ? .9 : .95;
    g.addColorStop(0, `rgba(${b},${b},${b},${a0})`); g.addColorStop(.75, `rgba(${b},${b},${b},${a0})`); g.addColorStop(1, `rgba(${b},${b},${b},${opaque ? a0 : 0})`);
    x.strokeStyle = g; x.lineWidth = w; x.beginPath(); x.moveTo(x0, 0);
    for (let y = 0; y <= len; y += 16) x.lineTo(x0 + Math.sin(y / 60 + i) * wav, y);
    x.stroke();
  }
  // soft highlight band (anisotropic sheen look)
  const hg = x.createLinearGradient(0, 0, 0, H); hg.addColorStop(.12, 'rgba(255,255,255,0)'); hg.addColorStop(.22, 'rgba(255,255,255,.18)'); hg.addColorStop(.32, 'rgba(255,255,255,0)');
  x.globalCompositeOperation = 'source-atop'; x.fillStyle = hg; x.fillRect(0, 0, W, H);
  const t = canvasTex(c); t.wrapS = THREE.RepeatWrapping; return t;
}
let STRAND_TEX, SHELL_TEX;
function buildHair(style, male, color, hasFace, hr, RX, RY, RZ) {
  STRAND_TEX = STRAND_TEX || strandTexture(false); SHELL_TEX = SHELL_TEX || strandTexture(true);
  const g = new THREE.Group(), col = new THREE.Color(color);
  const shellM = new THREE.MeshStandardMaterial({ color: col, map: SHELL_TEX, roughness: .5 });
  const cardM = new THREE.MeshStandardMaterial({ color: col, map: STRAND_TEX, alphaTest: .32, side: THREE.DoubleSide, roughness: .5 });
  // base shell (scalp coverage), stops at the hairline so the face stays visible
  const shell = new THREE.Mesh(new THREE.SphereGeometry(hr * 1.045, 40, 28, 0, Math.PI * 2, 0, Math.PI * (hasFace ? .37 : .44)), shellM);
  shell.scale.set(.93, 1.12, 1.02); shell.position.set(0, .004, -.01); shell.rotation.x = hasFace ? -.34 : -.22; g.add(shell);
  const back = new THREE.Mesh(new THREE.SphereGeometry(hr * 1.04, 36, 24, Math.PI * .5 + .82, Math.PI * 2 - 1.64, Math.PI * .08, Math.PI * (style === 'long' ? .64 : .42)), shellM);
  back.scale.set(.93, 1.12, 1.02); back.position.z = -.006; if (style !== 'long') { back.rotation.x = -.38; back.position.y = -.012; } g.add(back);
  if (style === 'bun') { const bun = new THREE.Mesh(new THREE.SphereGeometry(hr * .46, 24, 16), shellM); bun.position.set(0, hr * 1.02, -hr * .58); g.add(bun); }

  let seed = male ? 11 : 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pos = [], uv = [], idx = [];
  const E = (p, k) => (p.x / (RX * k)) ** 2 + (p.y / (RY * k)) ** 2 + (p.z / (RZ * k)) ** 2;
  const pushOut = (p, k) => { const e = E(p, k); if (e < 1) p.multiplyScalar(1 / Math.sqrt(e)); };
  const face = p => hasFace && p.z > RZ * .2 && p.y < RY * .72 && p.y > -RY * 1.1 && Math.abs(p.x) < RX * .88;
  function card(path, w0, w1) {
    const base = pos.length / 3, n = path.length;
    for (let i = 0; i < n; i++) {
      const p = path[i], t = path[Math.min(n - 1, i + 1)].clone().sub(path[Math.max(0, i - 1)]).normalize();
      const out = new THREE.Vector3(p.x, p.y * .3, p.z).normalize();
      const side = new THREE.Vector3().crossVectors(t, out).normalize(), w = w0 + (w1 - w0) * (i / (n - 1));
      pos.push(p.x - side.x * w, p.y - side.y * w, p.z - side.z * w, p.x + side.x * w, p.y + side.y * w, p.z + side.z * w);
      const u0 = rnd() * .0; uv.push(0, 1 - i / (n - 1), 1, 1 - i / (n - 1));
      if (i < n - 1) { const a = base + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
  }
  const scalp = (az, ph, k = 1.03) => new THREE.Vector3(Math.sin(ph) * Math.sin(az) * RX * k, Math.cos(ph) * RY * k, Math.sin(ph) * Math.cos(az) * RZ * k);
  if (style === 'long') {
    // long hair falling down the back and framing the face
    for (let i = 0; i < 150; i++) {
      const az = Math.PI * (.32 + rnd() * 1.36), ph = Math.PI * (.08 + rnd() * .38);
      const p = scalp(az, ph); const path = [p.clone()], len = .3 + rnd() * .16, segs = 10;
      let dir = p.clone().normalize().multiplyScalar(.3).add(new THREE.Vector3(0, -.7, 0)).normalize();
      for (let k = 0; k < segs; k++) {
        dir.lerp(new THREE.Vector3(p.x * .25, -1, Math.min(0, p.z) * .3).normalize(), .4).normalize();
        const q = path[path.length - 1].clone().addScaledVector(dir, len / segs);
        pushOut(q, 1.07);
        if (q.y < -RY * .55) { // settle smoothly onto the upper back
          const t = Math.min(1, (-RY * .55 - q.y) / (RY * .7));
          q.z = Math.min(q.z, lerpA(q.z, -.1, t)); q.x = lerpA(q.x, Math.max(-.15, Math.min(.15, q.x)), t);
        }
        if (face(q)) q.x = Math.sign(q.x || 1) * RX * .9;
        path.push(q);
      }
      card(path, .028, .018);
    }
    // side strands framing the face
    for (const sgn of [-1, 1]) for (let i = 0; i < 10; i++) {
      const az = sgn * Math.PI * (.3 + rnd() * .1), ph = Math.PI * (.2 + rnd() * .12);
      const p = scalp(az, ph); const path = [p.clone()], len = .26 + rnd() * .06;
      for (let k = 1; k <= 9; k++) {
        const q = path[k - 1].clone().add(new THREE.Vector3(sgn * .006, -len / 9, -.002));
        pushOut(q, 1.08); if (face(q)) q.x = sgn * RX * .92; if (q.y < -RY * 1.1) q.z = Math.min(q.z, -.02); path.push(q);
      }
      card(path, .022, .012);
    }
    // top layer with a soft side part
    for (let i = 0; i < 40; i++) {
      const az = Math.PI * (-.25 + rnd() * .5), ph = .05 + rnd() * .2, p = scalp(az + Math.PI, ph * .5, 1.05);
      const path = [scalp(0.15, ph * .3, 1.05)];
      const tgtAz = (rnd() < .5 ? -1 : 1) * Math.PI * (.35 + rnd() * .3);
      for (let k = 1; k <= 8; k++) { const f = k / 8; path.push(scalp(.15 + (tgtAz - .15) * f, ph * .3 + f * Math.PI * .42, 1.06 + f * .02)); }
      card(path, .03, .022);
    }
  } else if (style === 'short' || style === 'bun') {
    // short textured layers that sweep back and up at the front
    const count = style === 'bun' ? 120 : 260;
    for (let i = 0; i < count; i++) {
      const az = (rnd() * 2 - 1) * Math.PI, ph = Math.PI * (.03 + rnd() * (Math.abs(az) < Math.PI * .45 ? .32 : Math.abs(az) > Math.PI * .8 ? .56 : .4));
      const p = scalp(az, ph, 1.035), path = [p.clone()];
      const front = Math.cos(az) > .2 && ph < Math.PI * .3;
      const tgt = front && male ? new THREE.Vector3(0, .5, .35) : new THREE.Vector3(Math.sin(az) * .2, -.4, -1);
      const len = male ? .05 + rnd() * .05 : .06 + rnd() * .05;
      for (let k = 1; k <= 5; k++) {
        const prev = path[k - 1], nrm = prev.clone().normalize();
        const d = tgt.clone().sub(nrm.clone().multiplyScalar(tgt.dot(nrm))).normalize();
        const q = prev.clone().addScaledVector(d, len / 5).addScaledVector(nrm, front && male ? .004 : .001);
        pushOut(q, 1.035 + k * .004); if (face(q)) q.y = Math.max(q.y, RY * .74); path.push(q);
      }
      card(path, .02, .012);
    }
  }
  if (pos.length) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals(); g.add(new THREE.Mesh(geo, cardM));
  }
  return g;
}

const shadowTex = radialTex('rgba(40,30,20,.45)', 'rgba(40,30,20,0)');

function makeAvatar(a, faceImg) {
  const male = a.body === 'm';
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const skinM = std(a.skin, .7), topM = std(a.top, .85), botM = std(a.bottom, .85);
  const sleeveM = male ? std(0xf3f0ea, .85) : topM;
  const shoeM = std(male ? 0x3a2a20 : 0xf6f6f4, male ? .45 : .6), hairM = std(a.hair, .65);
  const cap = (r, len, m) => new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 16), m);
  const limb = (r1, r2, len, m) => { // tapered limb hanging down from y=0 to y=-len, rounded ends
    const out = [];
    for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI / 2; out.push(new THREE.Vector2(r2 * Math.sin(a) + .0005, -len - r2 * .6 * Math.cos(a))); }
    for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI / 2; out.push(new THREE.Vector2(r1 * Math.cos(a) + .0005, r1 * .6 * Math.sin(a))); }
    return new THREE.Mesh(new THREE.LatheGeometry(out, 18), m);
  };
  const J = {};
  // torso (lathe, flattened front-to-back)
  const prof = male
    ? [[.001, .88], [.16, .88], [.168, .98], [.158, 1.1], [.18, 1.27], [.188, 1.37], [.165, 1.45], [.095, 1.5], [.001, 1.51]]
    : [[.001, .88], [.15, .88], [.158, .97], [.124, 1.1], [.148, 1.25], [.152, 1.34], [.14, 1.43], [.085, 1.48], [.001, 1.49]];
  const torso = new THREE.Mesh(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 28), topM);
  torso.scale.z = .7; body.add(torso);
  if (male) { // open vest showing the shirt
    const shirt = add(new THREE.BoxGeometry(.07, .3, .012), sleeveM, 0, 1.3, .112, body); shirt.rotation.x = -.06;
    const collar = add(new THREE.CylinderGeometry(.075, .085, .06, 16), sleeveM, 0, 1.495, 0, body); collar.scale.z = .85;
    for (const s of [-1, 1]) { const b = add(new THREE.SphereGeometry(.012, 8, 6), std(0x3b2a1e), 0, 1.36 - (s + 1) * .07, .135, body); }
  }
  const pel = new THREE.Mesh(new THREE.LatheGeometry([[.001, .76], [.12, .77], [.158, .83], male ? [.168, .9] : [.162, .9], [.155, .96], [.001, .97]].map(([r, y]) => new THREE.Vector2(r, y)), 28), botM);
  pel.scale.z = .72; body.add(pel);
  // legs
  J.legs = [-1, 1].map(s => {
    const hipJ = new THREE.Group(); hipJ.position.set(s * (male ? .092 : .085), .92, 0); body.add(hipJ);
    hipJ.add(limb(male ? .09 : .085, male ? .07 : .064, .42, botM));
    const knee = new THREE.Group(); knee.position.y = -.42; hipJ.add(knee);
    add(new THREE.SphereGeometry(male ? .07 : .064, 16, 12), botM, 0, 0, 0, knee);
    knee.add(limb(male ? .066 : .06, male ? .05 : .045, .4, botM));
    const shoe = cap(.046, .13, shoeM); shoe.rotation.x = Math.PI / 2; shoe.scale.set(1, 1, .78); shoe.position.set(0, -.44, .04); knee.add(shoe);
    if (!male) { add(new THREE.BoxGeometry(.1, .018, .24), std(0xdedbd6), 0, -.474, .04, knee); }
    return { hipJ, knee };
  });
  // arms
  J.arms = [-1, 1].map(s => {
    const sh = new THREE.Group(); sh.position.set(s * (male ? .215 : .19), 1.42, 0); sh.rotation.z = s * .1; body.add(sh);
    add(new THREE.SphereGeometry(male ? .058 : .05, 16, 12), sleeveM, 0, 0, 0, sh);
    sh.add(limb(male ? .055 : .047, male ? .046 : .039, .29, sleeveM));
    const el = new THREE.Group(); el.position.y = -.29; sh.add(el);
    add(new THREE.SphereGeometry(male ? .046 : .039, 14, 10), male ? sleeveM : skinM, 0, 0, 0, el);
    el.add(limb(male ? .044 : .037, male ? .036 : .03, .25, male ? sleeveM : skinM));
    const hand = add(new THREE.SphereGeometry(.042, 14, 10), skinM, 0, -.3, .004, el); hand.scale.set(.72, 1.2, .5);
    return { sh, el, s };
  });
  // neck + head
  add(new THREE.CylinderGeometry(.046, .052, .12, 14), skinM, 0, 1.53, .005, body);
  const head = new THREE.Group(); head.position.set(0, 1.665, .012); body.add(head); J.head = head;
  const hr = .118, RX = hr * .9, RY = hr * 1.1, RZ = hr * .98;
  const hasMesh = !!(faceImg && a.mesh && window.Delaunator);
  const skull = add(new THREE.SphereGeometry(hr, 40, 30), faceImg && !hasMesh ? new THREE.MeshStandardMaterial({ map: headTexture(faceImg, a.skin), roughness: .75 }) : skinM, 0, 0, 0, head);
  skull.scale.set(.9, 1.1, .98);
  if (hasMesh) head.add(faceMesh3D(a.mesh, faceImg, RX, RY, RZ));
  for (const s of [-1, 1]) {
    const e = add(new THREE.SphereGeometry(.026, 14, 10), skinM, s * RX * .97, -.008, -.008, head); e.scale.set(.42, 1.08, .78); e.rotation.y = s * .35;
    const lobe = add(new THREE.SphereGeometry(.011, 10, 8), skinM, s * RX * .99, -.034, -.002, head); lobe.scale.set(.6, 1, .8);
  }
  if (!faceImg) { // friendly cartoon face
    for (const s of [-1, 1]) {
      const w = add(new THREE.SphereGeometry(.018, 12, 10), std(0xffffff, .3), s * .036, .012, RZ * .9, head); w.scale.z = .5;
      add(new THREE.SphereGeometry(.0105, 10, 8), std(0x2a1d16, .2), s * .036, .011, RZ * .9 + .009, head);
      const br = add(new THREE.BoxGeometry(.034, .006, .008), hairM, s * .037, .042, RZ * .92, head); br.rotation.z = -s * .12;
    }
    const nose = add(new THREE.SphereGeometry(.012, 10, 8), std(a.skin, .7), 0, -.012, RZ + .006, head); nose.scale.set(.8, 1, .9);
    const mouth = add(new THREE.TorusGeometry(.022, .0045, 6, 16, Math.PI), std(0xb5525a, .5), 0, -.04, RZ * .93, head); mouth.rotation.z = Math.PI;
    for (const s of [-1, 1]) { const ch = add(new THREE.CircleGeometry(.017, 16), new THREE.MeshBasicMaterial({ color: 0xff8a8a, transparent: true, opacity: .25, depthWrite: false }), s * .06, -.022, RZ * .83, head); ch.rotation.y = s * .5; }
  }
  // hair: textured base shell + hundreds of strand cards
  if (a.style !== 'none') head.add(buildHair(a.style, male, a.hair, !!faceImg, hr, RX, RY, RZ));
  // soft contact shadow
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(.9, .9), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = .013; scene.add(sh);
  root.userData = { J, body, shadow: sh, walk: 0, speed: 0, state: 'idle', danceT: 0 };
  return root;
}
const avA = gift.avatars || {};
const meCfg = { body: 'f', skin: '#f1d0b5', hair: '#e2c27a', style: 'long', top: '#f5f2ee', bottom: '#3d6ea8', ...(avA.to || {}) };
const buCfg = { body: 'm', skin: '#e8b894', hair: '#4a2e1f', style: 'short', top: '#7a5a3c', bottom: '#8b6b4a', ...(avA.from || {}) };
const me = makeAvatar(meCfg, faceImgs.to), buddy = makeAvatar(buCfg, faceImgs.from);
scene.add(me, buddy);
me.position.set(-.7, 0, 3.3); buddy.position.set(.8, 0, 3.4);
me.rotation.y = Math.PI; buddy.rotation.y = Math.PI;

// pose blending -------------------------------------------------------
function pose(av, dt, t) {
  const u = av.userData, J = u.J, k = Math.min(1, dt * 10);
  let tgt; // target joint values
  const st = u.state;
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
  const breathe = 1 + Math.sin(t * 2.2) * .008; u.body.scale.set(1, breathe, 1);
  u.shadow.position.x = av.position.x; u.shadow.position.z = av.position.z;
  u.shadow.scale.setScalar(st === 'sit' ? 1.3 : 1);
}

// ======================================================================
// HTML overlays: name tags + speech bubbles
// ======================================================================
function overlay(name, mine) {
  const el = document.createElement('div'); el.className = 'ov';
  el.innerHTML = `<div class="bub"></div><div class="tag"><i class="${mine ? 'me' : ''}"></i>${name.replace(/[<>&]/g, '')}</div>`;
  document.body.appendChild(el); return { el, bub: el.querySelector('.bub'), until: 0 };
}
const ovMe = overlay(gift.to, true), ovBu = overlay(gift.from, false);
function say(ov, text, secs = 4.5) { if (!text) return; ov.bub.textContent = text; ov.el.classList.add('talk'); ov.until = performance.now() + secs * 1000; }
const v3 = new THREE.Vector3();
function placeOverlay(ov, av) {
  v3.set(av.position.x, av.position.y + av.userData.body.position.y + 2.02, av.position.z).project(camera);
  const vis = v3.z < 1 && Math.abs(v3.x) < 1.2 && Math.abs(v3.y) < 1.2 && !viewing;
  ov.el.style.display = vis ? 'flex' : 'none';
  if (vis) { const m = Math.min(125, innerWidth / 2), px = Math.min(innerWidth - m, Math.max(m, (v3.x * .5 + .5) * innerWidth)), py = Math.max(70, (-v3.y * .5 + .5) * innerHeight); ov.el.style.transform = `translate(${px}px,${py}px) translate(-50%,-100%)`; }
  if (ov.until && performance.now() > ov.until) { ov.el.classList.remove('talk'); ov.until = 0; }
}

// ======================================================================
// input
// ======================================================================
let yaw = 0, pitch = .3, camDist = 3.7, followBuddy = false;
const keys = new Set(); let stick = { x: 0, y: 0 };
addEventListener('keydown', e => { keys.add(e.key.toLowerCase()); if (e.key === 'Escape' && viewing) endView(); });
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());

const stickEl = $('stick'), knob = $('knob'); let stickId = null;
stickEl.addEventListener('pointerdown', e => { stickId = e.pointerId; stickEl.setPointerCapture(e.pointerId); mvStick(e); e.stopPropagation(); });
stickEl.addEventListener('pointermove', e => { if (e.pointerId === stickId) mvStick(e); });
const endStick = e => { if (e.pointerId === stickId) { stickId = null; stick = { x: 0, y: 0 }; knob.style.transform = ''; } };
stickEl.addEventListener('pointerup', endStick); stickEl.addEventListener('pointercancel', endStick);
function mvStick(e) {
  const r = stickEl.getBoundingClientRect(); let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
  const d = Math.hypot(dx, dy), max = 46; if (d > max) { dx *= max / d; dy *= max / d; }
  stick = { x: dx / max, y: dy / max }; knob.style.transform = `translate(${dx}px,${dy}px)`;
}
const cv = $('c'); let drag = null;
cv.addEventListener('pointerdown', e => { drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now() }; cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id || viewing) return;
  yaw -= (e.clientX - drag.x) * .0055; pitch = Math.min(.85, Math.max(.02, pitch + (e.clientY - drag.y) * .0035));
  drag.x = e.clientX; drag.y = e.clientY;
});
cv.addEventListener('pointerup', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const moved = Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy), dt = performance.now() - drag.t; drag = null;
  if (moved < 8 && dt < 500) { if (viewing) endView(); else pick(e.clientX, e.clientY); }
});
cv.addEventListener('pointercancel', () => drag = null);
$('view').addEventListener('click', () => endView());

const ray = new THREE.Raycaster();
function pick(cx, cy) {
  ray.setFromCamera(new THREE.Vector2(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1), camera);
  const hit = ray.intersectObjects(pickables)[0];
  if (hit) startView(hit.object.userData.i);
}

// ======================================================================
// viewing mode (camera flies to a photo)
// ======================================================================
let viewing = null;
const camPos = new THREE.Vector3(0, 3, 7), camLook = new THREE.Vector3(0, 1.4, 0), tPos = new THREE.Vector3(), tLook = new THREE.Vector3();
function startView(i) {
  const f = frames.find(f => f.i === i); if (!f) return;
  const fov = camera.fov * Math.PI / 180, need = Math.max(f.h + .5, (f.w + .5) / camera.aspect);
  const dist = need / 2 / Math.tan(fov / 2);
  viewing = { f, pos: f.pos.clone().addScaledVector(f.normal, dist), look: f.pos.clone() };
  $('vCap').textContent = photos[i].caption || ''; $('view').classList.add('on'); document.body.classList.add('viewing');
  if (photos[i].caption) say(ovBu, photos[i].caption, 5);
}
function endView() { viewing = null; $('view').classList.remove('on'); document.body.classList.remove('viewing'); }

// ======================================================================
// actions: sit / dance / fullscreen
// ======================================================================
const bSit = $('bSit'), bDance = $('bDance'), bFull = $('bFull');
let seated = false, dancing = false, seatedAt = 0, saidBest = false;
function setState(s) { me.userData.state = buddy.userData.state = s; }
bSit.onclick = () => {
  if (seated) { seated = false; setState('idle'); me.position.set(-.45, 0, BENCH_Z + .75); buddy.position.set(.6, 0, BENCH_Z + .8); bSit.textContent = 'Sit down'; $('msg').classList.remove('on'); return; }
  dancing = false; bDance.classList.remove('on');
  seated = true; seatedAt = performance.now(); setState('sit'); bSit.textContent = 'Stand up';
  me.position.set(-.42, 0, BENCH_Z + .04); buddy.position.set(.42, 0, BENCH_Z + .04);
  me.rotation.y = buddy.rotation.y = myFace = Math.PI;
  setTimeout(() => { if (seated) $('msg').classList.add('on'); }, 1200);
};
bDance.onclick = () => {
  if (seated) return; dancing = !dancing; bDance.classList.toggle('on', dancing);
  setState(dancing ? 'dance' : 'idle');
  if (dancing) { say(ovMe, 'dance with me!! 💃', 3.5); buddy.rotation.y = Math.atan2(me.position.x - buddy.position.x, me.position.z - buddy.position.z); }
};
bFull.onclick = () => { const d = document.documentElement; if (!document.fullscreenElement) d.requestFullscreen?.().catch(() => {}); else document.exitFullscreen?.(); };
if (!document.documentElement.requestFullscreen) bFull.style.display = 'none';

// ======================================================================
// movement + collision
// ======================================================================
const R = .32;
function free(x, z) {
  if (x < -W / 2 + .45 || x > W / 2 - .45 || z < -L + .5 || z > START - .45) return false;
  for (const o of obstacles) if (x > o.x0 - R && x < o.x1 + R && z > o.z0 - R && z < o.z1 + R) return false;
  return true;
}
function stepTo(av, nx, nz) { let moved = false; if (free(nx, av.position.z)) { av.position.x = nx; moved = true; } if (free(av.position.x, nz)) { av.position.z = nz; moved = true; } return moved; }
const angleTo = (cur, tgt) => ((tgt - cur + Math.PI * 3) % (Math.PI * 2)) - Math.PI;

// ======================================================================
// loop
// ======================================================================
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

let started = false, myFace = Math.PI, last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(.05, (now - last) / 1000); last = now; const t = now / 1000;

  // --- player input ---
  let f = 0, r = 0;
  if (started && !viewing) {
    if (keys.has('w') || keys.has('arrowup')) f += 1; if (keys.has('s') || keys.has('arrowdown')) f -= 1;
    if (keys.has('d')) r += 1; if (keys.has('a')) r -= 1;
    if (keys.has('arrowleft') || keys.has('q')) yaw += 1.8 * dt; if (keys.has('arrowright') || keys.has('e')) yaw -= 1.8 * dt;
    f += -stick.y; r += stick.x;
  }
  let mag = Math.min(1, Math.hypot(f, r));
  if (mag > .08 && (seated || dancing)) { if (seated) bSit.onclick(); if (dancing) bDance.onclick(); }
  const meU = me.userData, buU = buddy.userData;
  if (mag > .08 && !seated) {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    let dx = fx * f + rx * r, dz = fz * f + rz * r; const d = Math.hypot(dx, dz); dx /= d; dz /= d;
    const sp = (keys.has('shift') ? 3.4 : 2.1) * mag;
    stepTo(me, me.position.x + dx * sp * dt, me.position.z + dz * sp * dt);
    myFace = Math.atan2(dx, dz); meU.walk += dt * sp * 4.2; meU.speed = lerpA(meU.speed, Math.min(1, sp / 2.1), dt * 8);
  } else meU.speed = lerpA(meU.speed, 0, dt * 8);
  if (!seated) me.rotation.y += angleTo(me.rotation.y, myFace) * Math.min(1, dt * 10);

  // --- partner ---
  if (!seated && !dancing) {
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    let tx = me.position.x + rx * 1.15 + Math.sin(yaw) * .35, tz = me.position.z + rz * 1.15 + Math.cos(yaw) * .35;
    if (!free(tx, tz)) { tx = me.position.x - rx * 1.15 + Math.sin(yaw) * .35; tz = me.position.z - rz * 1.15 + Math.cos(yaw) * .35; }
    if (!free(tx, tz)) { tx = me.position.x + Math.sin(yaw) * 1.1; tz = me.position.z + Math.cos(yaw) * 1.1; }
    const bx = tx - buddy.position.x, bz = tz - buddy.position.z, bd = Math.hypot(bx, bz);
    if (bd > .2) {
      const sp = Math.min(3.6, bd * 2.2 + .4);
      stepTo(buddy, buddy.position.x + bx / bd * sp * dt, buddy.position.z + bz / bd * sp * dt);
      buU.walk += dt * sp * 4.2; buU.speed = lerpA(buU.speed, Math.min(1, sp / 2.1), dt * 8);
      buddy.rotation.y += angleTo(buddy.rotation.y, Math.atan2(bx, bz)) * Math.min(1, dt * 8);
    } else {
      buU.speed = lerpA(buU.speed, 0, dt * 6);
      buddy.rotation.y += angleTo(buddy.rotation.y, me.rotation.y) * Math.min(1, dt * 4);
    }
  }
  if (dancing) { meU.danceT += dt; buU.danceT += dt; }
  pose(me, dt, t); pose(buddy, dt, t + 1.3);

  // --- story moments ---
  if (started && !viewing) {
    for (const fr of frames) {
      if (fr.seen) continue;
      const fp = fr.pos.clone().addScaledVector(fr.normal, 1.8);
      if (Math.hypot(me.position.x - fp.x, me.position.z - fp.z) < 1.6) {
        fr.seen = true; const cap = photos[fr.i].caption;
        if (cap) say(ovBu, cap, 5.5); else say(ovMe, ['awww 🥹', 'I remember this day!', 'look at us 😭', 'my favourite ❤️'][fr.i % 4], 3.5);
      }
    }
  }
  const nearBench = Math.abs(me.position.x) < 2.2 && me.position.z < BENCH_Z + 2.4 && me.position.z > BENCH_Z - 1;
  bSit.style.display = started && (nearBench || seated) && !viewing ? 'inline-block' : 'none';
  if (seated && !saidBest && now - seatedAt > 6500) { saidBest = true; say(ovMe, 'best gift ever. i love it so much 🖤', 6); }

  // --- camera ---
  if (viewing) { tPos.copy(viewing.pos); tLook.copy(viewing.look); }
  else if (seated) { tPos.set(0, 1.85, BENCH_Z + 3.1); tLook.set(0, 1.55, -L); }
  else {
    const dist = camDist, ch = 1.25 + pitch * 3.4;
    const fo = followBuddy ? buddy : me;
    tPos.set(fo.position.x + Math.sin(yaw) * dist, ch, fo.position.z + Math.cos(yaw) * dist);
    tPos.x = Math.min(W / 2 - .25, Math.max(-W / 2 + .25, tPos.x)); tPos.z = Math.min(START - .25, Math.max(-L + .25, tPos.z));
    // keep the camera out of the black welcome wall
    if (tPos.z > WZ - .45 && tPos.z < WZ + .45 && Math.abs(tPos.x) < 3.6 && tPos.y < 4.4) tPos.z = me.position.z > WZ ? WZ + .45 : WZ - .45;
    tLook.set(fo.position.x, 1.3, fo.position.z);
  }
  const k = 1 - Math.pow(viewing ? .02 : .0008, dt);
  camPos.lerp(tPos, k); camLook.lerp(tLook, k);
  camera.position.copy(camPos); camera.lookAt(camLook);

  // --- slideshow ---
  slideT += dt;
  if (photos.length > 1 && slideT > 4.5) { slideT = 0; prevSlide = slide; slide = (slide + 1) % photos.length; fade = 0; }
  if (fade < 1) { fade = Math.min(1, fade + dt / .9); sx.fillStyle = '#000'; sx.fillRect(0, 0, 1280, 720); drawSlide(prevSlide, 1 - fade); drawSlide(slide, fade); stex.needsUpdate = true; }

  placeOverlay(ovMe, me); placeOverlay(ovBu, buddy);
  renderer.render(scene, camera);
}
requestAnimationFrame(loop);

// ======================================================================
// start
// ======================================================================
$('msgText').textContent = gift.message || 'Every picture here is a memory of us. Thank you for being my favourite person.';
$('msgFrom').textContent = '— ' + gift.from;
$('prog').style.width = '100%';
$('loading').style.display = 'none'; $('startBox').style.display = 'flex';
$('enter').onclick = () => {
  if ($('fs').checked && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
  started = true; $('intro').classList.add('hide'); document.body.classList.add('in');
  setTimeout(() => say(ovBu, 'welcome to our museum ❤️', 4), 900);
  setTimeout(() => say(ovMe, 'omg wait... is this for me?? 😭', 4.5), 3200);
  setTimeout(() => $('hint').classList.add('off'), 8000);
};
if (DEBUG) window.__dbg = {
  set yaw(v) { yaw = v; }, set pitch(v) { pitch = v; }, set dist(v) { camDist = v; }, set follow(v) { followBuddy = v; },
  tp(x, z, face) { me.position.set(x, 0, z); if (face !== undefined) myFace = me.rotation.y = face; buddy.position.set(x + 1, 0, z + .3); camPos.set(x, 2.5, z + 4); },
  view: i => startView(i), endView, L, BENCH_Z
};
