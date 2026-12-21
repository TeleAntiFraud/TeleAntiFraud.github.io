// The view is orthographic. Texture coordinates invert the same rotation used
// to draw the network, so the beacons stay attached when the globe turns.
window.createEarth = function createEarth(canvas, image, extent) {
  function hardware(gl) {
    function compile(type, source) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      return shader;
    }
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, `
      attribute vec2 xy;
      varying vec2 uv;
      void main() {
        uv = xy;
        gl_Position = vec4(xy, 0., 1.);
      }
    `));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, `
      precision highp float;
      varying vec2 uv;
      uniform sampler2D earth;
      uniform vec4 camera;
      uniform float pixel;
      void main() {
        vec2 p = uv * camera.w;
        float r = length(p);
        if (r > 1.0 + pixel) { gl_FragColor = vec4(0.); return; }
        float z = sqrt(max(0., 1.-dot(p,p)));
        float u = .5 + (camera.x + atan(p.x, z * camera.y - p.y * camera.z)) * .15915494;
        float v = .5 - asin(clamp(p.y * camera.y + z * camera.z, -1., 1.)) * .31830989;
        vec3 tex = texture2D(earth, vec2(fract(u), v)).rgb;
        // Cool scattered light on the surface, with the warm city lights preserved.
        float sun = max(0., dot(p, vec2(-.54,.842)));
        float day = pow(sun, 3.);
        float land = smoothstep(.06,.23,tex.b);
        vec3 base = vec3(.006,.022,.05) + vec3(.05,.185,.30)*land + vec3(.022,.13,.28)*day;
        vec3 lights = max(vec3(0.),tex - vec3(.115,.095,.18)) * vec3(1.92,1.42,1.02);
        float air = pow(1.-z, 3.);
        vec3 blue = vec3(.05,.35,.8) + vec3(.39,.49,.42)*sun;
        vec3 color = base + lights + blue * (air + .045) * (.42 + 1.22*sun);
        color += vec3(.13,.36,.6) * pow(sun,8.) * exp(-4.*z);
        float opacity = 1. - smoothstep(1.-pixel,1.+pixel,r);
        gl_FragColor = vec4(color,opacity);
      }
    `));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const xy = gl.getAttribLocation(program, "xy");
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,3,-1,-1,3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(xy);
    gl.vertexAttribPointer(xy, 2, gl.FLOAT, false, 0, 0);

    if (gl.getParameter(gl.MAX_TEXTURE_SIZE) < image.width) throw Error("Limited texture size");
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
    const camera = gl.getUniformLocation(program, "camera");
    const pixel = gl.getUniformLocation(program, "pixel");
    return (yaw, pitch, zoom) => {
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.uniform4f(camera, yaw, Math.cos(pitch), Math.sin(pitch), extent / zoom);
      gl.uniform1f(pixel, 2 * extent / (zoom * canvas.width));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
  }

  // Software rendering only runs on input and resize. Cache the projection
  // separately from longitude so dragging east/west is a simple texture shift.
  function software() {
    const source = document.createElement("canvas");
    source.width = image.width;
    source.height = image.height;
    const ctx = source.getContext("2d");
    ctx.drawImage(image, 0, 0);
    const tex = ctx.getImageData(0, 0, image.width, image.height).data;
    const dest = canvas.getContext("2d");
    const n = 760, w = image.width, h = image.height;
    const frame = ctx.createImageData(n, n);
    const lookup = new Int32Array(n * n);
    const shade = new Uint8ClampedArray(n * n * 3);
    let tilt;
    function project(pitch) {
      const sp = Math.sin(pitch), cp = Math.cos(pitch);
      for (let k = 0; k < n * n; k++) {
        const x = (k % n + .5) * 2/n - 1, y = 1 - (Math.floor(k/n) + .5) * 2/n;
        const d = x*x + y*y;
        if (d >= 1) { lookup[k] = -1; continue; }
        const z = Math.sqrt(1-d);
        const u = .5 + Math.atan2(x, z*cp-y*sp)/(Math.PI*2);
        const v = .5 - Math.asin(y*cp + z*sp)/Math.PI;
        lookup[k] = Math.min(h-1, Math.floor(v*h)) * w + Math.floor(u*w) % w;
        const sun = Math.max(0, -.54*x + .842*y);
        const air = ((1-z)**3+.045) * (.42+1.22*sun);
        shade[k*3] = 2 + (12+sun*98)*air;
        shade[k*3+1] = 6 + (89+sun*125)*air + 32*sun**3;
        shade[k*3+2] = 13 + (204+sun*107)*air + 74*sun**3;
      }
    }
    return (yaw, pitch, zoom) => {
      if (tilt !== pitch) project(tilt = pitch);
      const shift = (Math.floor(w*yaw/(2*Math.PI)) % w + w) % w;
      const out = frame.data;
      for (let k=0; k<lookup.length; k++) {
        const start = lookup[k];
        if (start < 0) continue;
        const t = (start + shift - (start % w + shift >= w ? w : 0)) * 4;
        const land = Math.min(1, Math.max(0, (tex[t+2]-15)/44));
        out[k*4] = shade[k*3] + 13*land + Math.max(0, tex[t]-29)*1.92;
        out[k*4+1] = shade[k*3+1] + 47*land + Math.max(0, tex[t+1]-24)*1.42;
        out[k*4+2] = shade[k*3+2] + 77*land + Math.max(0, tex[t+2]-46);
        out[k*4+3] = 255;
      }
      ctx.putImageData(frame, 0, 0);
      const size = canvas.width * zoom / extent, margin = (canvas.width-size)/2;
      dest.clearRect(0,0,canvas.width,canvas.height);
      dest.drawImage(source, 0,0,n,n, margin,margin,size,size);
    };
  }

  // A WebGL canvas can't be reused for 2D after a driver failure.
  function fallback() {
    const next = canvas.cloneNode(false);
    canvas.replaceWith(next);
    canvas = next;
    canvas.dataset.renderer = "canvas";
    return software();
  }
  const gl = canvas.getContext("webgl", {antialias: false, premultipliedAlpha: false, depth: false});
  let render;
  try {
    if (gl) render = hardware(gl);
  } catch (error) {
    console.warn("Using the 2D earth renderer.", error);
  }
  if (render) {
    canvas.dataset.renderer = "webgl";
    canvas.addEventListener("webglcontextlost", () => {
      render = fallback();
      window.dispatchEvent(new Event("resize"));
    }, {once: true});
  } else render = fallback();
  return (yaw,pitch,zoom) => render(yaw,pitch,zoom);
};
