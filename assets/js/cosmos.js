// A procedural Milky Way. Shade the gas once at lower resolution, then draw
// pinpoints and starlight at display resolution so small stars stay crisp.
window.renderCosmos = function renderCosmos(container) {
  const sky = document.createElement("canvas");
  sky.className = "star-field";
  sky.setAttribute("aria-hidden", "true");
  const ctx = sky.getContext("2d", { alpha: false });
  if (!ctx) return;
  sky.style.opacity = "0";
  container.prepend(sky);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let targetWidth = 0, targetHeight = 0, revision = 0;
  const tau = Math.PI * 2;
  const smooth = n => n * n * (3 - 2 * n);
  const clamp = n => Math.min(1, Math.max(0, n));
  const bell = x => Math.exp(-x * x);
  let seed = 86723;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const lattice = Float32Array.from({ length: 65536 }, () => random() * 2 - 1);
  function noise(x, y) {
    const a = Math.floor(x), b = Math.floor(y);
    const u = smooth(x - a), v = smooth(y - b);
    const i = a + b * 256;
    const top = lattice[i & 65535] * (1 - u) + lattice[(i + 1) & 65535] * u;
    const base = lattice[(i + 256) & 65535] * (1 - u) + lattice[(i + 257) & 65535] * u;
    return top + (base - top) * v;
  }

  // Rotate between octaves to break up the underlying sampling grid.
  function cloud(x, y, octaves) {
    let total = 0, weight = .57;
    for (let k = 0; k < octaves; k++) {
      total += weight * noise(x, y);
      const next = 1.7 * x + 1.22 * y;
      y = 1.7 * y - 1.22 * x;
      x = next;
      weight *= .58;
    }
    return total;
  }

  async function paintGas(width, height, version) {
    const base = document.createElement("canvas");
    const w = base.width = Math.round(width);
    const h = base.height = Math.round(height);
    const g = base.getContext("2d");
    const pixels = g.createImageData(w, h);
    const data = pixels.data;
    const aspect = w / h;
    let index = 0, start = performance.now();
    for (let row = 0; row < h; row++) {
      // Leave room for page scrolling and cancel obsolete draws after resize.
      if (row % 8 === 0 && performance.now() - start > 7) {
        await new Promise(requestAnimationFrame);
        if (version !== revision || !container.isConnected) return;
        start = performance.now();
      }
      const y = row / h;
      const fade = smooth(clamp((.49 - Math.abs(.5 - y)) * 5));
      for (let col = 0; col < w; col++) {
        const x = col / w;
        const u = (x - .5) * aspect;
        const v = y - .5 + (x - .5) * .62;
        const swirl = cloud(u * 4, v * 6, 4);
        const ripples = cloud(12 * u + swirl, v * 16 + 21, 5);
        const d = v + swirl * .094 + ripples * .036;
        const fog = cloud(5 * u + swirl + 54, 11 * d - ripples, 7);
        const haze = bell(d * 3.7) * (.58 + .52 * fog);
        const lane = bell(d * 8) * (.65 + .33 * swirl);
        const ridge = Math.abs(cloud(u * 7 - swirl + 9, d * 18, 6));
        const dust = bell((d + .03 * fog) * 21) * (.57 + .42 * ripples);
        const shine = lane * Math.max(0, .55 + .76 * fog + .65 * ridge - dust) ** 2;
        const cyan = bell((x - .19) * 3.8) + .28 * swirl;
        const warm = bell((x - .39) * 5.2) * (.62 + fog * .25);
        const nebula = haze * (.88 + .4 * ripples);
        data[index++] = 6 + fade * (nebula * (17 - 12 * cyan) + shine * (43 + 55 * warm));
        data[index++] = 14 + fade * (nebula * (26 + 23 * cyan) + shine * (49 + 28 * warm + 15 * cyan));
        data[index++] = 25 + fade * (nebula * (61 + 14 * cyan) + shine * (81 - 16 * warm));
        data[index++] = 255;
      }
    }
    g.putImageData(pixels, 0, 0);
    return { base, pixels };
  }

  function sparkle(layer, x, y, r, color) {
    const halo = layer.createRadialGradient(x, y, 0, x, y, r);
    halo.addColorStop(0, color + "ff");
    halo.addColorStop(.1, color + "68");
    halo.addColorStop(.32, color + "16");
    halo.addColorStop(1, color + "00");
    layer.fillStyle = halo;
    layer.fillRect(x - r, y - r, 2 * r, 2 * r);
    if (r > 12) {
      layer.fillStyle = color + "66";
      layer.fillRect(x - .36, y - r * .51, .72, r * 1.02);
      layer.fillRect(x - r * .37, y - .36, r * .74, .72);
    }
    layer.fillStyle = "#fffefa";
    layer.beginPath();
    layer.arc(x, y, r * .092, 0, tau);
    layer.fill();
  }

  async function scatter(layer, gas, version) {
    const { width: w, height: h } = layer.canvas;
    const scale = Math.min(1.5, Math.max(.75, w / 1500));
    layer.globalCompositeOperation = "lighter";
    let start = performance.now();
    for (let n = 0; n < w * h / 9; n++) {
      if (n % 4096 === 0 && performance.now() - start > 7) {
        await new Promise(requestAnimationFrame);
        if (version !== revision || !container.isConnected) return;
        start = performance.now();
      }
      const x = random(), y = random();
      const i = Math.floor(y * gas.height) * gas.width + Math.floor(x * gas.width);
      const light = Math.max(0, gas.data[4 * i + 2] - 25) / 74;
      const fade = smooth(clamp((.49 - Math.abs(.5 - y)) * 5));
      const luminosity = random();
      const bright = n % 12 === 0;
      if (!bright && (light < .08 || random() > light)) continue;
      const color = n % 7 === 0 ? "#ffcc9a" : n % 5 === 0 ? "#98e6f7" : "#c4d4ff";
      layer.globalAlpha = fade * (.05 + luminosity * (bright ? .74 : .28));
      if (bright && n % 173 === 0) {
        sparkle(layer, x * w, y * h, (4 + 14 * luminosity ** 3) * scale, color);
      } else {
        const r = scale * (bright ? .48 + .92 * luminosity ** 8 : .82);
        layer.fillStyle = color;
        layer.fillRect(x * w, y * h, r, r);
      }
    }
  }

  async function paint() {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h || (targetWidth === w && targetHeight === h)) return;
    targetWidth = w;
    targetHeight = h;
    const gasScale = Math.min(1, Math.sqrt(390000 / (w * h)));
    const version = ++revision;
    const gas = await paintGas(w * gasScale, h * gasScale, version);
    if (!gas) return;
    const scale = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(2400000 / (w * h)));
    const buffer = document.createElement("canvas");
    buffer.width = Math.round(w * scale);
    buffer.height = Math.round(h * scale);
    const layer = buffer.getContext("2d", { alpha: false });
    layer.drawImage(gas.base, 0, 0, buffer.width, buffer.height);
    seed = 777;
    await scatter(layer, gas.pixels, version);
    if (version !== revision || !container.isConnected) return;
    sky.width = buffer.width;
    sky.height = buffer.height;
    ctx.drawImage(buffer, 0, 0);
    sky.style.opacity = "1";
    sky.dataset.painted = "true";
  }

  let visible = false, timer, frame;
  const paused = () => reduced.matches || document.body.classList.contains("motion-paused");
  function move() {
    frame = 0;
    if (!visible || paused()) return;
    const bounds = container.getBoundingClientRect();
    const depth = (bounds.top + bounds.height / 2 - innerHeight / 2) / (bounds.height + innerHeight);
    sky.style.transform = "translateY(" + (-depth * 5) + "%) scale(1.055)";
  }
  function scheduleMove() {
    if (!frame && visible && !paused()) frame = requestAnimationFrame(move);
  }
  const view = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) paint();
    scheduleMove();
  }, { rootMargin: "500px" });
  view.observe(container);
  const observer = new ResizeObserver(() => {
    clearTimeout(timer);
    if (visible) timer = setTimeout(paint, 220);
  });
  observer.observe(container);
  window.addEventListener("scroll", scheduleMove, { passive: true });
};
