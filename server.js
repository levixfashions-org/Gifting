const express = require('express');
const multer = require('multer');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const app = express();
app.set('trust proxy', 1); // behind the host's proxy, so rate limiting sees real visitor IPs
const PORT = process.env.PORT || 3000;
const DATA = path.join(__dirname, 'data');
const MAX_PHOTOS = 15;
fs.mkdirSync(DATA, { recursive: true });

const newId = () => crypto.randomBytes(6).toString('base64url').replace(/[-_]/g, 'x').slice(0, 9);
const HEX = /^#[0-9a-f]{6}$/i, STYLES = ['short', 'long', 'bun', 'none'], BODIES = ['m', 'f'];
function mesh(m) {
  if (!Array.isArray(m) || m.length !== 468 * 3 || !m.every(v => typeof v === 'number' && isFinite(v) && Math.abs(v) < 5)) return null;
  return m.map(v => Math.round(v * 10000) / 10000);
}
function avatar(raw, hasFace, face, def, m) {
  raw = raw && typeof raw === 'object' ? raw : {};
  const c = (v, d) => (HEX.test(v) ? v : d);
  return { face: hasFace ? face : null, mesh: hasFace ? mesh(m) : null, body: BODIES.includes(raw.body) ? raw.body : def.body, skin: c(raw.skin, def.skin), hair: c(raw.hair, def.hair), style: STYLES.includes(raw.style) ? raw.style : def.style, eyes: c(raw.eyes, def.eyes || '#5a3d2b'), top: c(raw.top, def.top), bottom: c(raw.bottom, def.bottom) };
}
const clean = (s, n) => String(s || '').replace(/[<>]/g, '').trim().slice(0, n);

// ---- very small per-IP rate limit for creating gifts
const hits = new Map();
function limit(req, res, next) {
  const ip = req.ip, now = Date.now();
  const list = (hits.get(ip) || []).filter(t => now - t < 3600e3);
  if (list.length >= 20) return res.status(429).json({ error: 'Too many gifts created, try again later.' });
  list.push(now); hits.set(ip, list); next();
}

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, f, cb) => {
      req.giftId = req.giftId || newId();
      const dir = path.join(DATA, req.giftId);
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (req, f, cb) => {
      if (f.fieldname === 'face_from' || f.fieldname === 'face_to') return cb(null, f.fieldname + '.jpg');
      req.count = (req.count || 0) + 1;
      cb(null, `p${req.count}.jpg`);
    }
  }),
  limits: { fileSize: 6 * 1024 * 1024, files: MAX_PHOTOS + 2 },
  fileFilter: (req, f, cb) => cb(null, /^image\/(jpeg|png|webp)$/.test(f.mimetype))
});

app.post('/api/gifts', limit, upload.fields([{ name: 'photos', maxCount: MAX_PHOTOS }, { name: 'face_from', maxCount: 1 }, { name: 'face_to', maxCount: 1 }]), (req, res) => {
  const id = req.giftId;
  const pics = (req.files && req.files.photos) || [];
  if (!id || !pics.length) return res.status(400).json({ error: 'Add at least one photo.' });
  let captions = [];
  try { captions = JSON.parse(req.body.captions || '[]'); } catch (e) {}
  const meta = {
    id,
    from: clean(req.body.from, 30) || 'Someone special',
    to: clean(req.body.to, 30) || 'You',
    plaque: clean(req.body.plaque, 60),
    message: clean(req.body.message, 400),
    avatars: (() => {
      let a = {}, ms = {}; try { a = JSON.parse(req.body.avatars || '{}'); } catch (e) {}
      try { ms = JSON.parse(req.body.meshes || '{}'); } catch (e) {}
      const F = req.files || {};
      return {
        from: avatar(a.from, !!(F.face_from && F.face_from[0]), 'face_from.jpg', { body: 'm', eyes: '#5a3d2b', skin: '#e8b894', hair: '#4a2e1f', style: 'short', top: '#7a5a3c', bottom: '#8b6b4a' }, ms.from),
        to: avatar(a.to, !!(F.face_to && F.face_to[0]), 'face_to.jpg', { body: 'f', eyes: '#4f7fb0', skin: '#f1d0b5', hair: '#e2c27a', style: 'long', top: '#f5f2ee', bottom: '#3d6ea8' }, ms.to)
      };
    })(),
    photos: pics.map((f, i) => ({ file: f.filename, caption: clean(captions[i], 120) })),
    created: Date.now()
  };
  fs.writeFileSync(path.join(DATA, id, 'meta.json'), JSON.stringify(meta));
  res.json({ id, url: `/g/${id}` });
});

app.get('/api/gifts/:id', (req, res) => {
  if (!/^[A-Za-z0-9]{6,12}$/.test(req.params.id)) return res.status(404).json({ error: 'Not found' });
  const f = path.join(DATA, req.params.id, 'meta.json');
  if (!fs.existsSync(f)) return res.status(404).json({ error: 'Not found' });
  const m = JSON.parse(fs.readFileSync(f));
  m.photos = m.photos.map(p => ({ ...p, src: `/gift-files/${m.id}/${p.file}` }));
  const dflt = { skin: '#f0c8a6', hair: '#3b2418', style: 'short', top: '#2b3a55', bottom: '#6b5a45', face: null };
  m.avatars = m.avatars || { from: { ...dflt, hair: '#d9a441', style: 'long', top: '#f4f0ea', bottom: '#3f6fb0', skin: '#f3d2b4' }, to: dflt };
  for (const k of ['from', 'to']) m.avatars[k].faceSrc = m.avatars[k].face ? `/gift-files/${m.id}/${m.avatars[k].face}` : null;
  res.json(m);
});

app.use('/gift-files/:id', (req, res, next) => {
  if (!/^[A-Za-z0-9]{6,12}$/.test(req.params.id)) return res.sendStatus(404);
  express.static(path.join(DATA, req.params.id), { maxAge: '7d', index: false, extensions: [] })(req, res, next);
});

app.use('/vendor/three', express.static(path.join(__dirname, 'node_modules/three/build')));
app.use('/vendor/three-addons', express.static(path.join(__dirname, 'node_modules/three/examples/jsm')));
app.use('/vendor/facemesh', express.static(path.join(__dirname, 'node_modules/@mediapipe/face_mesh')));
app.use('/vendor/delaunator', express.static(path.join(__dirname, 'node_modules/delaunator')));
app.use('/vendor/qr', express.static(path.join(__dirname, 'node_modules/qrcode-generator')));
app.use(express.static(path.join(__dirname, 'public')));
app.get('/g/:id', (req, res) => res.sendFile(path.join(__dirname, 'public/gift.html')));

app.listen(PORT, () => console.log(`Our Museum running on http://localhost:${PORT}`));
