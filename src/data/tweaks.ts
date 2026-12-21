import p5Profiles from './tweaks-p5.json';
import browserProfiles from './tweaks-browser.json';

export type TweakValue = number | string | boolean | { x: number; y: number };
export interface ArtworkTweakControl {
  id: string;
  label: string;
  type: 'number' | 'boolean' | 'color' | 'select' | 'point' | 'text';
  group?: string;
  read: string;
  write: string;
  min?: number;
  max?: number;
  step?: number;
  maxLength?: number;
  options?: Record<string, number | string>;
  x?: { min?: number; max?: number; step?: number };
  y?: { min?: number; max?: number; step?: number };
  default?: TweakValue;
  defaultExpression?: string;
  verify?: string;
}
export interface ArtworkTweakAction {
  id: string;
  label: string;
  run: string;
  group?: string;
  verify?: string;
}
export interface ArtworkTweakProfile {
  ready: string;
  initialize?: string;
  controls: ArtworkTweakControl[];
  actions?: ArtworkTweakAction[];
  refinement: string;
  repairs?: string[];
  hideLegacyGui?: boolean;
}

const authoredProfiles = { ...p5Profiles, ...browserProfiles } as Record<string, ArtworkTweakProfile>;
const profiles=Object.fromEntries(Object.entries(authoredProfiles).map(([id,profile])=>[id,{
  ...profile,
  // FPS is viewer chrome now. Keep every simulation and drawing control, but
  // don't offer a setting that brings a second embedded counter back.
  controls:profile.controls.filter(control=>!['showFrameCounter','hideFPS','show-fps'].includes(control.id)),
  refinement:profile.refinement
    .replace('The frame counter opens hidden so the corner control point stays clear; Original settings shows it again. ','')
    .replace(' The frame counter opens hidden so the corner control point stays clear; Original settings shows it again.','')
    .replace('Refined settings uses a nearer arrival region and hides the frame counter.','Refined settings uses a nearer arrival region.')
    .replace('Hold the pointer to merge them; Refined settings hides the frame counter.','Hold the pointer to merge them.')
    .replace('Refined settings hides the frame counter; Original restores its rare red stars.','Original settings restores its rare red stars.'),
}])) as Record<string,ArtworkTweakProfile>;
export function getArtworkTweaks(id: string): ArtworkTweakProfile | null {
  return profiles[id] ?? null;
}
