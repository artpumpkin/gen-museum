import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { CollectionItem } from '../types';
import { getBrowserEdition, getPreviewUrl } from '../data/canonical';
import { runtimeExpectation, type OriginalRuntime } from './ArtworkCard';
import { artworkFrame as frameSize, createConstellation, type ArtworkPlacement } from './constellationLayout';

export interface GalleryCanvasHandle {
  zoomIn(): void;
  zoomOut(): void;
  reset(): void;
  focusArtwork(id: string): void;
}
export interface GalleryCamera { zoom: number; visible: number }
interface Props {
  items: CollectionItem[];
  runtime: Record<string, OriginalRuntime>;
  onOpen(item: CollectionItem): void;
  onCameraChange?(camera: GalleryCamera): void;
}
type Node = ArtworkPlacement;
interface Camera { x: number; y: number; zoom: number }
interface Asset { image: HTMLImageElement; state: 'loading' | 'ready' | 'missing' }
type Point = { x: number; y: number };
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

function fitText(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text;
  let end = text.length;
  while (end > 0 && ctx.measureText(text.slice(0, end) + '…').width > width) end--;
  return text.slice(0, end).trimEnd() + '…';
}

function drawMissingPreview(ctx: CanvasRenderingContext2D, node: Node) {
  const { item, w, h } = node;
  const playable = !!getBrowserEdition(item);
  ctx.fillStyle = '#e2dfd3';
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.save();
  ctx.font = '13px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#757d70';
  ctx.fillText(playable ? 'Preview unavailable' : 'Preserved source', 0, 0, w - 38);
  ctx.font = '9px ui-monospace, monospace';
  ctx.fillText(playable ? 'Open to see the artwork' : 'Open to explore the source', 0, 22, w - 38);
  ctx.restore();
}

