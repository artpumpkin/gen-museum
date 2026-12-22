# GEN · A living museum of code

A zoomable canvas gallery for creative coding. Browse still previews, open a sketch, then inspect and edit its source in the browser. Closing the player releases the running sketch. Edits stay in the current session.

[Explore the full museum](https://gen.lachkar.me/) · [Gallery layout](src/components/constellationLayout.ts) · [Sketch player](src/components/SketchPlayer.tsx)

| Spirograph | Mountain | Loxodrome |
| --- | --- | --- |
| ![Rolling circles](public/previews/new-spirograph.png) | ![Layered landscape](public/previews/new-mountain.png) | ![Constant-bearing curve](public/previews/new-loxodrome.png) |

This edition includes the React and TypeScript gallery engine and six self-contained p5.js examples. The hosted collection has additional artworks and integrations. The full archive and legacy libraries stay outside this repository.

## Run locally

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

Open the local Vite URL. Drag to pan, scroll to zoom, or use the collection index. Try the rotating helix, move the pointer through Particles, or click Mountain to generate a new landscape.

## Add a sketch

Use a trusted global-mode p5.js file with a setup function. Choose a unique title. The importer copies the code into public/art and registers a new entry in src/data/custom.json.

```sh
npm run add:art -- --title "Orbit" --file ./orbit.js --category Geometry --description "Click to reset."
```

The player runs JavaScript. Review sketches before adding them. Keep private data and credentials out of the gallery. The player uses a sandboxed frame, and the generated standalone art pages can also be opened directly.

## Build and verify

```sh
npm run build
npx playwright install chromium
npm test
```

The build copies p5.js and its license from the installed package. The browser check opens the built gallery for each registered sample, checks for a visible canvas and closes the player. To regenerate thumbnails, run `npm run previews` after building, then rebuild. Serve dist/ at your site's root.

## Credits and license

MIT © Salah-Eddine Lachkar for the engine and example code in this repository. The license does not cover other works on the hosted site. Third-party libraries retain their respective licenses. Thanks to [Daniel Shiffman and The Coding Train](https://thecodingtrain.com/) for inspiring the early creative coding studies.
