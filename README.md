# Our Museum

Gift your photos as a walkable 3D museum. The giver uploads photos, gets a heart-styled QR code, and the receiver scans it and walks through a gallery of those photos with two little avatars, ending in a cinema room with a final message.

## Run it
1. Install Node.js 18 or newer.
2. Double-click `start.bat` (or run `npm install` then `npm start`).
3. Open http://localhost:3000, upload photos, create the museum.

Phones on the same Wi-Fi can open `http://YOUR-PC-IP:3000`. For real customers, deploy it to a host that runs Node.js and set the `PORT` environment variable if needed. The QR code uses the address you opened the site from, so create gifts on the live domain.

## How it works
- `server.js`: Express API. `POST /api/gifts` stores photos in `data/<id>/`, `GET /api/gifts/:id` returns them.
- `public/index.html`: landing and creator page (resizes photos in the browser, makes the QR).
- `public/gift.html` and `public/js/gallery.js`: the 3D museum (three.js). WASD or joystick to walk, drag to look, tap a photo to enlarge.

## Notes
- Gifts are public to anyone with the link, which is random and hard to guess.
- `data/` holds customer photos. Back it up, and keep it out of git.
