import imported from './imported.json';
import custom from './custom.json';
import runtime from './runtime.json';
import curation from './curation.json';
import browserEditions from './browser-editions.json';
import interactions from './interactions.json';
import previewOverrides from './preview-overrides.json';
import type { BrowserEdition, CollectionItem, P5Edition } from '../types';

const importedItems = imported as CollectionItem[];
export const customItems = custom as CollectionItem[];
type Presentation = Partial<Pick<CollectionItem, 'title' | 'description' | 'technologies' | 'category'>>;
const presentation = (curation as typeof curation & { presentation?: Record<string, Presentation> }).presentation ?? {};

// Register a port only after comparison with its preserved implementation.
const portFiles = import.meta.glob<Record<string, P5Edition>>('./ports.json', { eager: true, import: 'default' });
const ports = portFiles['./ports.json'] ?? {};
const originalP5Ids = new Set(importedItems.filter(item => item.id.startsWith('p5-') && item.legacyUrl && item.sourceUrl).map(item => item.id));
const customP5Ids = new Set(customItems.filter(item => item.technologies.includes('p5.js') && item.legacyUrl && item.sourceUrl).map(item => item.id));

type InteractionGuide = { live: string; sourceOnly: string };
const instructionGuides = interactions as Record<string, InteractionGuide>;

// Explicit screenshot registration stays independent of interaction instructions.
export const originalPreviewIds = new Set([
 'local-loxodrome',
 'p5-nature-of-code-autonomous-agents-circle-path-steering',
 'p5-nature-of-code-autonomous-agents-flow-field',
 'p5-nature-of-code-autonomous-agents-heart-path-steering',
 'p5-nature-of-code-autonomous-agents-morocco-flag',
 'p5-nature-of-code-cellular-automata-the-game-of-life',
 'p5-nature-of-code-fractals-l-systems',
 'p5-nature-of-code-fractals-roots',
 'p5-oop-cannon',
 'p5-oop-cut-through-particles',
 'p5-oop-dna',
 'p5-oop-gear',
 'p5-oop-gear-redo',
 'p5-oop-mountain',
 'p5-oop-rounded-rectangles',
 'p5-oop-spirograph',
 'p5-oop-worm-redo',
 'p5-p5-js-sound-library-p5-fft',
 'pixi-oop-fireworks',
]);

const featuredIds = new Set([
 'p5-oop-cut-through-particles', 'p5-oop-gear-redo', 'p5-oop-mountain',
 'p5-nature-of-code-autonomous-agents-flow-field',
 'p5-nature-of-code-autonomous-agents-heart-path-steering',
 'p5-nature-of-code-autonomous-agents-morocco-flag', 'p5-oop-cannon',
 'p5-oop-worm-redo', 'p5-oop-rounded-rectangles',
 'pixi-oop-fireworks', 'local-loxodrome',
]);

const repairs: Record<string, string> = {
 'p5-nature-of-code-autonomous-agents-flow-field': 'The browser copy corrects an out-of-range lookup at the field edge. The original triangles, colors, field and controls are retained.',
 'p5-video-and-pixels-loadimage-url': 'The historical remote image is unavailable. This browser copy uses the image saved with the original project and labels the substitution.',
 'p5-using-apis-time-zone-api-json': 'The historical time service is unavailable. This browser copy uses the device clock for Casablanca and labels that change.',
 'p5-video-and-pixels-video-effects-with-seriously-js': 'The missing genuine Seriously.js library and blur effect were restored. A supported camera and permission are still required.',
};

export function getCanonicalP5(item: CollectionItem): P5Edition | null {
 if (item.origin === 'work') return null;
 const port = ports[item.id];
 if (port?.entryUrl && port.sourceUrl && port.libraryVersion && port.fidelity === 'ported') return { ...port, interaction: instructionGuides[item.id]?.live ?? port.interaction };
 if ((!originalP5Ids.has(item.id) && !customP5Ids.has(item.id)) || !item.legacyUrl || !item.sourceUrl) return null;
 const repair = repairs[item.id];
 return {
  entryUrl: item.legacyUrl,
  sourceUrl: item.sourceUrl,
  libraryVersion: originalP5Ids.has(item.id) ? '0.6.1' : '1.11.11',
  ...(item.id === 'p5-p5-js-dom-library-the-slider-dance' ? { surface: 'dom' as const } : {}),
  fidelity: repair ? 'compatibility-repair' : 'original-source',
  ...(repair ? { repair } : {}),
  interaction: instructionGuides[item.id]?.live,
 };
}

// Native browser studies remain distinct from genuine p5 editions.
export function getBrowserEdition(item: CollectionItem): BrowserEdition | null {
 if (item.origin === 'work') return null;
 const p5 = getCanonicalP5(item);
 if (p5) return { ...p5, runtime: 'p5' };
 const edition = (browserEditions as Record<string, BrowserEdition>)[item.id];
 return edition?.entryUrl && edition.sourceUrl
  ? { ...edition, runtime: 'browser', interaction: instructionGuides[item.id]?.live ?? edition.interaction }
  : null;
}

// The complete source collection is preserved independently of public curation.
export function getCompleteCollection(): CollectionItem[] {
 const combined = [...importedItems, ...customItems].filter((item, index, items) => items.findIndex(candidate => candidate.id === item.id) === index);
 return combined.map(item => {
  const edition = getBrowserEdition(item);
  return {
   ...item,
   ...presentation[item.id],
   ...(edition?.fidelity === 'ported' ? { technologies: ['p5.js', 'WebGL'] } : {}),
   status: edition ? 'legacy' : 'archive',
   ...(featuredIds.has(item.id) && item.featured === undefined ? { featured: true } : {}),
  };
 });
}

export function getCollection(): CollectionItem[] {
 const hidden = new Set(Object.keys(curation.hidden));
 return getCompleteCollection().filter(item => item.origin !== 'work' && !hidden.has(item.id));
}

export function getInteraction(item: CollectionItem): string {
 const edition = getBrowserEdition(item);
 const guide = instructionGuides[item.id];
 if (edition && guide) return guide.live;
 if (guide) return guide.sourceOnly;
 if (edition?.interaction) return edition.interaction;
 if (item.id === 'p5-nodejs-tic-tac-toe' || item.id === 'p5-nodejs-websockets') return 'The original study needs its Socket.IO server and connected browsers.';
 return 'Source only. Explore the preserved implementation in Code.';
}

export function getPreviewUrl(item: CollectionItem): string | undefined {
 const cleanPreview = (previewOverrides as Record<string, string>)[item.id];
 if (cleanPreview) return cleanPreview;
 if (originalPreviewIds.has(item.id)) return `/previews/${item.id}-original.webp`;
 return (runtime.items as Record<string, { preview?: string }>)[item.id]?.preview;
}
