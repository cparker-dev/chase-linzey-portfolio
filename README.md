# Chase Linzey — Portfolio

Next.js site, hosted on Vercel.

## Editing content
Text, jobs, projects, stats, and the image strip are all in **`app/data.js`**. Change them there; you don't need to touch the layout code.

To add a project, copy one of the objects in `projects`, put its images in `public/images/`, and list them in `images`. The first image becomes the card cover.

### Hero slideshow
The big image at the top rotates through `heroSlides` in `app/data.js` (about every 6.5 seconds, pausing on hover). Each slide has:
- `focus` — the part of the board to keep in frame, as `"x% y%"` (e.g. `"50% 80%"` = centred, near the bottom)
- `zoom` — how far to crop in (1 = none) so board titles and labels stay out of frame
Clicking the slideshow opens the full, uncropped board. Images in the strip underneath open full screen too.

### Images
Keep images around 3200 px on the long side and saved as RGB (not CMYK) JPEGs. Before each build, `scripts/blur.mjs` makes the small blurred previews that photos fade in from (`app/blur.json`); run `npm run blur` after adding images if you want them locally too.

## Contact form setup (one time)
The form sends messages straight to your inbox through **Web3Forms** (free).

1. Go to https://web3forms.com, enter `chaselinzey@gmail.com`, and they'll email you an **Access Key**.
2. In Vercel, open the project → **Settings → Environment Variables** and add:
   - Name: `NEXT_PUBLIC_WEB3FORMS_KEY`
   - Value: *(the access key)*
3. Redeploy (Deployments → ⋯ → Redeploy), or just push a commit.

Until the key is added, the Send button opens the visitor's email app with the message filled in, so the form never fails silently.

## Playground
`/playground` holds eight interactive sketches (`app/playground/sims.js`): Terrain & Runoff, Sun & Shade, Rain Garden, Urban Heat, Planting Over Time, Grow a Tree, Phyllotaxis, and Flocking. Link straight to one with its id, e.g. `/playground#rain`, `#heat`, `#grow`. Shared helpers (noise, contours, canvas sizing) live in `app/lib/sketch.js`.

## Run locally
```
npm install
npm run dev
```
