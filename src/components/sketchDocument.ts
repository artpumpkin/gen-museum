const escapeAttribute = (value: string) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

const isMuseumControl = (element: HTMLScriptElement) => !element.src && /['"]gen-control['"]/.test(element.textContent || '') && /['"]gen-(?:ready|error)['"]/.test(element.textContent || '');
const isExecutableScript = (element: HTMLScriptElement) => !element.type || /^(?:text|application)\/(?:javascript|ecmascript)$|^module$/i.test(element.type);
const isVendorScript = (src: string) => /(?:^|\/)(?:libs|_vendor|vendor)\/|(?:^|\/)(?:p5\.|pixi[.-]|three[.-]|jquery[.-]|seriously[.-]|dat[.-]|gl-matrix[.-])/i.test(src);
const isAuthorScript = (element: HTMLScriptElement) => isExecutableScript(element) && !isMuseumControl(element) && !isVendorScript(element.getAttribute('src') || '');

const removeMuseumControls = (document: Document) => {
  document.querySelectorAll('script').forEach((element) => { if (isMuseumControl(element)) element.remove(); });
};

export function getAuthorScripts(html: string): Array<{ src?: string; code?: string }> {
  const document = new DOMParser().parseFromString(html, 'text/html');
  return Array.from(document.querySelectorAll('script')).filter(isAuthorScript).flatMap<{ src?: string; code?: string }>((element) => {
    const src = element.getAttribute('src');
    if (src) return [{ src }];
    const code = element.textContent || '';
    return code.trim() ? [{ code }] : [];
  });
}

export function stripMuseumControls(html: string): string {
  const document = new DOMParser().parseFromString(html, 'text/html');
  removeMuseumControls(document);
  return '<!doctype html>' + document.documentElement.outerHTML;
}

export function prepareSketchDocument(html: string, entryUrl: string, options: { artworkId?: string; code?: string; run?: number; surface?: 'canvas' | 'dom'; runtime?: 'p5' | 'browser'; libraryVersion?: string; sourceFormat?: 'javascript' | 'html'; tweaks?: ArtworkTweakProfile | null } = {}): string {
  const document = new DOMParser().parseFromString(options.sourceFormat === 'html' && options.code !== undefined ? options.code : html, 'text/html');
  // Replace museum transport wrappers so one control produces one action.
  removeMuseumControls(document);
  document.querySelectorAll('base').forEach((element) => element.remove());
  const base = new URL('./', new URL(entryUrl, location.origin)).href;
  document.head.insertAdjacentHTML('afterbegin', `<base href="${escapeAttribute(base)}">`);
  if (options.runtime === 'browser') document.querySelectorAll('img').forEach((image) => { if (!image.hasAttribute('crossorigin')) image.crossOrigin = 'anonymous'; });
  if (options.code !== undefined && options.sourceFormat !== 'html') {
    document.querySelectorAll('script').forEach((element) => {
      if (isAuthorScript(element)) element.remove();
    });
    const script = document.createElement('script');
    // HTML parsing must not treat a JavaScript string as the end of this script.
    script.textContent = options.code.replace(/<\/script/gi, (match) => match.replace('</', '<\\/'));
    document.body.append(script);
  }
  const bridge = document.createElement('script');
  bridge.textContent = `(() => {
    const browserRuntime = ${options.runtime === 'browser'};
    if (browserRuntime) {
      // An opaque iframe needs CORS image requests to retain the original
      // Canvas pixel/texture operations. The image bytes and drawing stay intact.
      const OriginalImage = window.Image;
      window.Image = new Proxy(OriginalImage, { construct(target, args) {
        const image = Reflect.construct(target, args);
        image.crossOrigin = 'anonymous';
        return image;
      } });
      // Preserve isolation: no artwork receives the museum's origin storage.
      // The one native clock that saves its theme gets private frame-local state.
      try { void window.localStorage; }
      catch {
        const values = new Map();
        Object.defineProperty(window, 'localStorage', { configurable: true, value: {
          get length() { return values.size; },
          key(index) { return Array.from(values.keys())[index] ?? null; },
          getItem(key) { return values.get(String(key)) ?? null; },
          setItem(key, value) { values.set(String(key), String(value)); },
          removeItem(key) { values.delete(String(key)); },
          clear() { values.clear(); },
        } });
      }
    }
    // These original Pixi studies declare app with let, rather than on window.
    // Read the original application only when its own browser runtime is active.
    const nativeApplication = () => {
      if (!browserRuntime) return null;
      try { return typeof app !== 'undefined' && app?.ticker && app?.renderer && app?.stage ? app : null; }
      catch { return null; }
    };
    const captureFrame = () => {
      window.genCaptureFrame?.();
      const application = nativeApplication();
      // Redraw the current Pixi scene without advancing its original ticker/model.
      if (application) application.renderer.render(application.stage);
    };
    const report = (type, message) => parent.postMessage({type, message, run:${options.run || 0}}, '*');
    addEventListener('keydown', event => { if (event.key === 'Escape') report('gen-close'); });
    addEventListener('error', event => report('gen-error', event.message));
    addEventListener('unhandledrejection', event => report('gen-error', String(event.reason)));
    addEventListener('message', event => {
      if (event.source !== parent || event.data?.type !== 'gen-control') return;
      const action = event.data.action;
      if (action === 'pause') {
        if (browserRuntime) nativeApplication()?.ticker.stop();
        else {
          window.noLoop?.();
          // Historical p5 leaves one already-requested draw queued after
          // noLoop. Cancel it so Pause freezes the current frame immediately.
          const pending=window.p5?.instance?._requestAnimId;
          if (pending!==undefined) window.cancelAnimationFrame(pending);
        }
        window.genPause?.(); window.getAudioContext?.()?.suspend();
      }
      if (action === 'play') { if (browserRuntime) nativeApplication()?.ticker.start(); else window.loop?.(); window.genPlay?.(); window.getAudioContext?.()?.resume(); }
      if (action === 'save') {
        captureFrame();
        if (typeof window.saveCanvas === 'function') window.saveCanvas('gen-artwork', 'png');
        else if (browserRuntime) {
          const canvas = document.querySelector('canvas');
          if (canvas) { const link = document.createElement('a'); link.download = 'gen-artwork.png'; link.href = canvas.toDataURL('image/png'); link.click(); }
        }
      }
    });
    addEventListener('load', () => {
      let tries = 0;
      const ready = () => {
        const canvasReady = !!document.querySelector('canvas');
        const domReady = ${options.surface === 'dom'} && (browserRuntime ? !!document.querySelector('svg, body > :not(script):not(style):not(link)') : window.p5?.instance?._setupDone && !!document.querySelector('input[type="range"]'));
        if (canvasReady || domReady) report('gen-ready');
        else if (++tries < 40) setTimeout(ready, 100);
      };
      ready();
    });
  })();`;
  document.head.insertBefore(bridge, document.head.querySelector('script'));
  const serialize = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');
  const viewerContext={id:options.artworkId,run:options.run||0,runtime:options.runtime,surface:options.surface,entryUrl};
  const viewerBridge = document.createElement('script');
  viewerBridge.textContent = `(${performanceRuntime})(${serialize(viewerContext)});(${viewportRuntime})(${serialize(viewerContext)});`;
  // Observe the original render loop and viewport from the start. The saved
  // source and its Code view remain intact; viewer chrome lives outside it.
  document.head.insertBefore(viewerBridge, document.head.querySelector('script'));
  if (options.tweaks) {
    const tweakBridge = document.createElement('script');
    tweakBridge.textContent = `(${tweaksRuntime})(${serialize(options.tweaks)}, ${serialize({run:options.run||0,runtime:options.runtime,libraryVersion:options.libraryVersion})});`;
    document.head.append(tweakBridge);
  }
  return '<!doctype html>' + document.documentElement.outerHTML;
}
import tweaksRuntime from './artworkTweaksRuntime.js?raw';
import performanceRuntime from './artworkPerformanceRuntime.js?raw';
import viewportRuntime from './artworkViewportRuntime.js?raw';
import type { ArtworkTweakProfile } from '../data/tweaks';
