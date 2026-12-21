function initializeArtworkTweaks(profile, context) {
  // Only this bundled, reviewed profile contains executable expressions. Messages
  // from the parent carry a known control id and a validated value, never code.
  const state = {};
  const original = {};
  const refined = {};
  const readers = new Map();
  const writers = new Map();
  const actions = new Map();
  const copy = value => JSON.parse(JSON.stringify(value));
  const helpers = {
    clamp: (value, min, max) => Math.max(min, Math.min(max, value)),
    hex: value => typeof value === 'number' ? '#' + (value >>> 0 & 0xffffff).toString(16).padStart(6, '0') : value,
    redraw: () => {
      const instance = window.p5?.instance;
      const looping = instance && (typeof instance.isLooping === 'function' ? instance.isLooping() : instance._loop);
      if (instance && !looping) window.redraw?.();
      window.genCaptureFrame?.();
      try { if (typeof app !== 'undefined' && app?.renderer && app?.stage) app.renderer.render(app.stage); } catch { /* no native application */ }
    },
  };
  const report = (type, fields = {}) => parent.postMessage({ type, run: context.run, ...fields }, '*');
  const readValues = () => Object.fromEntries(profile.controls.map(control => [control.id, copy(readers.get(control.id)(state, helpers))]));
  const numberValue = (value, limits) => {
    if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('Enter a finite number.');
    let result = Math.max(limits.min ?? -Infinity, Math.min(limits.max ?? Infinity, value));
    if (limits.step) result = (limits.min ?? 0) + Math.round((result - (limits.min ?? 0)) / limits.step) * limits.step;
    return Math.max(limits.min ?? -Infinity, Math.min(limits.max ?? Infinity, result));
  };
  const validate = (control, value) => {
    if (control.type === 'number') return numberValue(value, control);
    if (control.type === 'point') {
      if (!value || typeof value !== 'object') throw new Error('Choose a point.');
      return { x: numberValue(value.x, control.x ?? {}), y: numberValue(value.y, control.y ?? {}) };
    }
    if (control.type === 'boolean') {
      if (typeof value !== 'boolean') throw new Error('Choose on or off.');
      return value;
    }
    if (control.type === 'select') {
      if (!Object.values(control.options ?? {}).includes(value)) throw new Error('Choose an available option.');
      return value;
    }
    if (control.type === 'text') {
      if (typeof value !== 'string') throw new Error('Enter text.');
      return Array.from(value).slice(0, control.maxLength ?? 80).join('');
    }
    if (typeof value !== 'string' || !/^#[a-f\d]{3}(?:[a-f\d]{3})?$/i.test(value)) throw new Error('Choose a color.');
    // All renderer adapters receive the same RGB form, including those that
    // convert a color to channel numbers or a native integer material color.
    return (value.length === 4 ? '#' + [...value.slice(1)].map(component => component + component).join('') : value).toLowerCase();
  };
  const apply = (control, value) => {
    const validated = validate(control, value);
    writers.get(control.id)(validated, state, helpers);
    helpers.redraw();
  };
  let initialized = false;
  addEventListener('message', event => {
    if (event.source !== parent || event.data?.type !== 'gen-tweak' || !initialized) return;
    try {
      if (event.data.action === 'set') {
        const control = profile.controls.find(item => item.id === event.data.id);
        if (!control) return;
        apply(control, event.data.value);
      } else if (event.data.action === 'action') {
        const action = actions.get(event.data.id);
        if (!action) return;
        action(state, helpers);
        helpers.redraw();
      } else if (event.data.action === 'restore' || event.data.action === 'refined') {
        // The captured model may contain fractional/randomized values that do
        // not lie on a slider step. Preserve those exact trusted originals.
        const values = event.data.action === 'restore' ? original : refined;
        profile.controls.forEach(control => writers.get(control.id)(copy(values[control.id]), state, helpers));
        if (event.data.action === 'refined') {
          // Restore the reviewed geometry first, then calculate dynamic fits
          // for today's frame size rather than the opening viewport. Keep one
          // final redraw so paused artworks do not step once per expression.
          profile.controls.filter(control => control.defaultExpression).forEach(control => {
            const value = new Function('state','helpers','return ('+control.defaultExpression+');')(state,helpers);
            writers.get(control.id)(validate(control,value),state,helpers);
          });
          Object.assign(refined, readValues());
        }
        helpers.redraw();
      } else if (event.data.action !== 'refresh') return;
      report('gen-tweaks-values', { values: readValues() });
    } catch (failure) {
      report('gen-tweaks-error', { message: failure.message, id: event.data.id });
    }
  });
  const ready = new Function('return (' + profile.ready + ');');
  let attempts = 0;
  const initialize = () => {
    try {
      if (context.runtime === 'p5' && !window.p5?.instance?._setupDone || !ready()) {
        if (++attempts < 300) { setTimeout(initialize, 100); return; }
        throw new Error('These controls need the original sketch model. Reset the artwork to restore it.');
      }
      // p5 0.6.1 treats a Graphics buffer's logical dimensions as source
      // pixels. On Retina screens this crops and enlarges its upper-left
      // portion. Keep the original image-mode/tint/destination behavior and
      // convert only the Graphics source rectangle to backing pixels.
      if (context.runtime === 'p5' && context.libraryVersion === '0.6.1') {
        const renderer = window.p5.Renderer2D?.prototype;
        if (renderer) {
          const renderImage = renderer.image;
          renderer.image = function(img, sx, sy, sw, sh, dx, dy, dw, dh) {
            if (img instanceof window.p5.Graphics && img.canvas && img.width > 0 && img.height > 0) {
              const ratioX = img.canvas.width / img.width, ratioY = img.canvas.height / img.height;
              sx *= ratioX; sw *= ratioX; sy *= ratioY; sh *= ratioY;
            }
            return renderImage.call(this, img, sx, sy, sw, sh, dx, dy, dw, dh);
          };
        }
      }
      if (profile.initialize) new Function('state', 'helpers', profile.initialize)(state, helpers);
      profile.controls.forEach(control => {
        readers.set(control.id, new Function('state', 'helpers', 'return (' + control.read + ');'));
        writers.set(control.id, new Function('value', 'state', 'helpers', control.write));
        original[control.id] = copy(readers.get(control.id)(state, helpers));
      });
      (profile.actions ?? []).forEach(action => actions.set(action.id, new Function('state', 'helpers', action.run)));
      profile.controls.filter(control => control.default !== undefined || control.defaultExpression).forEach(control => {
        const value=control.defaultExpression ? new Function('state','helpers','return ('+control.defaultExpression+');')(state,helpers) : control.default;
        apply(control,value);
      });
      Object.assign(refined, readValues());
      if (profile.hideLegacyGui) {
        const style = document.createElement('style');
        style.textContent = '.dg.ac,.dg.main{display:none!important}';
        document.head.append(style);
      }
      initialized = true;
      // Read-only inspection lets the release checks inspect original model
      // effects inside the isolated frame without granting the parent access.
      window.__genTweaks = { values: readValues, originals: () => copy(original), refined: () => copy(refined), state, helpers,
        verify: (id, value) => {
          const definition = [...profile.controls, ...(profile.actions ?? [])].find(item => item.id === id);
          return definition?.verify ? new Function('value', 'state', 'helpers', 'return (' + definition.verify + ');')(value, state, helpers) : null;
        } };
      report('gen-tweaks-ready', { values: readValues() });
    } catch (failure) {
      report('gen-tweaks-error', { message: failure.message, initializing: true });
    }
  };
  if (document.readyState === 'complete') initialize();
  else addEventListener('load', initialize, { once: true });
}
