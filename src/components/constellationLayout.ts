import type { CollectionItem } from '../types';

export const artworkFrame = { width: 480, height: 320 };
export interface ArtworkPlacement {
  item: CollectionItem;
  x: number;
  y: number;
  w: number;
  h: number;
  index: number;
}

// The upright frame, title and small caption occupy one rectangle. Keep a clear
// passage around that whole rectangle, including when neighbouring art is taller.
const separation = { x: artworkFrame.width + 14 + 72, y: artworkFrame.height + 14 + 60 + 72 };

function seededRandom(id: string) {
  let seed = 2166136261;
  for (const character of id) seed = Math.imul(seed ^ character.charCodeAt(0), 16777619);
  return () => {
    seed += 0x6d2b79f5;
    let value = Math.imul(seed ^ seed >>> 15, 1 | seed);
    value ^= value + Math.imul(value ^ value >>> 7, 61 | value);
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
}

export function createConstellation(items: readonly CollectionItem[]): ArtworkPlacement[] {
  const placed: ArtworkPlacement[] = [];
  let sumX = 0, sumY = 0;
  for (const [index, item] of items.entries()) {
    const random = seededRandom(item.id);
    let point = { x: 0, y: 0 };
    if (index) {
      let radius = Math.sqrt(index + 1) * 430;
      let best: { x: number; y: number; score: number } | null = null;
      // Select a relaxed nearby location, balancing the occupied field around its
      // centre. Sampling has no rows, rings, theme groups or viewport dependency.
      while (!best) {
        for (let attempt = 0; attempt < 160; attempt++) {
          const angle = random() * Math.PI * 2;
          const distance = Math.sqrt(random()) * radius;
          const x = Math.cos(angle) * distance * 1.18;
          const y = Math.sin(angle) * distance * 0.9;
          if (placed.some(node => Math.abs(node.x - x) < separation.x && Math.abs(node.y - y) < separation.y)) continue;
          const balanceX = (sumX + x) / (index + 1);
          const balanceY = (sumY + y) / (index + 1);
          const score = Math.hypot(x / 1.18, y / 0.9) + Math.hypot(balanceX, balanceY) * 1.8;
          if (!best || score < best.score) best = { x, y, score };
        }
        radius *= 1.18;
      }
      point = best;
    }
    placed.push({ item, index, ...point, w: artworkFrame.width, h: artworkFrame.height });
    sumX += point.x; sumY += point.y;
  }
  return placed;
}
