export type MuseumCategory = "Geometry" | "Particles" | "Nature" | "Sound" | "Pixels" | "Play" | "Studies";
export interface P5Edition {
 entryUrl: string; sourceUrl: string; libraryVersion: string;
 surface?: 'canvas' | 'dom';
 fidelity: 'original-source' | 'compatibility-repair' | 'ported';
 repair?: string; interaction?: string;
}
export interface BrowserEdition extends Omit<P5Edition, 'libraryVersion'> {
 runtime: 'p5' | 'browser';
 libraryVersion?: string;
 controls?: { pause: boolean; save: boolean };
 sourceFormat?: 'javascript' | 'html';
}
export interface CollectionItem {
 id: string; title: string; category: MuseumCategory; description: string; technologies: string[];
 origin: "study" | "adaptation" | "experiment" | "work";
 sourcePath: string; archivePath: string; entryFiles: string[];
 status: "legacy" | "archive" | "modern"; legacyUrl?: string; sourceUrl?: string;
 featured?: boolean; color?: string; engine?: string; variantPaths?: string[];
}
