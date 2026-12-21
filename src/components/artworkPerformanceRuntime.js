function initializeArtworkPerformance(context) {
  // This transport is installed before libraries/author scripts. It observes
  // existing draws; it never calls draw(), redraw(), render(), or an art timer.
  const p5Counters = new Set([
    'p5-oop-cut-through-particles', 'p5-oop-particles',
    'p5-video-and-pixels-spiral-raster', 'p5-video-and-pixels-manipulating-pixels',
    'p5-matter-js-bridge', 'p5-matter-js-cloth-simulation',
    'p5-nature-of-code-autonomous-agents-circle-path-steering',
    'p5-nature-of-code-autonomous-agents-flow-field',
    'p5-nature-of-code-autonomous-agents-steering-arrows',
    'p5-p5-js-sound-library-sinewave',
  ]);
  const canvasHelpers = new Set([
    'canvas-canvas-api-startup-project', 'canvas-projects-oop-bezier-curve',
    'canvas-projects-oop-quadratic-bezier-curve', 'canvas-projects-oop-repeated-text',
    'canvas-projects-oop-fireworks', 'canvas-projects-oop-sixteen-segments-display',
  ]);
  const canvasCounters = new Set([
    'canvas-projects-getting-started-load-images', 'canvas-projects-getting-started-marble-ball',
    'canvas-projects-oop-n-tuple-cannon', 'canvas-projects-oop-iclock',
  ]);
  const pixiCounters = new Set([
    'pixi-getting-started-dat-gui', 'pixi-oop-n-tuple-cannon',
    'pixi-oop-rectangles-animation', 'pixi-oop-sixteen-segments-display', 'pixi-oop-fireworks',
  ]);
  const id = context.id;
  const mode = context.runtime === 'browser' && context.surface === 'dom' ? 'display' : 'artwork';
  const originalRAF = window.requestAnimationFrame.bind(window);
  let suppressedDepth = 0;
  let suppressedTextCalls = 0;
  let suppressedDiagnosticTextCalls = 0;
  let preservedCountTextCalls = 0;
  let removedHudObjects = 0;
  let frames = 0;
  let lastFrame = 0;
  let lastRAFFTime = null;
  let callbackFrame = null;
  let outsidePending = false;
  let requestedPause = false;
  let hookedP5 = false;
  let mainCanvas = null;
  const samples = [];
  const installed = new Set();
  const wrapped = new WeakMap();
  const hudLabels = new WeakSet();
  const now = () => performance.now();
  const record = timestamp => {
    frames++;
    lastFrame = timestamp;
    samples.push(timestamp);
    while (samples.length > 1 && samples[0] < timestamp - 2000) samples.shift();
  };
  const scoped = (original, name) => {
    if (typeof original !== 'function') return original;
    if (wrapped.has(original)) return wrapped.get(original);
    const replacement = function(...args) {
      suppressedDepth++;
      try { return Reflect.apply(original, this, args); }
      finally { suppressedDepth--; }
    };
    wrapped.set(original, replacement);
    wrapped.set(replacement, replacement);
    installed.add(name);
    return replacement;
  };
  // These expressions read only audited, existing global bindings. A let/class
  // author binding is deliberately not assumed to be a property of window.
  const getFPS = new Function('try { return typeof fps === "undefined" ? null : fps; } catch { return null; }');
  const getApplication = new Function('try { return typeof app === "undefined" ? null : app; } catch { return null; }');
  const getMountainStep = id === 'p5-oop-mountain'
    ? new Function('try { return typeof inc === "undefined" ? null : inc; } catch { return null; }')
    : null;
  const suppress = () => {
    if (p5Counters.has(id)) {
      const fps = getFPS();
      if (typeof fps === 'function' && /frameRate\s*\(/.test(Function.prototype.toString.call(fps))) {
        window.fps = scoped(fps, 'p5-fps-helper');
      }
    }
    if (canvasCounters.has(id)) {
      const counter = getFPS();
      // Leave its metric/timing routine and its return value intact. Only text
      // painted while this exact diagnostic routine executes is suppressed.
      if (counter && typeof counter.update === 'function') counter.update = scoped(counter.update, 'canvas-fps-update');
    }
    if (pixiCounters.has(id)) {
      const counter = getFPS();
      const application = getApplication();
      if (!counter || !application?.stage) return;
      const remove = () => {
        if (counter.fps) {
          const label = counter.fps;
          if (!hudLabels.has(label)) { hudLabels.add(label); removedHudObjects++; }
          application.stage.removeChild(label);
          installed.add('pixi-fps-label');
        } else if (id === 'pixi-getting-started-dat-gui') {
          // This one factory keeps its FPS Text in a closure. Identify the
          // audited numeric green Arial label at (2,2), not other scene text.
          for (const label of [...application.stage.children]) {
            if (label.style?.fontFamily === 'Arial' && label.style?.fontSize === 16 &&
                String(label.style?.fill).toLowerCase() === '#18ff0b' &&
                label.position?.x === 2 && label.position?.y === 2 && /^\d+$/.test(String(label.text))) {
              if (!hudLabels.has(label)) { hudLabels.add(label); removedHudObjects++; }
              application.stage.removeChild(label);
              installed.add('pixi-fps-label');
            }
          }
        }
      };
      const update = counter.update;
      if (typeof update === 'function' && !wrapped.has(update)) {
        const replacement = function(...args) {
          try { return Reflect.apply(update, this, args); }
          finally { remove(); }
        };
        wrapped.set(update, replacement); wrapped.set(replacement, replacement);
        counter.update = replacement;
      }
      remove();
    }
  };
  const isMainCanvas = renderer => {
    const canvas = renderer.canvas;
    if (!canvas?.isConnected) return false;
    if (!mainCanvas?.isConnected) mainCanvas = document.querySelector('canvas');
    return canvas === mainCanvas;
  };
  const painted = renderer => {
    // Some newer p5 builds do not execute the historical post hook. Retain
    // native paint observation until a real post callback proves it active.
    if (context.runtime === 'p5' && hookedP5 || !isMainCanvas(renderer)) return;
    // Marble draws synchronously from setup(), before load or the first RAF.
    // Its background paint follows creation of the FPS instance, so install
    // the exact diagnostic scope now, before that first update can paint.
    if (canvasCounters.has(id) && !installed.has('canvas-fps-update')) suppress();
    if (callbackFrame) callbackFrame.painted = true;
    else if (!outsidePending) {
      outsidePending = true;
      queueMicrotask(() => {
        outsidePending = false;
        if (context.runtime !== 'p5' || !hookedP5) record(now());
      });
    }
  };
  const wrapPaint = (prototype, names) => {
    if (!prototype) return;
    for (const name of names) {
      const original = prototype[name];
      if (typeof original !== 'function') continue;
      prototype[name] = function(...args) {
        if (suppressedDepth && (name === 'fillText' || name === 'strokeText')) {
          suppressedTextCalls++;
          if (id === 'p5-oop-cut-through-particles' &&
              /^(?:-?\d+(?:\.\d+)?|NaN|Infinity)\s*\|\s*Particles:/.test(String(args[0]))) {
            // The helper still runs, but its particle-count readout is viewer
            // diagnostics too. Keep the drawing free of the entire old HUD.
            suppressedDiagnosticTextCalls++;
            installed.add('particle-count-label');
          }
          return undefined;
        }
        const result = Reflect.apply(original, this, args);
        painted(this);
        return result;
      };
    }
  };
  // Historical p5 has a genuine post hook, so do not intercept its thousands
  // of particle/geometry primitives merely to count a single completed draw.
  if (context.runtime === 'browser') {
    wrapPaint(window.CanvasRenderingContext2D?.prototype,
      ['clearRect', 'fillRect', 'strokeRect', 'fill', 'stroke', 'drawImage', 'putImageData', 'fillText', 'strokeText']);
  } else if (p5Counters.has(id)) {
    wrapPaint(window.CanvasRenderingContext2D?.prototype, ['fillText', 'strokeText']);
  }
  if (context.runtime === 'browser' || id === 'pixi-oop-fireworks' || id === 'local-loxodrome') {
    wrapPaint(window.WebGLRenderingContext?.prototype, ['clear', 'drawArrays', 'drawElements']);
    wrapPaint(window.WebGL2RenderingContext?.prototype, ['clear', 'drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']);
  }
  if (canvasHelpers.has(id) && window.CanvasRenderingContext2D) {
    const prototype = window.CanvasRenderingContext2D.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(prototype, '_fps');
    if (!descriptor || descriptor.configurable) {
      let helper = descriptor?.value;
      Object.defineProperty(prototype, '_fps', {
        configurable: true, enumerable: descriptor?.enumerable ?? true,
        get() { return helper; },
        set(value) { helper = scoped(value, 'canvas-context-fps-helper'); },
      });
      if (helper) helper = scoped(helper, 'canvas-context-fps-helper');
    }
  }
  const p5Libraries = new WeakSet();
  const attachP5 = constructor => {
    if (context.runtime !== 'p5' || typeof constructor !== 'function' || p5Libraries.has(constructor)) return;
    if (typeof constructor.prototype.registerMethod !== 'function') return;
    p5Libraries.add(constructor);
    if (getMountainStep && typeof constructor.prototype.text === 'function') {
      const text = constructor.prototype.text;
      constructor.prototype.text = function(...args) {
        // Only Mountain's audited noise-step readout. Its twelve ridges,
        // parameter, pointer input and any user-authored lettering stay intact.
        if (args.length === 4 && typeof args[0] === 'number' &&
            args[0] === getMountainStep() && args[1] === 32 && args[2] === 32 && args[3] === 64) {
          suppressedTextCalls++;
          suppressedDiagnosticTextCalls++;
          installed.add('mountain-noise-step-label');
          return this;
        }
        return Reflect.apply(text, this, args);
      };
    }
    constructor.prototype.registerMethod('pre', suppress);
    constructor.prototype.registerMethod('post', () => { hookedP5 = true; record(now()); });
  };
  if (context.runtime === 'p5') {
    const descriptor = Object.getOwnPropertyDescriptor(window, 'p5');
    if (!descriptor || descriptor.configurable) {
      let constructor = window.p5;
      Object.defineProperty(window, 'p5', { configurable: true, enumerable: true,
        get: () => constructor,
        set(value) { constructor = value; attachP5(value); },
      });
      attachP5(constructor);
    } else attachP5(window.p5);
  }
  window.requestAnimationFrame = function(callback) {
    return originalRAF(timestamp => {
      suppress();
      const previous = callbackFrame;
      const current = { painted: false };
      callbackFrame = current;
      try { return Reflect.apply(callback, window, [timestamp]); }
      finally {
        callbackFrame = previous;
        if (current.painted && (context.runtime !== 'p5' || !hookedP5) && timestamp !== lastRAFFTime) {
          lastRAFFTime = timestamp;
          record(now());
        }
      }
    });
  };
  addEventListener('load', suppress, { once: true });
  addEventListener('message', event => {
    if (event.source !== parent || event.data?.type !== 'gen-control') return;
    if (event.data.action === 'pause') requestedPause = true;
    if (event.data.action === 'play') requestedPause = false;
  });
  // DOM animation exposes no Canvas/Pixi draw boundary. Its clearly labelled
  // display sample observes browser refresh opportunities, not model frames.
  if (mode === 'display') {
    const display = timestamp => {
      if (!requestedPause) record(timestamp);
      originalRAF(display);
    };
    originalRAF(display);
  }
  const snapshot = () => {
    const time = now();
    while (samples.length && samples[0] < time - 2000) samples.shift();
    let status = 'measuring';
    if (requestedPause) status = 'paused';
    else if (document.readyState === 'complete' && time - lastFrame > 1200) status = 'static';
    else if (samples.length >= 2) status = 'running';
    if (context.runtime === 'p5' && window.p5?.instance?._setupDone && window.p5.instance._loop === false && !requestedPause) status = 'static';
    const elapsed = samples.length > 1 ? samples[samples.length - 1] - samples[0] : 0;
    const fps = status === 'running' && elapsed > 0 ? Math.round((samples.length - 1) * 10000 / elapsed) / 10 : null;
    return { run: context.run, fps, status, mode, frames, elapsedMs: elapsed,
      sampledFrames: samples.length, suppressedTextCalls, suppressedDiagnosticTextCalls, preservedCountTextCalls, removedHudObjects,
      suppression: [...installed], hookedP5 };
  };
  Object.defineProperty(window, '__genPerformance', { configurable: false, value: Object.freeze({
    snapshot,
    get frames() { return frames; },
    get suppressedTextCalls() { return suppressedTextCalls; },
    get removedHudObjects() { return removedHudObjects; },
  }) });
  setInterval(() => {
    suppress();
    const { run, fps, status, mode } = snapshot();
    parent.postMessage({ type: 'gen-performance', run, fps, status, mode }, '*');
  }, 500);
}
