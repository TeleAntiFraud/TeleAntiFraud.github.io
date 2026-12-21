// The paths illustrate communication patterns. They do not represent live traffic.
(() => {
  const hero = document.querySelector(".hero");
  const header = document.querySelector(".site-header");
  const sky = hero.querySelector(".deep-sky");
  const field = hero.querySelector(".orbit-lines");
  const marker = hero.querySelector(".city-marker");
  const panel = document.querySelector("#campuses");
  const universities = hero.querySelector(".campus-toggle");
  const ctx = field.getContext("2d");
  const rad = Math.PI / 180, tau = Math.PI * 2, extent = 1.35;
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  const zh = document.body.dataset.lang === "zh";
  const campuses = [
    [116.4,39.9, zh ? "北京" : "Beijing", ["PPSUC","BUAA","PKU","THU","BUPT"]],
    [123.4,41.8, zh ? "沈阳" : "Shenyang", ["NEU"]],
    [121.6,38.9, zh ? "大连" : "Dalian", ["DUT"]],
    [113.3,23.1, zh ? "广州" : "Guangzhou", ["SCUT"]]
  ];
  const sites = [
    ...campuses, [139.7,35.7], [103.8,1.3], [77.2,28.6], [55.3,25.2], [151.2,-33.9],
    [121.5,31.2], [37.6,55.7], [2.35,48.9], [106.8,-6.2], [28,-26], [127,37.6],
    [115.9,-32], [18,60], [89,55], [166,53], [-122,37.7], [-73,41], [-46,-23], [-3,40],
    [31.2,30], [101,13.7], [69,41], [104,30.6], [131,43], [114,22.3], [144,-37]
  ];
  const paths = [
    [0,4,.065], [0,5,.13], [0,6,.17], [0,8,.33], [0,10,.34], [0,11,.37], [0,17,.13],
    [0,18,.26], [0,19,.44], [4,9,.08], [4,8,.18], [4,19,.26], [5,9,.07], [5,6,.14],
    [5,7,.31], [5,8,.12], [5,12,.03], [5,15,.13], [6,7,.11], [6,25,.09], [7,10,.19],
    [7,13,.28], [9,28,.07], [10,11,.19], [10,17,.17], [11,16,.08], [11,20,.29],
    [12,29,.18], [13,15,.35], [14,18,.19], [16,20,.3], [17,18,.22], [18,19,.34],
    [19,20,.19], [20,21,.24], [21,22,.4], [22,23,.09], [23,25,.14], [24,26,.09],
    [25,26,.12], [26,28,.055], [27,1,.05], [28,4,.16], [28,8,.32], [3,0,.06]
  ];
  // Work in 3D until the last step. Both ends of each great-circle arc sit
  // on the sphere, while the midpoint rises above the surface.
  const vectors = sites.map(([lon,lat]) => [
    Math.cos(lat*rad)*Math.sin(lon*rad), Math.sin(lat*rad), Math.cos(lat*rad)*Math.cos(lon*rad)
  ]);
  const curves = paths.map(([i,j,h], k) => {
    const a = vectors[i], b = vectors[j];
    const points = Array.from({length: 61}, (_, n) => {
      const t = n/60;
      const v = a.map((val,axis) => val + (b[axis]-val)*t);
      const height = (1 + Math.sin(Math.PI*t)*h) / Math.hypot(...v);
      return v.map(p => p*height);
    });
    return {points, hot: [4,14,20,26,37,43].includes(k), speed: .13 + k % 7 * .022};
  });
  let seed = 321;
  const random = () => (seed = seed * 16807 % 2147483647)/2147483647;
  const dust = Array.from({length: 1450}, () => {
    const a = random()*tau, r = .9 + random()*.2;
    return {x: Math.cos(a)*r, y: Math.sin(a)*r, offset: random(), phase: random()*tau};
  });

  function light(c, x, y, r, color, alpha = 1) {
    const g = c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0, `rgba(${color},${alpha})`);
    g.addColorStop(.22, `rgba(${color},${alpha*.48})`);
    g.addColorStop(1, `rgba(${color},0)`);
    c.fillStyle = g;
    c.fillRect(x-r,y-r,2*r,2*r);
  }

  // Static exposure, regenerated only when the viewport changes.
  function space() {
    const w = hero.clientWidth, h = hero.clientHeight;
    const ratio = Math.min(devicePixelRatio, 1.75, Math.sqrt(3000000/(w*h)));
    sky.width = Math.round(w*ratio);
    sky.height = Math.round(h*ratio);
    const c = sky.getContext("2d");
    c.scale(ratio, ratio);
    seed = 729;
    for (let i=0; i<280; i++) {
      const t = random(), x = t*w;
      const y = h*(.85 - .99*t + Math.sin(t*5)*.1 + (random()+random()-1)*.27);
      light(c, x,y, (random()*.11+.018)*w, i%3 ? "56,122,203" : "89,69,158", random()*.046);
    }
    c.globalCompositeOperation = "lighter";
    for (let i=0; i<Math.min(9300,w*h/185); i++) {
      const x = w*random(), y = h*random(), bright = random()**5;
      c.globalAlpha = .14 + bright*.67;
      const r = (.23+random()*.57)*(i%41 ? 1 : 1.75);
      if (i%41 === 0) light(c, x,y, r*7, "107,180,255",.65);
      c.fillStyle = i%11 ? "#c4e4ff" : "#ffb984";
      c.beginPath();
      c.arc(x,y,r,0,tau);
      c.fill();
    }
  }

  // Incoming streaks resolve into the illuminated limb without a loading screen.
  function approach(r) {
    if (intro >= 1) return;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const d = (1-intro)**2;
    for (const p of dust) {
      if (p.offset < .33) continue;
      const depth = .95 + d * (1.1-p.offset) * 1.5;
      const tail = depth + d*p.offset*.21;
      ctx.globalAlpha = (1-intro) * p.offset * .85;
      ctx.lineWidth = .45 + p.offset*.62;
      ctx.strokeStyle = p.phase > 5.8 ? "#ffc489" : "#9ddaff";
      ctx.beginPath();
      ctx.moveTo(p.x*depth*r,p.y*depth*r);
      ctx.lineTo(p.x*tail*r,p.y*tail*r);
      ctx.stroke();
    }
    ctx.restore();
  }

  function rim(r) {
    const glow = ctx.createRadialGradient(0,0,r*.82,0,0,r*1.25);
    for (const [p,color] of [[0,"#369aff00"],[.38,"#418eff27"],[.41,"#bdfdffb5"],
      [.42,"#64e6ffea"],[.43,"#46abff91"],[.47,"#2685ff47"],[.59,"#2476ee23"],[1,"#1e54d900"]]) {
      glow.addColorStop(p,color);
    }
    ctx.fillStyle = glow;
    ctx.fillRect(-1.25*r,-1.25*r,2.5*r,2.5*r);
    ctx.strokeStyle = "#b2ebffcd";
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.arc(0,0,r,0,tau);
    ctx.stroke();

    // Daybreak at the limb, aligned to the sun direction in the shader.
    const sx = -.54*r, sy = -.842*r;
    ctx.globalCompositeOperation = "lighter";
    const ignition = 1 + Math.sin(Math.PI*intro)**3;
    light(ctx, sx,sy,.44*r*ignition,"38,128,255",.66);
    light(ctx, sx,sy,.19*r,"88,201,255",.96);
    light(ctx, sx,sy,.075*r*ignition,"221,250,255");
    ctx.save();
    ctx.translate(sx,sy);
    ctx.scale(1,.022);
    light(ctx, 0,0,r*.64,"96,187,255",.44);
    light(ctx, 0,0,r*.32,"190,245,255",.73);
    ctx.restore();
    ctx.globalCompositeOperation = "source-over";
  }

  let renderEarth, seen = true, frame = 0, last = 0, time = 0;
  let size = 0, scale = 1, bounds, stage, scroll = 0;
  let focus = 0, dragging, openedBy, lastView = "";
  let yaw = 119, pitch = 15, zoom = 1, free = true, dirty = true;
  let paused = hero.classList.contains("paused"), intro = paused ? 1 : 0;
  let target = {yaw, pitch, zoom};
  const image = new Image();
  image.onload = () => {
    renderEarth = window.createEarth(hero.querySelector(".globe"), image, extent);
    resize();
  };
  image.onerror = () => {
    // A missing texture must not prevent the interactive network from loading.
    const planet = hero.querySelector(".globe");
    renderEarth = () => {
      const c = planet.getContext("2d");
      c.clearRect(0,0,planet.width,planet.height);
      c.fillStyle = "#081d34";
      c.beginPath();
      c.arc(planet.width/2,planet.width/2,planet.width*zoom/(2*extent),0,tau);
      c.fill();
    };
    resize();
  };
  image.src = document.body.dataset.assetPrefix + "assets/img/earth-night.jpg";

  function network(lon,lat,r) {
    const sa = Math.sin(lon), ca = Math.cos(lon), sp = Math.sin(lat), cp = Math.cos(lat);
    function project([x,y,z]) {
      const depth = z*ca + x*sa, front = depth*cp + y*sp;
      const east = x*ca-z*sa, down = depth*sp - y*cp;
      if (front < 0 && east*east + down*down < 1.00001) return null;
      return [east*r, down*r, front];
    }
    const factor = Math.min(1, r/330);
    const dot = (x,y,s,color) => {
      ctx.beginPath();
      ctx.arc(x,y,s,0,tau);
      ctx.fillStyle = color;
      ctx.fill();
    };
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = Math.min(1, intro*1.7);
    for (const [i,route] of curves.entries()) {
      const {hot,points,speed} = route;
      const pts = points.map(project);
      const rgb = hot ? "255,126,62" : "67,216,255";
      ctx.beginPath();
      let pen = false;
      for (const point of pts) {
        if (!point) { pen = false; continue; }
        if (pen) ctx.lineTo(point[0],point[1]);
        else ctx.moveTo(point[0],point[1]);
        pen = true;
      }
      ctx.lineWidth = (i%4 === 0 ? 1 : .7)*factor;
      ctx.strokeStyle = `rgba(${rgb},${hot ? .65 : .37})`;
      ctx.stroke();
      const t = ((time * speed + i*.376) % 1)*60;
      const n = Math.floor(t), a = pts[n], b = pts[n+1];
      if (!a || !b) continue;
      const x = a[0]+(b[0]-a[0])*(t-n), y = a[1]+(b[1]-a[1])*(t-n);
      const tail = pts[Math.max(0,n-7)];
      if (tail && n > 0) {
        const line = ctx.createLinearGradient(...tail.slice(0,2),x,y);
        line.addColorStop(0,`rgba(${rgb},0)`);
        line.addColorStop(1,`rgba(${rgb},.95)`);
        ctx.beginPath();
        ctx.moveTo(x,y);
        for (let j=n; j>=Math.max(0,n-7) && pts[j]; j--) ctx.lineTo(pts[j][0],pts[j][1]);
        ctx.lineWidth = hot ? 1.7 : 1.35;
        ctx.strokeStyle = line;
        ctx.stroke();
      }
      light(ctx,x,y,hot ? 13 : 8,rgb,.89);
      dot(x,y,hot ? 1.95 : 1.35,"#ffffef");
    }

    // Signal particles fly inward at entry, then settle above the atmosphere.
    for (const p of dust) {
      const d = (1-intro)**2, wave = Math.sin(time*.68+p.phase);
      const x = (p.x*(1+.61*d) + d*Math.cos(p.phase)*.51)*r;
      const y = (p.y*(1+.61*d) + d*Math.sin(p.phase)*.51)*r;
      ctx.globalAlpha = (.3+.22*wave)*p.offset;
      ctx.fillStyle = "#b7eaff";
      ctx.fillRect(x,y,1.2+d,1.2+d);
    }
    ctx.globalAlpha = 1;
    for (const [i,vector] of vectors.entries()) {
      const point = project(vector);
      if (!point || point[2] < .02) continue;
      const [x,y] = point;
      const s = (i === focus ? 5 : i%4 === 0 ? 3 : 2) * factor;
      const rgb = i === focus ? "67,255,215" : "68,195,255";
      light(ctx,x,y,s*5,rgb);
      dot(x,y,s,"#edffff");
      const phase = (time*.48+i*.427)%1;
      if (i === focus || i%4 === 0) {
        ctx.beginPath();
        ctx.arc(x,y,s*(1.6+phase*4.3),0,tau);
        ctx.lineWidth = i === focus ? 1.5 : 1;
        ctx.strokeStyle = `rgba(${rgb},${1-phase})`;
        ctx.stroke();
      }
    }
    ctx.restore();
    const active = project(vectors[focus]);
    marker.hidden = !active || active[2] < .1 || intro < .6;
    if (!marker.hidden) {
      const x = size/2 + active[0], y = size/2 + active[1];
      marker.hidden = bounds.left+x > innerWidth-116 || bounds.left+x < innerWidth*.5 && !stage.mobile ||
        stage.mobile && (x+stage.x < 0 || y+stage.y > stage.height-65);
      marker.style.left = x+stage.x+"px";
      marker.style.top = y+stage.y+"px";
    }
  }

  function request() {
    if (!frame && seen && !document.hidden && renderEarth) frame = requestAnimationFrame(draw);
  }

  function draw(now) {
    frame = 0;
    if (!seen || document.hidden || !size) return;
    const elapsed = Math.min(.067,(now-last)/1000);
    if (!dirty && elapsed < .031) return request();
    last = now;
    dirty = false;
    if (!paused) {
      time += elapsed;
      intro = Math.min(1, intro + elapsed*.58);
    } else intro = 1;
    const gain = paused || dragging ? 1 : Math.min(1,elapsed*9);
    yaw += (target.yaw-yaw)*gain;
    pitch += (target.pitch-pitch)*gain;
    zoom += (target.zoom-zoom)*gain;
    const gpu = hero.querySelector(".globe").dataset.renderer === "webgl";
    const orbit = free && gpu ? 9*Math.sin(time*.125) - 23*(1-intro)**3 : 0;
    const bearing = (yaw + orbit + (gpu && !paused ? scroll*12 : 0))*rad;
    const tilt = pitch*rad;
    const distance = zoom * (gpu && !paused ? 1 - .24*(1-intro)**3 + scroll*.28 : 1);
    const radius = size*distance/(2*extent);
    const view = [bearing, tilt, distance].map(n=>n.toFixed(4)).join(",");
    if (lastView !== view) {
      renderEarth(bearing,tilt,distance);
      lastView = view;
    }
    ctx.setTransform(scale,0,0,scale,0,0);
    ctx.clearRect(0,0,size,size);
    ctx.translate(size/2,size/2);
    rim(radius);
    approach(radius);
    network(bearing,tilt,radius);
    if (!paused) request();
  }
  function resize() {
    const globe = hero.querySelector(".globe");
    bounds = field.getBoundingClientRect();
    const box = field.parentElement.getBoundingClientRect();
    stage = {x: bounds.left-box.left,y: bounds.top-box.top,height: box.height,mobile: box.width < bounds.width-1};
    size = bounds.width;
    const width = Math.min(1900, Math.round(size*Math.min(devicePixelRatio,1.8)));
    scale = width/size;
    if (field.width !== width || globe.width !== width) {
      field.width = field.height = globe.width = globe.height = width;
    }
    lastView = "";
    space();
    onScroll();
    dirty = true;
    request();
  }
  function onScroll() {
    scroll = Math.min(1, Math.max(0,scrollY/hero.offsetHeight));
    header.classList.toggle("compact", scrollY>22);
    if (scroll > .8 && !panel.hidden) togglePanel(false);
    request();
  }

  function selectCity(index, center = true) {
    focus = index;
    const [lon,lat,name,keys] = campuses[index];
    marker.textContent = name;
    marker.setAttribute("aria-label", zh ? name+"合作高校" : "Universities in "+name);
    for (const [i,button] of panel.querySelectorAll("button").entries()) {
      button.setAttribute("aria-pressed", String(i === index));
    }
    const links = keys.map(key=>document.querySelector(`[data-school="${key}"] a`)?.cloneNode(true)).filter(Boolean);
    panel.querySelector(".campus-links").replaceChildren(...links);
    if (center) {
      free = false;
      target = {yaw:lon+7,pitch:lat-15,zoom:1.32};
      updateButtons();
    }
  }
  panel.innerHTML = `<div>${campuses.map(c => `<button type="button">${c[2]}</button>`).join("")}</div>
    <section class="campus-links" aria-live="polite"></section>`;
  panel.querySelectorAll("button").forEach((button,i)=>button.addEventListener("click",()=>selectCity(i)));
  selectCity(0,false);
  function togglePanel(show, control) {
    marker.setAttribute("aria-expanded", String(show));
    universities.setAttribute("aria-expanded", String(show));
    panel.hidden = !show;
    if (show) {
      openedBy = control;
      selectCity(focus);
      panel.querySelector('[aria-pressed="true"]').focus({preventScroll:true});
    }
  }
  for (const control of [universities,marker]) control.addEventListener("click",()=>togglePanel(panel.hidden,control));
  document.addEventListener("click", e => {
    if (!panel.hidden && !e.target.closest("#campuses,.campus-toggle,.city-marker")) togglePanel(false);
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && !panel.hidden) {
      togglePanel(false);
      openedBy?.focus({preventScroll:true});
    }
  });
  const buttons = hero.querySelectorAll("[data-camera]");
  function updateButtons() {
    target.zoom = clamp(target.zoom,.7,1.8);
    hero.classList.toggle("close-up", target.zoom > 1.1);
    target.pitch = clamp(target.pitch,-75,75);
    for (const b of buttons) {
      b.disabled = b.dataset.camera === "in" && target.zoom >= 1.8 || b.dataset.camera === "out" && target.zoom <= .7;
    }
    dirty = true;
    request();
  }
  function steer(action) {
    if (action === "reset") {
      free = true;
      target = {yaw:119, pitch:15, zoom:1};
      selectCity(0,false);
    } else {
      if (action === "in") target.zoom += .2;
      if (action === "out") target.zoom -= .2;
      if (action.startsWith("Arrow")) {
        free = false;
        if (action === "ArrowLeft") target.yaw -= 9;
        if (action === "ArrowRight") target.yaw += 9;
        if (action === "ArrowUp") target.pitch += 9;
        if (action === "ArrowDown") target.pitch -= 9;
      }
    }
    updateButtons();
  }
  for (const b of buttons) {
    b.title = b.getAttribute("aria-label");
    b.addEventListener("click",()=>steer(b.dataset.camera));
  }
  field.addEventListener("keydown",e => {
    if (e.metaKey || e.altKey || e.ctrlKey) return;
    const action = ({"+":"in","=":"in","-":"out","0":"reset"})[e.key];
    if (!action && !e.key.startsWith("Arrow")) return;
    e.preventDefault();
    steer(action || e.key);
  });
  field.addEventListener("pointerdown", e=>{
    if (!e.isPrimary || e.button !== 0) return;
    field.setPointerCapture(e.pointerId);
    dragging = {x:e.clientX, y:e.clientY, yaw, pitch};
    if (free && hero.querySelector(".globe").dataset.renderer === "webgl") dragging.yaw += 9*Math.sin(time*.125);
  });
  field.addEventListener("pointermove", e=>{
    if (!dragging || !e.isPrimary) return;
    free = false;
    const sensitivity = 190 / (size * zoom);
    target.yaw = dragging.yaw + (dragging.x-e.clientX)*sensitivity;
    target.pitch = dragging.pitch + (e.clientY-dragging.y)*sensitivity;
    updateButtons();
  });
  field.addEventListener("lostpointercapture",()=>{ dragging = null; });
  hero.addEventListener("motionchange",()=>{
    paused = hero.classList.contains("paused");
    dirty = true;
    request();
  });
  new IntersectionObserver(([entry])=> {
    seen = entry.isIntersecting;
    if (seen) request();
  }).observe(hero);
  new ResizeObserver(resize).observe(hero);
  window.addEventListener("resize",resize);
  window.addEventListener("scroll",onScroll,{passive:true});
  document.addEventListener("visibilitychange",request);
  onScroll();
})();
