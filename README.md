# Chase Linzey — Portfolio

Next.js site, hosted on Vercel.

## Editing content
Text, jobs, projects, stats, and the image strip are all in **`app/data.js`**. Change them there; you don't need to touch the layout code.

To add a project, copy one of the objects in `projects`, put its images in `public/images/`, and list them in `images`. The first image becomes the card cover.

## Contact form setup (one time)
The form sends messages straight to your inbox through **Web3Forms** (free).

1. Go to https://web3forms.com, enter `chaselinzey@gmail.com`, and they'll email you an **Access Key**.
2. In Vercel, open the project → **Settings → Environment Variables** and add:
   - Name: `NEXT_PUBLIC_WEB3FORMS_KEY`
   - Value: *(the access key)*
3. Redeploy (Deployments → ⋯ → Redeploy), or just push a commit.

Until the key is added, the Send button opens the visitor's email app with the message filled in, so the form never fails silently.

## Playground
`/playground` holds the interactive sketches (`app/playground/sims.js`). Shared helpers (noise, contours, canvas sizing) live in `app/lib/sketch.js`.

## Run locally
```
npm install
npm run dev
```
