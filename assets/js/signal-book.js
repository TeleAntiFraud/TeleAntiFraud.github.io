// One high-resolution illustration, drawn once per visit. Each leaf shares the same spine.
(() => {
  const ctx = document.getElementById("signal-book").getContext("2d");
  if (!ctx) return;
  ctx.scale(2, 2);
  ctx.translate(430, 0);
  ctx.globalCompositeOperation = "lighter";
  let seed = 1127;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;

  function halo(x, y, r, color, strength, aspect = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, aspect);
    const light = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    light.addColorStop(0, color);
    light.addColorStop(0.3, color + "52");
    light.addColorStop(1, color + "00");
    ctx.globalAlpha = strength;
    ctx.fillStyle = light;
    ctx.fillRect(-r, -r, 2 * r, 2 * r);
    ctx.restore();
  }

  function line(points, color, width, opacity) {
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.globalAlpha = opacity;
    ctx.stroke();
  }

  function star(x, y, size) {
    halo(x, y, size * 7, "#0cc8f9", .55);
    halo(x, y, size * 2, "#bdfff8", .95);
    if (size > 2) {
      halo(x, y, size * 12, "#399dff", .65, .027);
      halo(x, y, size * .3, "#36eaff", .5, 22);
    }
  }

  halo(0, 272, 380, "#1265e0", .4, .56);
  halo(0, 324, 330, "#197ffd", .47, .046);

  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    const ink = ctx.createLinearGradient(0, 0, 276, 0);
    ink.addColorStop(0, "#73fff4");
    ink.addColorStop(.2, "#38dcdc");
    ink.addColorStop(.56, side < 0 ? "#349ffc" : "#497afa");
    ink.addColorStop(1, "#3263e3");

    // Thin streams cross the horizon beneath the book.
    for (let j = 0; j < 32; j++) {
      const points = [];
      for (let x = 0; x < 437; x += 4) {
        points.push([x, 318 - .14*x + Math.sin(x/76 + j/14) * x * .052 - j*x*x/59000]);
      }
      line(points, ink, .6, .12);
    }
    // A network of linked points floating up from the binding.
    for (let j = 0; j < 10; j++) {
      const end = 115 + 241 * rand(), rise = 105 + rand() * 96;
      const arc = Array.from({length: 101}, (_, i) => {
        const t = i / 100;
        return [end * t, 253 - rise * t * (2 - t) + 56 * t ** 4];
      });
      line(arc, ink, .6, .13 + .3 * rand());
      star(...arc[34 + Math.floor(rand()*66)], rand()*2 + .54);
    }
    for (let i = 0; i < 620; i++) {
      const u = rand(), x = u * u * 340;
      const y = 250 - 165*Math.sin(u*2.6) + (rand()-.5) * 147;
      halo(x, y, rand()*1.5 + .4, "#6bdfff", .15 + .78*rand());
    }

    // Project a fan of curved leaves. u spans the page, v follows its depth.
    function leaf(u, v, lift, thickness = 0) {
      const spread = 232 + 68*v - lift*1.23;
      const bow = Math.sin(u*Math.PI);
      return [
        u * spread,
        193 + v*117 + thickness - u*(24 + lift*.78 + 12*v)
          - bow*(28 + 20*v + lift*.43) - 10*Math.sin(u*Math.PI*2)
      ];
    }
    function row(v, lift, thickness) {
      return Array.from({length: 91}, (_, j) => leaf(j/90, v, lift, thickness));
    }
    for (let j = 0; j < 17; j++) {
      const thickness = j * 1.18;
      const points = row(1, -j*.6, thickness);
      points.push(leaf(1, 0, -j*.6, thickness));
      line(points, ink, j === 16 ? 1.8 : .8, j % 4 ? .24 : .66);
    }
    for (const lift of [0, 14, 37, 70]) {
      const front = row(1, lift);
      const back = row(0, lift);
      const outline = [...back, ...front.slice().reverse(), back[0]];
      line(outline, ink, 1.15, .82);
      ctx.fillStyle = ink;
      ctx.globalAlpha = lift === 0 ? .15 : .045;
      ctx.fill();
      for (let i = 1; i < 53; i++) line(row(i/53, lift), ink, .53, i%5 ? .11 : .24);
      for (let j = 1; j < 44; j++) {
        const u = j / 44;
        line([leaf(u, 0, lift), leaf(u, 1, lift)], ink, .58, .17);
      }
      for (let j = 0; j < 240; j++) {
        const [x, y] = leaf(rand(), rand(), lift);
        halo(x, y, .4 + rand()*1.35, "#b3ffe9", rand()*.8);
      }
      star(...front[90], 1.7);
      star(...back[90], 1.5);
      star(...front[14 + Math.floor(rand()*55)], 1.4 + rand());
    }
    ctx.restore();
  }
  halo(0, 250, 168, "#35dbff", .38);
  halo(0, 254, 11, "#41edea", .7, 8);
  star(0, 310, 4);
  star(0, 193, 3);
})();
