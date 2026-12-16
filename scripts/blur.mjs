// Builds tiny blurred previews for every image in public/images, so photos
// fade in from a soft color preview instead of an empty box.
// Runs automatically before `npm run build` (see "prebuild" in package.json).
// If anything goes wrong it writes an empty list and the site still builds.
import fs from "node:fs";
import path from "node:path";

const dir = path.join(process.cwd(), "public", "images");
const out = path.join(process.cwd(), "app", "blur.json");
const map = {};

try {
  const { default: sharp } = await import("sharp");
  const files = fs.readdirSync(dir).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort();
  for (const f of files) {
    const buf = await sharp(path.join(dir, f)).rotate().resize(16, 16, { fit: "inside" }).toColorspace("srgb").jpeg({ quality: 60 }).toBuffer();
    map[`/images/${f}`] = `data:image/jpeg;base64,${buf.toString("base64")}`;
  }
  console.log(`blur: ${files.length} previews`);
} catch (err) {
  console.warn("blur: skipped (" + err.message + ")");
}

fs.writeFileSync(out, JSON.stringify(map, null, 0) + "\n");
