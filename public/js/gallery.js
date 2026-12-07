import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { makeAvatar, pose } from '/js/avatar.js';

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
let loaded = 0; const total = photos.length;
const tick = () => { loaded++; $('prog').style.width = Math.min(100, loaded / total * 100) + '%'; };
await Promise.all(photos.map(p => new Promise(ok => {
  const img = new Image();
  img.onload = img.onerror = () => { p.img = img; p.aspect = (img.width / img.height) || 1; tick(); ok(); };
  img.src = p.src;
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
const avA = gift.avatars || {};
const me = makeAvatar({ body: 'f', ...(avA.to || {}) }), buddy = makeAvatar({ body: 'm', ...(avA.from || {}) });
scene.add(me, buddy, me.userData.shadow, buddy.userData.shadow);
me.position.set(-.7, 0, 3.3); buddy.position.set(.8, 0, 3.4);
me.rotation.y = Math.PI; buddy.rotation.y = Math.PI;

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