const GalleryCanvas = forwardRef<GalleryCanvasHandle, Props>(function GalleryCanvas({ items, runtime, onOpen, onCameraChange }, ref) {
  const surface = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const placements = useRef<Map<string, Node> | null>(null);
  if (!placements.current) placements.current = new Map(createConstellation(items).map(node => [node.item.id, node]));
  const api = useRef<GalleryCanvasHandle | null>(null);
  const callbacks = useRef({ onOpen, onCameraChange });
  callbacks.current = { onOpen, onCameraChange };
  const [hovered, setHovered] = useState<CollectionItem | null>(null);
  const [nearestItem, setNearestItem] = useState<CollectionItem | null>(null);
  const [dragging, setDragging] = useState(false);
  const [hasPanned, setHasPanned] = useState(false);
  const [noCanvas, setNoCanvas] = useState(false);
  useImperativeHandle(ref, () => ({
    zoomIn: () => api.current?.zoomIn(),
    zoomOut: () => api.current?.zoomOut(),
    reset: () => api.current?.reset(),
    focusArtwork: (id) => api.current?.focusArtwork(id),
  }), []);

  useEffect(() => {
    const container = surface.current;
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d', { alpha: false });
    if (!container || !canvas || !context) { setNoCanvas(true); return; }
    const ctx = context;
    // App first supplies the complete ordered collection. Filtering changes which
    // pieces are drawn, never their locations within this published constellation.
    const nodes = items.flatMap(item => {
      const placement = placements.current?.get(item.id);
      return placement ? [{ ...placement, item }] : [];
    });
    setHovered(null);
    const assets = new Map<string, Asset>();
    const pointers = new Map<number, Point>();
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let width = 1;
    let height = 1;
    let camera: Camera = { x: 0, y: 25, zoom: 1 };
    let animation: { start: Camera; end: Camera; time: number } | null = null;
    let visible: Node[] = [];
    let nearestID = '__initial__';
    let lastCamera = '';
    let hoverNode: Node | null = null;
    let pointerStart: Point | null = null;
    let gestureStart: { centre: Point; distance: number; camera: Camera } | null = null;
    let dragged = false;
    let raf = 0;
    let disposed = false;
    let renderRequested = true;

    const initialCamera = (): Camera => {
      const narrow = width < 680;
      const anchor = nodes[0];
      const filtered = nodes.length !== placements.current?.size;
      const centre = filtered && anchor ? { x: anchor.x, y: anchor.y } : { x: 0, y: 0 };
      const neighbour = narrow && !filtered && anchor
        ? nodes.filter(node => node !== anchor && Math.abs(node.y - anchor.y) < 250)
          .sort((a, b) => Math.hypot(a.x - anchor.x, a.y - anchor.y) - Math.hypot(b.x - anchor.x, b.y - anchor.y))[0]
        : undefined;
      const phoneSpan = neighbour && anchor ? Math.abs(neighbour.x - anchor.x) + frameSize.width + 14 : 1080;
      // A broad view establishes the collection's scale; Locate moves in close.
      return {
        x: neighbour && anchor ? (anchor.x + neighbour.x) / 2 : centre.x,
        y: (neighbour && anchor ? (anchor.y + neighbour.y) / 2 : centre.y) + (narrow ? 75 : 20),
        zoom: narrow
          ? clamp((width - 36) / phoneSpan, 0.28, 0.42)
          : clamp(Math.min(width / 2800, height / 1700), 0.35, 0.72),
      };
    };
    const toWorld = (point: Point, cam = camera): Point => ({ x: (point.x - width / 2) / cam.zoom + cam.x, y: (point.y - height / 2) / cam.zoom + cam.y });
    const localPoint = (event: PointerEvent | WheelEvent) => {
      const rect = canvas.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };
    const hit = (point: Point): Node | null => {
      const world = toWorld(point);
      return [...visible].reverse().find((n) => Math.abs(world.x - n.x) < n.w / 2 && world.y > n.y - n.h / 2 && world.y < n.y + n.h / 2 + 45) || null;
    };
    const nearest = () => [...visible].sort((a, b) => Math.hypot(a.x - camera.x, a.y - camera.y) - Math.hypot(b.x - camera.x, b.y - camera.y))[0];
    const mark = () => { renderRequested = true; if (!raf && !disposed) raf = requestAnimationFrame(draw); };
    const clearHover = () => { hoverNode = null; setHovered(null); };
    const pointerHover = (node: Node | null, event: PointerEvent) => {
      const next = event.pointerType === 'mouse' ? node : null;
      if (next?.item.id !== hoverNode?.item.id) { hoverNode = next; setHovered(next?.item || null); mark(); }
    };
    const loadImage = (node: Node) => {
      if (assets.has(node.item.id)) return;
      const image = new Image();
      const asset: Asset = { image, state: 'loading' };
      assets.set(node.item.id, asset);
      const preview = getPreviewUrl(node.item);
      if (!preview) { asset.state = 'missing'; return; }
      image.decoding = 'async';
      image.onload = () => { asset.state = 'ready'; mark(); };
      image.onerror = () => {
        asset.state = 'missing'; mark();
      };
      image.src = preview;
    };
    const notify = () => {
      const centre = nearest();
      if ((centre?.item.id || '') !== nearestID) {
        nearestID = centre?.item.id || '';
        setNearestItem(centre?.item || null);
      }
      const cameraSignature = `${Math.round(camera.zoom * 100)}:${visible.length}`;
      if (lastCamera !== cameraSignature) {
        lastCamera = cameraSignature;
        callbacks.current.onCameraChange?.({ zoom: camera.zoom, visible: visible.length });
      }
    };
    function draw(time: number) {
      raf = 0;
      if (disposed || document.hidden) return;
      if (animation) {
        const t = reduced.matches ? 1 : clamp((time - animation.time) / 520, 0, 1);
        const ease = 1 - Math.pow(1 - t, 3);
        camera = { x: animation.start.x + (animation.end.x - animation.start.x) * ease, y: animation.start.y + (animation.end.y - animation.start.y) * ease, zoom: animation.start.zoom + (animation.end.zoom - animation.start.zoom) * ease };
        if (t === 1) animation = null;
      }
      renderRequested = false;
      ctx.fillStyle = '#e9e6da'; ctx.fillRect(0, 0, width, height);
      // A very faint coordinate field makes the canvas feel continuous while panning.
      const spacing = camera.zoom < 0.45 ? 240 : 120;
      const topLeft = toWorld({ x: 0, y: 0 });
      const bottomRight = toWorld({ x: width, y: height });
      ctx.fillStyle = '#9a9e8c45';
      for (let x = Math.floor(topLeft.x / spacing) * spacing; x < bottomRight.x; x += spacing) for (let y = Math.floor(topLeft.y / spacing) * spacing; y < bottomRight.y; y += spacing) {
        ctx.beginPath(); ctx.arc((x - camera.x) * camera.zoom + width / 2, (y - camera.y) * camera.zoom + height / 2, 0.7, 0, Math.PI * 2); ctx.fill();
      }
      const margin = 140 / camera.zoom;
      visible = nodes.filter((n) => n.x + n.w / 2 > topLeft.x - margin && n.x - n.w / 2 < bottomRight.x + margin && n.y + n.h / 2 + 66 > topLeft.y - margin && n.y - n.h / 2 < bottomRight.y + margin);
      ctx.save(); ctx.translate(width / 2, height / 2); ctx.scale(camera.zoom, camera.zoom); ctx.translate(-camera.x, -camera.y);
      for (const node of visible) {
        loadImage(node);
        const asset = assets.get(node.item.id);
        ctx.save(); ctx.translate(node.x, node.y);
        ctx.shadowColor = '#35403626'; ctx.shadowBlur = 28; ctx.shadowOffsetY = 12;
        ctx.fillStyle = '#efecdf'; ctx.fillRect(-node.w / 2 - 7, -node.h / 2 - 7, node.w + 14, node.h + 14);
        ctx.shadowColor = 'transparent';
        if (asset?.state === 'ready') {
          const image = asset.image;
          ctx.fillStyle = '#141414'; ctx.fillRect(-node.w / 2, -node.h / 2, node.w, node.h);
          // Crop the still preview to its frame without stretching the image.
          // Artwork playback and the preserved preview file keep their own dimensions.
          const ratio = Math.max(node.w / image.naturalWidth, node.h / image.naturalHeight);
          const sw = node.w / ratio, sh = node.h / ratio;
          if (sw && sh) ctx.drawImage(image,
            (image.naturalWidth - sw) / 2, (image.naturalHeight - sh) / 2, sw, sh,
            -node.w / 2, -node.h / 2, node.w, node.h);
        } else drawMissingPreview(ctx, node);
        if (hoverNode?.item.id === node.item.id) {
          ctx.strokeStyle = '#a95236'; ctx.lineWidth = 1.5 / camera.zoom;
          ctx.strokeRect(-node.w / 2 - 7, -node.h / 2 - 7, node.w + 14, node.h + 14);
        }
        if (camera.zoom > 0.34) {
          const expectation = runtimeExpectation(node.item, runtime[node.item.id]);
          ctx.fillStyle = '#253c31'; ctx.textAlign = 'left';
          ctx.font = "24px 'Instrument Serif', Georgia, serif";
          ctx.fillText(fitText(ctx, node.item.title, node.w), -node.w / 2, node.h / 2 + 35);
          ctx.font = '8px ui-monospace, monospace'; ctx.fillStyle = '#7b8171';
          ctx.fillText(fitText(ctx, `${String(node.index + 1).padStart(3, '0')} / ${node.item.technologies.slice(0, 2).join(' · ')}`, node.w - 120), -node.w / 2, node.h / 2 + 55);
          ctx.textAlign = 'right'; ctx.fillStyle = '#7c8172';
          const label = expectation.state === 'archive' ? 'ARCHIVE' : expectation.state === 'interaction' ? 'INPUT NEEDED' : 'OPEN TO PLAY';
          ctx.fillText(label, node.w / 2, node.h / 2 + 55, 100);
        }
        ctx.restore();
      }
      ctx.restore();
      notify();
      // Images outside the neighbourhood can be decoded again if revisited.
      if (assets.size > 65) {
        const near = new Set(visible.map((n) => n.item.id));
        for (const [id, asset] of assets) if (!near.has(id) && assets.size > 50) { asset.image.onload = null; asset.image.onerror = null; assets.delete(id); }
      }
      if (animation || renderRequested) mark();
    }
    const moveCamera = (next: Camera, animate = true) => {
      animation = animate && !reduced.matches ? { start: { ...camera }, end: next, time: performance.now() } : null;
      if (!animation) camera = next;
      mark();
    };
    const zoomAt = (factor: number, point: Point = { x: width / 2, y: height / 2 }, animate = false) => {
      const target = animation?.end || camera;
      const world = toWorld(point, target);
      const zoom = clamp(target.zoom * factor, 0.16, 2.3);
      moveCamera({ x: world.x - (point.x - width / 2) / zoom, y: world.y - (point.y - height / 2) / zoom, zoom }, animate);
    };
    api.current = {
      zoomIn: () => zoomAt(1.28, undefined, true),
      zoomOut: () => zoomAt(1 / 1.28, undefined, true),
      reset: () => { setHasPanned(false); clearHover(); moveCamera(initialCamera()); },
      focusArtwork: (id) => {
        const n = nodes.find((node) => node.item.id === id);
        if (!n) return;
        hoverNode = n; setHovered(n.item);
        moveCamera({ x: n.x, y: n.y + 15, zoom: width < 680 ? clamp((width - 48) / n.w, 0.45, 1) : 1 });
        container.focus({ preventScroll: true });
      },
    };
    const resize = () => {
      const rect = container.getBoundingClientRect();
      const first = width === 1;
      width = rect.width; height = rect.height;
      const dpr = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (first) camera = initialCamera();
      mark();
    };
    const twoPointers = () => {
      const [a, b] = [...pointers.values()];
      return { centre: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, distance: Math.hypot(a.x - b.x, a.y - b.y) };
    };
    const down = (event: PointerEvent) => {
      if (event.button !== 0 && event.pointerType !== 'touch') return;
      clearHover();
      const p = localPoint(event); pointers.set(event.pointerId, p);
      canvas.setPointerCapture(event.pointerId);
      animation = null; dragged = false; pointerStart = p;
      container.focus({ preventScroll: true });
      if (pointers.size === 2) { gestureStart = { ...twoPointers(), camera: { ...camera } }; dragged = true; }
    };
    const move = (event: PointerEvent) => {
      const p = localPoint(event);
      const previous = pointers.get(event.pointerId);
      if (previous) {
        pointers.set(event.pointerId, p);
        if (pointers.size === 2 && gestureStart) {
          const gesture = twoPointers();
          const world = toWorld(gestureStart.centre, gestureStart.camera);
          const zoom = clamp(gestureStart.camera.zoom * gesture.distance / Math.max(gestureStart.distance, 1), 0.16, 2.3);
          camera = { x: world.x - (gesture.centre.x - width / 2) / zoom, y: world.y - (gesture.centre.y - height / 2) / zoom, zoom };
          dragged = true;
        } else {
          if (pointerStart && Math.hypot(p.x - pointerStart.x, p.y - pointerStart.y) > 5) dragged = true;
          camera.x -= (p.x - previous.x) / camera.zoom; camera.y -= (p.y - previous.y) / camera.zoom;
        }
        if (dragged) { setDragging(true); setHasPanned(true); clearHover(); }
        mark();
      } else {
        const node = hit(p);
        pointerHover(node, event);
        canvas.style.cursor = node ? 'pointer' : 'grab';
      }
    };
    const up = (event: PointerEvent) => {
      const p = localPoint(event);
      if (pointers.has(event.pointerId) && !dragged && pointers.size === 1) {
        const node = hit(p); if (node) callbacks.current.onOpen(node.item);
      }
      pointers.delete(event.pointerId); gestureStart = null;
      if (!pointers.size) { setDragging(false); pointerStart = null; }
    };
    const cancel = (event: PointerEvent) => { pointers.delete(event.pointerId); gestureStart = null; setDragging(false); };
    const wheel = (event: WheelEvent) => {
      event.preventDefault(); animation = null; setHasPanned(true);
      clearHover();
      if (event.ctrlKey || Math.abs(event.deltaY) > Math.abs(event.deltaX) * 1.2) zoomAt(Math.exp(-event.deltaY * 0.0015), localPoint(event));
      else { camera.x += event.deltaX / camera.zoom; camera.y += event.deltaY / camera.zoom; mark(); }
    };
    const key = (event: KeyboardEvent) => {
      const amount = (event.shiftKey ? 240 : 100) / camera.zoom;
      const directions: Record<string, Point> = { ArrowLeft: { x: -amount, y: 0 }, ArrowRight: { x: amount, y: 0 }, ArrowUp: { x: 0, y: -amount }, ArrowDown: { x: 0, y: amount } };
      if (directions[event.key]) {
        event.preventDefault(); animation = null;
        clearHover();
        camera.x += directions[event.key].x; camera.y += directions[event.key].y; setHasPanned(true); mark();
      } else if (event.key === '+' || event.key === '=') { event.preventDefault(); zoomAt(1.25, undefined, true); }
      else if (event.key === '-') { event.preventDefault(); zoomAt(0.8, undefined, true); }
      else if (event.key === 'Home' || event.key === '0') { event.preventDefault(); api.current?.reset(); }
      else if (event.key === 'Enter') { event.preventDefault(); const node = hoverNode || nearest(); if (node) callbacks.current.onOpen(node.item); }
    };
    const visibility = () => { if (document.hidden) clearHover(); else mark(); };
    const leave = () => { clearHover(); mark(); };
    canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', cancel);
    canvas.addEventListener('pointerleave', leave); canvas.addEventListener('wheel', wheel, { passive: false });
    container.addEventListener('keydown', key); document.addEventListener('visibilitychange', visibility);
    const observer = new ResizeObserver(resize); observer.observe(container);
    document.fonts?.ready.then(() => { if (!disposed) mark(); });
    resize();
    return () => {
      disposed = true; cancelAnimationFrame(raf); observer.disconnect(); api.current = null;
      canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', cancel);
      canvas.removeEventListener('pointerleave', leave); canvas.removeEventListener('wheel', wheel);
      container.removeEventListener('keydown', key); document.removeEventListener('visibilitychange', visibility);
      for (const asset of assets.values()) { asset.image.onload = null; asset.image.onerror = null; }
    };
  }, [items, runtime]);

  const expectation = hovered ? runtimeExpectation(hovered, runtime[hovered.id]) : null;
  const captionLabel = expectation?.state === 'archive' ? 'Archive' : expectation?.state === 'interaction' ? 'Input needed' : 'Open to play';
  return <div className={`gallery-surface${dragging ? ' is-dragging' : ''}`} ref={surface} tabIndex={0} role="region" aria-label="Interactive artwork gallery" aria-describedby="gallery-instructions gallery-nearest">
    <canvas ref={canvasRef} className="gallery-canvas" aria-hidden="true" data-testid="gallery-canvas" />
    <p id="gallery-instructions" className="sr-only">Drag to move around the artworks. Scroll or pinch to zoom. Use arrow keys to move, plus and minus to zoom, Home to return, and Enter to open a nearby artwork. The collection index provides a searchable list of every piece.</p>
    <p id="gallery-nearest" className="sr-only" aria-live="polite">{nearestItem ? `Nearest artwork: ${nearestItem.title}. Press Enter to open it.` : 'No artworks match the current selection.'}</p>
    {nearestItem && <button className="canvas-keyboard-open sr-only" aria-label={`Explore ${nearestItem.title}`} onClick={() => onOpen(nearestItem)} onFocus={() => setHovered(nearestItem)} onBlur={() => setHovered(null)}>Open {nearestItem.title} <span>↗</span></button>}
    {noCanvas && <p className="canvas-unavailable">Open the collection index to explore the artwork on this device.</p>}
    {!hasPanned && <div className="canvas-invitation" aria-hidden="true"><span>Drag to wander</span><i /><b className="canvas-desktop-hint">Scroll to get closer</b><b className="canvas-touch-hint">Drag to explore / pinch to zoom</b></div>}
    {hovered && !dragging && <div className="canvas-caption" aria-live="polite"><span>{hovered.category} / {captionLabel}</span><strong>{hovered.title}</strong><p>{hovered.description}</p><button onClick={() => onOpen(hovered)}>Open artwork <span>↗</span></button></div>}
  </div>;
});
export default GalleryCanvas;
