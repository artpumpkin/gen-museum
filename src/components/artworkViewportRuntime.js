function initializeArtworkViewport(context) {
  // Resize presentation only. Author setup, particle arrays, clocks and random
  // seeds are never restarted; authored resize owners keep their own callbacks.
  const state = { owner: 'waiting', resizeCount: 0, historyCopied: false, error: null };
  window.__genViewport = { values: () => ({ ...state }) };
  const fixedP5 = /\/legacy\/(?:p5-video-and-pixels-spiral-raster|p5-video-and-pixels-manipulating-pixels|p5-p5-js-sound-library-loadsound)\//;
  const listenerOwnedP5 = /\/p5\/pixi-oop-fireworks\//;
  const rawWebGL = context.runtime === 'browser' && /\/legacy\/software-javascript-projects-webgl-3d\//.test(context.entryUrl || '');
  let instance = null, canvas = null, viewportSized = false, lastBackground = null, scheduled = false, attempts = 0;
  let gl = null, nativeWidth = 0, nativeHeight = 0;
  const reportError = error => { state.error = String(error?.message || error); parent.postMessage({ type: 'gen-error', run: context.run, message: 'Artwork resize: ' + state.error }, '*'); };

  if (rawWebGL) {
    const originalGetContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(kind, ...args) {
      const result = originalGetContext.call(this, kind, ...args);
      if (!gl && result && /^(webgl2?|experimental-webgl)$/.test(kind)) {
        gl = result; canvas = this; nativeWidth = this.width; nativeHeight = this.height;
        state.owner = 'native-webgl'; state.initial = { width: nativeWidth, height: nativeHeight };
        // The source caches viewport dimensions in its private closure. Adapt
        // only its projection and screen-center uniforms at the drawing boundary.
        const names = new WeakMap(), location = gl.getUniformLocation.bind(gl), matrix = gl.uniformMatrix4fv.bind(gl);
        gl.getUniformLocation = function(program, name) { const value = location(program, name); if (value) names.set(value, name); return value; };
        gl.uniformMatrix4fv = function(location, transpose, values) {
          const name = location && names.get(location);
          if (values?.length === 16 && (canvas.width !== nativeWidth || canvas.height !== nativeHeight) && (name === 'u_model' || name === 'u_projection')) {
            const adapted = new Float32Array(values);
            if (name === 'u_projection') { adapted[0] *= nativeWidth / canvas.width; adapted[5] *= nativeHeight / canvas.height; }
            else { adapted[12] += (canvas.width - nativeWidth) / 2; adapted[13] += (canvas.height - nativeHeight) / 2; }
            return matrix(location, transpose, adapted);
          }
          return matrix(location, transpose, values);
        };
      }
      return result;
    };
  }

  const backgroundRGB = (snapshot, webgl) => {
    if (lastBackground && instance) {
      try { const c = instance.color(...lastBackground); if (c?.levels?.length === 4) return c.levels.slice(0, 3); } catch { /* image backgrounds are not colors */ }
    }
    try {
      if (webgl) { const context = instance._renderer.GL || instance.drawingContext; return Array.from(context.getParameter(context.COLOR_CLEAR_VALUE)).slice(0, 3).map(c => Math.round(c * 255)); }
      return Array.from(snapshot.getContext('2d').getImageData(0, 0, 1, 1).data).slice(0, 3);
    } catch { return [20, 20, 20]; }
  };
  const capture = () => {
    const copy = document.createElement('canvas'); copy.width = canvas.width; copy.height = canvas.height;
    copy.getContext('2d').drawImage(canvas, 0, 0); return copy;
  };
  const repaintPausedWebGL = (snapshot, oldWidth, oldHeight, width, height, rgb) => {
    const renderer = instance._renderer, context = renderer.GL || instance.drawingContext;
    // Historical p5 0.6.1 cannot draw images in WEBGL. Copy the saved frame
    // through a private textured quad instead of calling author draw/redraw.
    const vaoExtension = context.createVertexArray ? null : context.getExtension('OES_vertex_array_object');
    if (!context.createVertexArray && !vaoExtension) throw Error('Paused WebGL resize needs vertex-array support');
    const createVAO = () => context.createVertexArray ? context.createVertexArray() : vaoExtension.createVertexArrayOES();
    const bindVAO = value => context.bindVertexArray ? context.bindVertexArray(value) : vaoExtension.bindVertexArrayOES(value);
    const deleteVAO = value => context.deleteVertexArray ? context.deleteVertexArray(value) : vaoExtension.deleteVertexArrayOES(value);
    const saved = {
      vao: context.getParameter(context.VERTEX_ARRAY_BINDING || vaoExtension.VERTEX_ARRAY_BINDING_OES),
      program: context.getParameter(context.CURRENT_PROGRAM), buffer: context.getParameter(context.ARRAY_BUFFER_BINDING),
      framebuffer: context.getParameter(context.FRAMEBUFFER_BINDING), viewport: context.getParameter(context.VIEWPORT),
      activeTexture: context.getParameter(context.ACTIVE_TEXTURE), depthMask: context.getParameter(context.DEPTH_WRITEMASK), colorMask: context.getParameter(context.COLOR_WRITEMASK),
      caps: [context.DEPTH_TEST, context.BLEND, context.CULL_FACE, context.SCISSOR_TEST, context.STENCIL_TEST].map(cap => [cap, context.isEnabled(cap)]),
      unpack: [context.UNPACK_FLIP_Y_WEBGL, context.UNPACK_PREMULTIPLY_ALPHA_WEBGL, context.UNPACK_COLORSPACE_CONVERSION_WEBGL, context.UNPACK_ALIGNMENT].map(key => [key, context.getParameter(key)]),
    };
    context.activeTexture(context.TEXTURE0); saved.texture = context.getParameter(context.TEXTURE_BINDING_2D);
    let vertex = null, fragment = null, program = null, buffer = null, texture = null, vao = null;
    const compile = (type, source) => {
      const shader = context.createShader(type); context.shaderSource(shader, source); context.compileShader(shader);
      if (!context.getShaderParameter(shader, context.COMPILE_STATUS)) { const message = context.getShaderInfoLog(shader); context.deleteShader(shader); throw Error(message); }
      return shader;
    };
    try {
      vertex = compile(context.VERTEX_SHADER, 'attribute vec4 a_vertex; varying vec2 v_uv; void main(){gl_Position=vec4(a_vertex.xy,0.0,1.0);v_uv=a_vertex.zw;}');
      fragment = compile(context.FRAGMENT_SHADER, 'precision mediump float; varying vec2 v_uv; uniform sampler2D u_image; void main(){gl_FragColor=texture2D(u_image,v_uv);}');
      program = context.createProgram(); context.attachShader(program, vertex); context.attachShader(program, fragment); context.bindAttribLocation(program, 0, 'a_vertex'); context.linkProgram(program);
      if (!context.getProgramParameter(program, context.LINK_STATUS)) throw Error(context.getProgramInfoLog(program));
      vao = createVAO(); bindVAO(vao); buffer = context.createBuffer(); context.bindBuffer(context.ARRAY_BUFFER, buffer);
      const x = oldWidth / width, y = oldHeight / height;
      context.bufferData(context.ARRAY_BUFFER, new Float32Array([-x,-y,0,0, x,-y,1,0, -x,y,0,1, x,y,1,1]), context.STATIC_DRAW);
      context.enableVertexAttribArray(0); context.vertexAttribPointer(0,4,context.FLOAT,false,0,0);
      texture = context.createTexture(); context.bindTexture(context.TEXTURE_2D, texture);
      context.pixelStorei(context.UNPACK_FLIP_Y_WEBGL,true); context.pixelStorei(context.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
      context.pixelStorei(context.UNPACK_COLORSPACE_CONVERSION_WEBGL,context.NONE); context.pixelStorei(context.UNPACK_ALIGNMENT,4);
      context.texParameteri(context.TEXTURE_2D,context.TEXTURE_MIN_FILTER,context.NEAREST); context.texParameteri(context.TEXTURE_2D,context.TEXTURE_MAG_FILTER,context.NEAREST);
      context.texParameteri(context.TEXTURE_2D,context.TEXTURE_WRAP_S,context.CLAMP_TO_EDGE); context.texParameteri(context.TEXTURE_2D,context.TEXTURE_WRAP_T,context.CLAMP_TO_EDGE);
      context.texImage2D(context.TEXTURE_2D,0,context.RGBA,context.RGBA,context.UNSIGNED_BYTE,snapshot);
      // resizeCanvas already selected the new camera/viewport. Keep that state;
      // only our copy draw uses this isolated VAO, program and sampler.
      renderer.background('rgb(' + rgb.join(',') + ')');
      context.bindFramebuffer(context.FRAMEBUFFER,null); context.viewport(0,0,canvas.width,canvas.height);
      saved.caps.forEach(([cap]) => context.disable(cap)); context.depthMask(false); context.colorMask(true,true,true,true);
      context.useProgram(program); context.uniform1i(context.getUniformLocation(program,'u_image'),0); context.drawArrays(context.TRIANGLE_STRIP,0,4);
    } finally {
      bindVAO(saved.vao); context.bindBuffer(context.ARRAY_BUFFER,saved.buffer); context.bindFramebuffer(context.FRAMEBUFFER,saved.framebuffer);
      context.viewport(...saved.viewport); context.useProgram(saved.program);
      context.activeTexture(context.TEXTURE0); context.bindTexture(context.TEXTURE_2D,saved.texture); context.activeTexture(saved.activeTexture);
      saved.unpack.forEach(([key,value]) => context.pixelStorei(key,value)); saved.caps.forEach(([cap,enabled]) => enabled ? context.enable(cap) : context.disable(cap));
      context.depthMask(saved.depthMask); context.colorMask(...saved.colorMask);
      if (vao) deleteVAO(vao); if (buffer) context.deleteBuffer(buffer); if (texture) context.deleteTexture(texture);
      if (program) context.deleteProgram(program); if (vertex) context.deleteShader(vertex); if (fragment) context.deleteShader(fragment);
    }
  };
  const resizeP5 = (width, height) => {
    // The profile may have installed its precise Graphics/geometry resize after
    // our early script. Never compete with that late owner or call it twice.
    if (!viewportSized || typeof window.windowResized === 'function') return;
    if (instance.width === width && instance.height === height) return;
    const oldWidth = instance.width, oldHeight = instance.height, renderer = instance._renderer;
    const webgl = !!renderer.isP3D, snapshot = capture(), rgb = backgroundRGB(snapshot, webgl);
    const looping = typeof instance.isLooping === 'function' ? instance.isLooping() : instance._loop;
    const oldFrame = instance.frameCount, density = instance._pixelDensity;
    const dashes = !webgl && instance.drawingContext.getLineDash ? instance.drawingContext.getLineDash() : null;
    instance.resizeCanvas(width, height, true);
    if (!webgl) {
      const ctx = instance.drawingContext;
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'copy'; ctx.fillStyle = 'rgb(' + rgb.join(',') + ')'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, snapshot.width, snapshot.height); ctx.clip(); ctx.drawImage(snapshot, 0, 0); ctx.restore(); ctx.restore();
      if (dashes) ctx.setLineDash(dashes);
      state.historyCopied = true;
    } else if (!looping) {
      // A paused WebGL frame is repainted from its pixels, without invoking the
      // author's draw (which can advance angle/physics even while noLoop).
      repaintPausedWebGL(snapshot, oldWidth, oldHeight, width, height, rgb);
      state.historyCopied = true;
    }
    state.resizeCount++; state.current = { width: instance.width, height: instance.height, backingWidth: canvas.width, backingHeight: canvas.height, density };
    state.frameCountPreserved = instance.frameCount === oldFrame; state.loopPreserved = (typeof instance.isLooping === 'function' ? instance.isLooping() : instance._loop) === looping;
    snapshot.width = snapshot.height = 0;
  };
  const resize = () => {
    scheduled = false;
    try {
      const width = Math.max(1, Math.round(innerWidth)), height = Math.max(1, Math.round(innerHeight));
      if (rawWebGL && gl && canvas) {
        if (canvas.width === width && canvas.height === height) return;
        canvas.width = width; canvas.height = height; canvas.style.width = width + 'px'; canvas.style.height = height + 'px';
        gl.viewport(0, 0, width, height);
        // The next authored RAF paints geometry. Clear the newly exposed area
        // with its existing clear color now, without an extra simulation step.
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        state.resizeCount++; state.current = { width, height, backingWidth: width, backingHeight: height };
      } else if (instance && state.owner === 'p5-fallback') resizeP5(width, height);
    } catch (error) { reportError(error); }
  };
  const schedule = () => { if (!scheduled) { scheduled = true; requestAnimationFrame(resize); } };
  addEventListener('resize', schedule);
  document.addEventListener('fullscreenchange', schedule);
  window.visualViewport?.addEventListener('resize', schedule);

  const initialize = () => {
    if (context.surface === 'dom') { state.owner = 'dom'; return; }
    if (context.runtime === 'browser') { if (!rawWebGL) state.owner = 'native-authored'; return; }
    instance = window.p5?.instance;
    if (!instance?._setupDone || !instance._renderer?.canvas) {
      if (++attempts < 300) setTimeout(initialize, 100);
      return;
    }
    canvas = instance._renderer.canvas;
    state.initial = { width: instance.width, height: instance.height, viewportWidth: innerWidth, viewportHeight: innerHeight };
    if (typeof window.windowResized === 'function' || listenerOwnedP5.test(context.entryUrl || '')) { state.owner = 'p5-authored'; return; }
    viewportSized = !fixedP5.test(context.entryUrl || '') && Math.abs(instance.width - innerWidth) <= 1 && Math.abs(instance.height - innerHeight) <= 1;
    state.owner = viewportSized ? 'p5-fallback' : 'p5-fixed';
    if (viewportSized) {
      const renderer = instance._renderer, background = renderer.background;
      renderer.background = function(...args) { lastBackground = args; return background.apply(this, args); };
    }
  };
  if (document.readyState === 'complete') initialize(); else addEventListener('load', initialize, { once: true });
}
