import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { CollectionItem } from '../types';
import { getBrowserEdition } from '../data/canonical';

export interface OriginalRuntime {
  status: 'rendered' | 'minimal-render-review' | 'needs-interaction' | 'needs-repair';
  issue?: string;
  requirements: string[];
  publicRepair?: string;
}

export function runtimeExpectation(item: CollectionItem, runtime?: OriginalRuntime) {
  const edition = getBrowserEdition(item);
  if (!edition) return { label: 'Archive', state: 'archive', note: '' };
  if (edition.fidelity === 'ported') return { label: 'p5.js port', state: 'ported', note: 'Compared with the preserved implementation. See the artwork information for fidelity details.' };
  if (runtime?.status === 'needs-repair') return { label: 'Needs care', state: 'needs-care', note: 'This original may not open as intended. Its source is here to explore.' };
  if (runtime?.status === 'needs-interaction') return { label: 'Interaction required', state: 'interaction', note: runtime.requirements.length ? runtime.requirements.join(' ') : 'This sketch comes to life with input. Open it to see what it needs.' };
  if (runtime?.status === 'minimal-render-review') return { label: 'Minimal study', state: 'minimal', note: 'A small starting point. The visible output is simple or subtle.' };
  return { label: runtime?.publicRepair ? 'Adjusted original' : 'Original sketch', state: 'legacy', note: runtime?.publicRepair || '' };
}

function seedFrom(value: string) {
  return [...value].reduce((seed, char) => (seed * 31 + char.charCodeAt(0)) >>> 0, 7);
}

function StudyPreview({ item }: { item: CollectionItem }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const context = canvas.getContext('2d');
    if (!context) return;
    const ctx = context;
    let width = 0;
    let height = 0;
    let frame = 0;
    let visible = false;
    let lastFrame = 0;
    const seed = seedFrom(item.id);
    const rand = (i: number) => {
      const n = Math.sin(i * 127.1 + seed) * 43758.5453;
      return n - Math.floor(n);
    };
    const title = item.title.toLowerCase();
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const backgrounds: Record<string, string> = { Geometry: '#ded7c9', Particles: '#202e29', Nature: '#e7dfcc', Sound: '#1f2d37', Pixels: '#c9cfaa', Play: '#df5b35', Studies: '#ece4d4' };
    const foregrounds: Record<string, string> = { Geometry: '#a83920', Particles: '#e4e6a4', Nature: '#263f2e', Sound: '#de7146', Pixels: '#293d35', Play: '#f0dfbf', Studies: '#524c3d' };
    const draw = (time: number) => {
      if (!width || !height) return;
      const t = motion.matches ? 0.4 : time / 9000;
      ctx.fillStyle = backgrounds[item.category] || '#e7dfcc';
      ctx.fillRect(0, 0, width, height);
      ctx.save();
      ctx.translate(width / 2, height / 2);
      const size = Math.min(width, height);
      ctx.strokeStyle = foregrounds[item.category] || '#a83920';
      ctx.fillStyle = foregrounds[item.category] || '#a83920';
      ctx.lineWidth = 1.2;

      if (title.includes('fire') || title.includes('explosion') || title === 'playground') {
        for (let group = 0; group < 4; group++) {
          const cx = (rand(group * 9 + 3) - 0.5) * width * 0.65;
          const cy = (rand(group * 9 + 6) - 0.5) * height * 0.58;
          for (let i = 0; i < 110; i++) {
            const a = rand(i + group * 131) * Math.PI * 2;
            const r = rand(i * 11 + group) * size * (0.1 + (t * 0.3 + group * 0.15) % 0.22);
            ctx.globalAlpha = 0.25 + rand(i * 2) * 0.75;
            ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, rand(i * 3) * 1.9 + 0.4, 0, Math.PI * 2); ctx.fill();
          }
        }
      } else if (title.includes('flow') || item.category === 'Particles') {
        for (let i = 0; i < 95; i++) {
          ctx.globalAlpha = 0.18 + rand(i) * 0.68;
          ctx.beginPath();
          for (let j = 0; j < 70; j++) {
            const x = (j / 69 - 0.5) * width * 1.3;
            const y = Math.sin(x / size * 4 + rand(i) * 6 + t) * size * 0.2 + (rand(i * 3) - 0.5) * height * 0.8;
            if (j === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      } else if (title.includes('tree') || title.includes('root') || title.includes('system')) {
        const branch = (x: number, y: number, length: number, angle: number, depth: number) => {
          const x2 = x + Math.sin(angle) * length;
          const y2 = y - Math.cos(angle) * length;
          ctx.lineWidth = Math.max(0.4, depth * 0.5);
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2); ctx.stroke();
          if (depth > 0) {
            branch(x2, y2, length * 0.73, angle - 0.43 + Math.sin(t) * 0.05, depth - 1);
            branch(x2, y2, length * 0.67, angle + 0.55, depth - 1);
          }
        };
        branch(0, size * 0.41, size * 0.24, 0, 8);
      } else if (title.includes('life') || title.includes('automata') || item.category === 'Pixels') {
        const cell = size / 44;
        for (let x = -24; x < 24; x++) for (let y = -22; y < 22; y++) {
          const value = title.includes('wolfram') ? ((x + 24) & (y + 22)) === 0 : rand(x * 79 + y + Math.floor(t * 1.5)) > 0.54;
          if (value) ctx.fillRect(x * cell, y * cell, cell * 0.88, cell * 0.88);
        }
      } else if (title.includes('text') || title.includes('segment')) {
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = `700 ${size * 0.31}px Georgia`;
        for (let i = 20; i >= 0; i--) {
          ctx.save(); ctx.translate(Math.sin(t + i / 20) * i * 2.2, Math.cos(t * 0.8 + i / 20) * i * 1.4); ctx.scale(1 - i / 55, 1 - i / 55);
          ctx.fillStyle = i % 2 ? '#1f3029' : '#ece0c8'; ctx.strokeText('GEN', 0, 0); ctx.fillText('GEN', 0, 0); ctx.restore();
        }
      } else if (item.category === 'Sound' || title.includes('sine') || title.includes('noise')) {
        for (let i = 0; i < 28; i++) {
          ctx.globalAlpha = 0.35 + i / 60; ctx.beginPath();
          for (let x = -width / 2; x < width / 2; x += 2) {
            const wave = Math.sin(x / size * 7 + t + i * 0.12) * Math.cos(x / size * 2) * size * 0.18 + (i - 14) * size / 60;
            if (x === -width / 2) ctx.moveTo(x, wave); else ctx.lineTo(x, wave);
          }
          ctx.stroke();
        }
      } else if (item.category === 'Nature') {
        for (let i = 0; i < 24; i++) {
          const angle = rand(i) * Math.PI * 2;
          const center = (rand(i * 4) - 0.5) * size * 0.9;
          ctx.beginPath();
          for (let j = 0; j < 38; j++) {
            const x = center + j * size / 180;
            const y = (rand(i * 7) - 0.5) * size + Math.sin(j / 7 + t * 3 + i) * size * 0.025;
            const rx = x * Math.cos(angle) - y * Math.sin(angle);
            const ry = x * Math.sin(angle) + y * Math.cos(angle);
            if (j === 0) ctx.moveTo(rx, ry); else ctx.lineTo(rx, ry);
          }
          ctx.stroke();
        }
      } else {
        const gear = title.includes('gear') || title.includes('spiro') || title.includes('orbit') || title.includes('ribbon');
        if (gear) {
          ctx.rotate(t * 0.14); ctx.lineWidth = 0.8;
          for (let ring = 0; ring < 6; ring++) {
            ctx.globalAlpha = 0.3 + ring / 9;
            ctx.beginPath();
            for (let i = 0; i <= 1400; i++) {
              const a = i / 1400 * Math.PI * 32;
              const x = size * 0.235 * Math.cos(a) + size * (0.11 + ring * 0.013) * Math.cos(a * 2.7 + t);
              const y = size * 0.235 * Math.sin(a) - size * (0.11 + ring * 0.013) * Math.sin(a * 2.7 + t);
              if (!i) ctx.moveTo(x, y); else ctx.lineTo(x, y);
            }
            ctx.stroke();
          }
        } else {
          for (let i = 28; i > 0; i--) {
            ctx.save(); ctx.rotate(Math.sin(t + i * 0.1) * 0.45 + i * 0.018);
            const r = size * 0.014 * i;
            ctx.globalAlpha = 0.4 + (28 - i) / 55;
            if (title.includes('circle')) { ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke(); }
            else ctx.strokeRect(-r, -r, r * 2, r * 2);
            ctx.restore();
          }
        }
      }
      ctx.restore();
    };
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = rect.width; height = rect.height;
      const scale = Math.min(devicePixelRatio, 1.5);
      canvas.width = Math.round(width * scale); canvas.height = Math.round(height * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      draw(performance.now());
    };
    const animate = (time: number) => {
      frame = requestAnimationFrame(animate);
      if (!visible || document.hidden || motion.matches || time - lastFrame < 110) return;
      lastFrame = time; draw(time);
    };
    const observer = new ResizeObserver(resize); observer.observe(canvas);
    const visibility = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }); visibility.observe(canvas);
    resize(); frame = requestAnimationFrame(animate);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); visibility.disconnect(); };
  }, [item.id, item.category, item.title]);
  return <canvas className="artwork-canvas" ref={ref} aria-hidden="true" />;
}

