// Live 3D preview of the two avatars on the create page.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { makeAvatar, pose } from '/js/avatar.js';

const cv = document.getElementById('pv');
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8076, .6));
const keyL = new THREE.DirectionalLight(0xfff2e2, 1.1); keyL.position.set(2, 4, 5); scene.add(keyL);
const camera = new THREE.PerspectiveCamera(30, 1, .05, 50);
const floor = new THREE.Mesh(new THREE.CircleGeometry(1.6, 48), new THREE.MeshStandardMaterial({ color: 0x2a292c, roughness: .9 }));
floor.rotation.x = -Math.PI / 2; scene.add(floor);

let left = null, right = null, spin = 0, drag = null, zoomHead = false;
function build(AV) {
  for (const a of [left, right]) if (a) { scene.remove(a, a.userData.shadow); }
  left = makeAvatar(AV.from); right = makeAvatar(AV.to);
  left.position.x = -.42; right.position.x = .42;
  scene.add(left, right, left.userData.shadow, right.userData.shadow);
}
let pending = null;
window.__avatarPreview = AV => { clearTimeout(pending); pending = setTimeout(() => build(JSON.parse(JSON.stringify(AV))), 60); };
cv.addEventListener('pointerdown', e => { drag = e.clientX; cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', e => { if (drag !== null) { spin += (e.clientX - drag) * .01; drag = e.clientX; } });
cv.addEventListener('pointerup', () => drag = null);
cv.addEventListener('dblclick', () => zoomHead = !zoomHead);

function size() { const w = cv.clientWidth, h = cv.clientHeight; if (cv.width !== Math.round(w * renderer.getPixelRatio())) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); } }
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop); size();
  const dt = Math.min(.05, (now - last) / 1000); last = now; const t = now / 1000;
  if (drag === null) spin += Math.sin(t * .5) * .002;
  for (const a of [left, right]) if (a) { a.rotation.y = spin; pose(a, dt, t); }
  const tgtY = zoomHead ? 1.64 : 1.0, tgtZ = zoomHead ? 1.25 : 4.2;
  camera.position.lerp(new THREE.Vector3(0, tgtY + .15, tgtZ), Math.min(1, dt * 5)); camera.lookAt(0, tgtY, 0);
  renderer.render(scene, camera);
}
requestAnimationFrame(loop);
if (window.__avAV) window.__avatarPreview(window.__avAV);
