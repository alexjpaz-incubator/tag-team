# Tag Team

Labels for your bins, badges and key tags. Keep them in sets, make them yours, and print one label, a set or all of them.

## What's in it

- **Sets**: labels that belong together. It starts with sets for a workshop (hand tools, fasteners, power tools, plumbing, electrical, paint and glue, safety and yard), one for around the house, one of catch-alls (grab bag, travel sack, random, lost and found) and one of write-in labels. Add, rename, copy and delete sets; a deleted set can be put back with Undo, and the starter sets can be put back by name.
- **Labels**: each has a name, an icon, two colors and a pattern behind it. The name is fitted to the label, on two lines when that prints larger. A label with no name is one to write on. Copy, move and delete labels; Undo puts a deleted one back in its place.
- **Icons**: 195 to search, most from Material Design Icons.
- **Search**: the search button at the top opens a field that finds sets by name and labels by name or by what their icon shows. What it finds can be opened, changed or printed in one go.
- **QR codes**: a label's code is made from an address with `{name}`, `{set}` or `{id}` filled in for each label (such as `https://example.com/find?q={name}`). Each set can have its own address, on its page; sets without one use the address for every set, in the settings; and a label can have an address of its own. Print the codes on the labels, or leave a box to put a sticker in.
- **The menu**: the button at the top left opens a drawer with the pages: Sets, Print and Settings. The settings are day or night, the pattern new labels start with, the QR address for every set, and putting the starter sets back. A small gear at the top right opens the settings too.
- **The round button**: at the bottom right of each page, it folds out into what can be done there, such as Print and New set.
- **Print**: three steps, with Back and Next always at the bottom. First what to print (everything, whole sets or single labels) and whether the labels get a QR code. Then the kind of label, with the pages in view as you flip between kinds. Then how many copies, and Print.
- **Installable PWA**: your labels can be looked at and printed offline. Changes need a connection.
- **Android app**: the same pages full screen, with the phone's own print window and a Print shortcut on the app icon. It keeps itself up to date. Get it from Settings, in the phone's browser (`android/README.md`).

## Kinds of label

All on letter paper, upright, with dashed cut lines and a 1 in mark to check the scale.

| Kind | Size | To a page |
|---|---|---|
| Badge, wide | 3.25 × 2 in | 10 |
| Badge, tall | 2 × 3.25 in, turned on its side so the page stays upright | 10 |
| Key tag | 1.7 × 0.93 in | 40 |
| Key tag, fold-over | 1.7 × 0.93 in folded, with a place for a QR sticker on the half that folds behind | 20 |
| Quarter page | 3.75 × 5 in, upright | 4 |
| Half page | 7.5 × 5 in, wide | 2 |
| Full page | 7.5 × 10 in after cutting | 1 |

Badges can leave a box for a QR sticker (27 × 32 mm, for half of a 50 × 30 mm sticker). Every kind but the plain key tag can print the label's QR code instead: in that box on badges, on the half that folds behind on fold-over key tags, and in a corner of the block on quarter, half and full pages. A label with no address prints without one.

## Printing

1. Choose Letter paper and **100% scale** (not "Fit to page") in the print window. For a PDF, choose "Save as PDF" as the printer.
2. Check the 1 in mark with a ruler.
3. Cut on the dashed lines. On fold-over key tags, fold the QR half behind along the dotted line.

## How it's built

Cloudflare Workers. Sets and labels are in one SQLite database inside a Durable Object (`src/store.js`), which needs nothing made before the first deploy; its tables are the `MIGRATIONS` there. The front end is plain HTML, CSS and JS in `public/`, no build step.

- `public/labels.js` draws every label and page, in CSS pixels at 96 to the inch. The page, the Worker and the tests share it. To add a kind of label, add it to `FORMATS` and `INSIDE`.
- `public/starter.js` is the starter sets. A set added there later also goes under `LATER`, so collections that already exist get it once.
- `public/qr-lib.js` is qrcode-generator by Kazuhiko Arase (MIT), unchanged; `qrSvg` in `public/labels.js` draws with it.
- The QR addresses are kept with the labels (`sets.qr_template`, and the `facts` table for the one for every set). Day or night and the starting pattern are kept on the phone.
- `public/icons.js` is made by `npm run icons` from the list in `scripts/icons.mjs`. Add a name from [Material Design Icons](https://pictogrammers.com/library/mdi/) there, or draw one under `OWN`.
- Printing is the browser's own: the pages are HTML at their true size, and only they are shown to the printer (`#print` in `public/styles.css`).
- `android/` is the Android app: a web view on the web app, which prints for the page and updates itself from this repo's releases.

Icons: Material Design Icons, Apache 2.0; a few are drawn for this app. Labels are set in Poppins, SIL Open Font License.

## Run and deploy

`npm install`, `npm run dev` (http://localhost:8787), `npm test`.

A merge to `main` deploys it (`.github/workflows/app.yml`). Cloudflare Access is the only sign-in: without it anyone with the address could read and change everything.