export default function ArtworkCard({ item, index, featured = false, runtime, onOpen }: { item: CollectionItem; index: number; featured?: boolean; runtime?: OriginalRuntime; onOpen: (item: CollectionItem) => void }) {
  const [hasImage, setHasImage] = useState(true);
  useEffect(() => setHasImage(true), [item.id]);
  const expectation = runtimeExpectation(item, runtime);
  const noteId = `expectation-${featured ? 'featured-' : ''}${item.id}`;
  return <button className={`artwork-card${featured ? ' artwork-card-featured' : ''}`} data-artwork-id={item.id} data-category={item.category} data-runtime-state={expectation.state} onClick={() => onOpen(item)} aria-label={`Explore ${item.title}`} aria-describedby={expectation.note ? noteId : undefined}>
    <div className={`artwork-visual category-${item.category.toLowerCase()}`}>
      {hasImage ? <img src={`/previews/${item.id}.webp`} alt="" loading="lazy" onError={() => setHasImage(false)} /> : <StudyPreview item={item} />}
      <span className="artwork-index">{String(index + 1).padStart(2, '0')}</span>
      {!hasImage && <span className="preview-label">Study preview</span>}
      <span className="artwork-open"><ArrowUpRight size={21} strokeWidth={1.5} /></span>
    </div>
    <div className="artwork-heading"><h3>{item.title}</h3><span className={`work-state state-${expectation.state}`}><i />{expectation.label}</span></div>
    <div className="artwork-meta"><span>{item.category}</span><span>{item.technologies.slice(0, 2).join(' / ')}</span></div>
    {featured && <p>{item.description}</p>}
    {expectation.note && <p className="runtime-note" id={noteId}>{expectation.note}</p>}
  </button>;
}
