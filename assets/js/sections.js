// Draw both mastheads once. CSS handles the crop across viewport sizes.
(() => {
  const header = document.querySelector(".site-header");
  const updateHeader = () => header.classList.toggle("compact", scrollY > 22);
  updateHeader();
  window.addEventListener("scroll", updateHeader, { passive: true });

  let seed = 1986;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const tau = Math.PI * 2;

  function glow(ctx, x, y, radius, color) {
    const halo = ctx.createRadialGradient(x, y, 0, x, y, radius);
    halo.addColorStop(0, color);
    halo.addColorStop(.3, color + "55");
    halo.addColorStop(1, color + "00");
    ctx.fillStyle = halo;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  function starField() {
    const canvas = document.querySelector(".constellation-dust");
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    for (let i = 0; i < 2200; i++) {
      const x = canvas.width * random(), y = canvas.height * random();
      const size = .5 + 1.65 * random() ** 5;
      ctx.globalAlpha = (.2 + .7 * random()) * (.35 + .65 * x / canvas.width);
      if (size > 2) glow(ctx, x, y, size * 4, "#2995fe");
      ctx.fillStyle = "#b5e4ff";
      ctx.fillRect(x, y, size, size);
    }
  }

  // Layer offset signals with small variations in phase and amplitude.
  function signal(canvas) {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.globalCompositeOperation = "lighter";
    const { width, height } = canvas;
    const yAt = (u, k) => {
      const center = .55 - u * .08;
      const swell = .1 + .9 * Math.exp(-12 * (u - .62) ** 2);
      const wave = Math.sin(15 * u + k * 1.54 - 1.4) * Math.cos(3.7 * u - 2.4);
      return height * (center + (.32 * wave + .12 * k) * swell + .065 * Math.sin(25 * u - 2.6 * k));
    };
    const spectrum = ctx.createLinearGradient(0, 0, width, 0);
    spectrum.addColorStop(0, "#17588f");
    spectrum.addColorStop(.35, "#298dff");
    spectrum.addColorStop(.53, "#67ffe5");
    spectrum.addColorStop(.72, "#4ea5ff");
    spectrum.addColorStop(1, "#305eff");
    ctx.strokeStyle = spectrum;
    for (let i = -40; i <= 40; i++) {
      const k = i / 40;
      ctx.lineWidth = i % 10 ? .95 : 1.9;
      ctx.globalAlpha = i % 10 ? .22 : .55;
      ctx.beginPath();
      for (let x = 0; x <= width; x += 4) ctx.lineTo(x, yAt(x / width, k));
      ctx.stroke();
      for (let j = 0; j < 160; j++) {
        const u = random(), y = yAt(u, k) + (random() - .5) * (j % 4 ? 8 : 126);
        const size = .65 + 2.6 * random() ** 2;
        ctx.fillStyle = spectrum;
        ctx.globalAlpha = .12 + random() * .7;
        ctx.fillRect(u * width, y, size, size);
      }
    }
    for (const [u, k, radius] of [[.23, .25, 26], [.39, -.5, 15], [.48, .25, 42],
      [.55, .75, 18], [.64, -.25, 28], [.75, .5, 51], [.84, -.5, 21], [.9, .25, 24]]) {
      const x = u * width, y = yAt(u, k);
      ctx.globalAlpha = .82;
      glow(ctx, x, y, radius, "#268cff");
      glow(ctx, x, y, radius * .32, "#bcfffd");
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(x, y, 3.4, 0, tau);
      ctx.fill();
    }
  }

  // Use the same orthographic projection and night imagery as the home globe.
  function earth(surface) {
    const image = new Image();
    image.onload = () => {
      const lon = 113 * Math.PI / 180, lat = -12 * Math.PI / 180;
      const paint = window.createEarth(surface, image, 1);
      const redraw = () => paint(lon, lat, 1);
      redraw();
      window.addEventListener("resize", redraw, { passive: true });
      const links = document.querySelector(".earth-links");
      const ctx = links.getContext("2d");
      if (!ctx) return;
      const radius = links.width / 2;
      // Allow space above the horizon for the glow and high arcs.
      ctx.translate(radius, radius * 1.2);
      ctx.globalCompositeOperation = "lighter";
      glow(ctx, -.54 * radius, -.842 * radius, 125, "#2482ff");
      glow(ctx, -.54 * radius, -.842 * radius, 36, "#b3f8ff");
      ctx.save();
      ctx.scale(1, .018);
      glow(ctx, -.54 * radius, -.842 * radius / .018, 295, "#a1eaff");
      ctx.restore();

      function project([longitude, latitude]) {
        const a = longitude * Math.PI / 180 - lon, b = latitude * Math.PI / 180;
        const x = Math.cos(b) * Math.sin(a);
        const y = Math.sin(b) * Math.cos(lat) - Math.cos(b) * Math.cos(a) * Math.sin(lat);
        return [x * radius, -y * radius];
      }

      // Decorative communication paths, not a list of partner locations.
      const nodes = [[116.4,39.9], [123.4,41.8], [121.6,38.9], [113.3,23.1],
        [139.7,35.7], [77.2,28.6], [37.6,55.7], [87.6,43.8], [104.1,30.7], [126.9,37.5]].map(project);
      for (const [start, end, rise] of [[0,4,136], [0,6,245], [0,7,142], [0,3,85], [1,4,86],
        [2,9,64], [5,7,89], [7,8,92], [0,5,196], [8,2,155], [4,3,152]]) {
        const [x, y] = nodes[start], [ex, ey] = nodes[end];
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = start === 0 ? "#76fcefad" : "#71aaff87";
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo((x + ex) / 2, Math.min(y, ey) - rise, ex, ey);
        ctx.stroke();
      }
      for (const [x, y] of nodes) {
        glow(ctx, x, y, 25, "#16dfdd");
        glow(ctx, x, y, 8, "#c9fff7");
      }
    };
    image.src = document.body.dataset.assetPrefix + "assets/img/earth-night.jpg";
  }

  starField();
  const wave = document.querySelector(".research-signal");
  if (wave) signal(wave);
  const planet = document.querySelector(".earth-surface");
  if (planet) earth(planet);
})();
