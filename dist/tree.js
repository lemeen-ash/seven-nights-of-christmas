(() => {
  "use strict";
  const TAU = 2 * Math.PI;
  const mobile = matchMedia("(max-width: 720px), (pointer: coarse)").matches;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp = (x) => Math.max(0, Math.min(1, x));
  const ease = (x) => {
    x = clamp(x);
    return x * x * (3 - 2 * x);
  };
  let seed = 73129;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  let scene,
    canvas,
    ctx,
    still,
    frame,
    start,
    lastFrame = -100,
    time = 0;
  let w = 0,
    h = 0,
    ratio = 1,
    height = 0,
    radius = 0,
    cx = 0,
    foot = 0;
  let scatterAt = -100,
    finaleAt = -100,
    chaseAt = -100,
    current = -1;
  let lit = new Set(),
    intro = 0,
    spread = 0,
    starAlpha = 0;
  const particles = [],
    sparks = [],
    flakes = [],
    photoSlots = new Map();
  const frameEvent = new Event("beacon-frame");
  function add(x, y, z, size, color, spark = false) {
    const angle = random() * TAU,
      distance = 0.15 + random() * 0.52;
    const p = {
      x,
      y,
      z,
      size,
      color,
      phase: random() * TAU,
      sx: 0.5 + Math.cos(angle) * distance,
      sy: 0.48 + Math.sin(angle) * distance,
      twist: (random() - 0.5) * 1.8,
      appearing: random() * 0.15,
    };
    particles.push(p);
    if (spark) sparks.push(p);
  }
  function generate() {
    const green = [
      "#102c36",
      "#17404b",
      "#1b525b",
      "#2a676c",
      "#477d80",
      "#669597",
    ];
    const snow = ["#567c9f", "#779ab6", "#9bb9cd", "#c2d6df", "#e1ebec"];
    const needles = mobile ? 62 : 101;
    for (let level = 0; level < 19; level++) {
      const t = level / 19,
        root = 0.16 + 0.825 * t;
      const length =
        Math.pow(1 - t, 0.82) * (0.94 + 0.06 * Math.sin(level * 2.3));
      const branches = Math.round(14 - level * 0.31);
      for (let b = 0; b < branches; b++) {
        const angle = (TAU * b) / branches + level * 2.42 + random() * 0.2;
        const reach = length * (0.81 + 0.19 * random());
        for (let i = 0; i < Math.ceil(needles * (0.48 + 0.52 * (1 - t))); i++) {
          const along = Math.sqrt(random()),
            fan =
              (random() - 0.5) *
              0.63 *
              (0.25 + 0.75 * Math.sin(along * Math.PI));
          const a = angle + fan;
          const r = reach * along;
          const x = Math.cos(a) * r,
            z = Math.sin(a) * r;
          const y =
            root -
            (0.1 + 0.03 * (1 - t)) * along +
            0.034 * Math.pow(along, 5) +
            (random() - 0.5) * 0.025 * (1 - t);
          const snowy =
            random() <
            (0.15 + 0.39 * along) *
              (0.63 + 0.31 * Math.cos(a + 2.1)) *
              (0.7 + 0.6 * Math.pow(Math.cos(fan * 12), 2));
          const shade = clamp(
            0.37 + 0.31 * Math.cos(a + 1.8) + 0.22 * along + 0.19 * random(),
          );
          const color = snowy
            ? snow[Math.floor(shade * (snow.length - 1))]
            : green[Math.floor(shade * (green.length - 1))];
          add(x, y, z, 0.85 + random() * (snowy ? 1.35 : 1.0), color);
        }
      }
    }
    for (let i = 0; i < 380; i++) {
      const y = random() * 0.72;
      add(
        (random() - 0.5) * 0.065 * (1 - y),
        y,
        (random() - 0.5) * 0.07,
        1.1,
        random() < 0.55 ? "#5c534a" : "#393a38",
      );
    }
    for (let i = 0; i < (mobile ? 50 : 90); i++) {
      const y = 0.11 + random() * 0.86,
        a = random() * TAU,
        r = (1 - y) * (0.75 + random() * 0.22);
      add(
        Math.cos(a) * r,
        y,
        Math.sin(a) * r,
        0.9 + random(),
        random() < 0.65 ? "#e4e4c2" : "#acd5e1",
        true,
      );
    }
    for (let i = 0; i < (mobile ? 23 : 41); i++)
      flakes.push([random(), random(), 0.45 + random(), random() * TAU]);
    particles.sort((a, b) => a.z - b.z);
  }
  function project(p) {
    return [cx + p.x * radius, foot - (p.y - p.z * 0.039) * height];
  }
  function drift(p, amount) {
    const [x, y] = project(p);
    const swirl = Math.sin(amount * Math.PI);
    return [
      x * (1 - amount) +
        w * p.sx * amount +
        Math.sin(p.phase + amount * 4) * radius * 0.32 * swirl,
      y * (1 - amount) +
        h * p.sy * amount +
        Math.cos(p.phase + amount * 3) * height * 0.12 * swirl,
    ];
  }
  function paintParticles(target, settled) {
    const unit = Math.max(0.65, height / 510);
    for (const p of particles) {
      let amount = 0;
      if (!settled) {
        const flight = 1 - ease((intro - p.y * 0.51 - p.appearing) / 0.34);
        if (flight > 0.995 && p.appearing > 0.012) continue;
        amount = Math.max(spread, flight);
        if (amount > 0.24 && p.appearing > 0.105 && !reduced) continue;
      }
      const [x, y] = amount > 0.0001 ? drift(p, amount) : project(p);
      const size = p.size * unit * (1 - amount * 0.48);
      target.fillStyle = p.color;
      target.fillRect(x, y, size * (1.12 + 0.2 * p.y), size);
    }
  }
  function resize() {
    const box = scene.getBoundingClientRect();
    if (!box.width || !box.height) return;
    w = box.width;
    h = box.height;
    ratio = Math.min(devicePixelRatio || 1, mobile ? 1.45 : 1.75);
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    height = Math.min(h * 0.87, w * 1.27);
    radius = Math.min(height * 0.455, w * 0.435);
    cx = w * 0.5;
    foot = (h + height) * 0.5;
    still = document.createElement("canvas");
    still.width = canvas.width;
    still.height = canvas.height;
    const c = still.getContext("2d");
    c.scale(ratio, ratio);
    paintParticles(c, true);
  }
  function bulb(x, y, r, alpha, bright) {
    ctx.globalAlpha = alpha;
    if (bright) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r * 5);
      g.addColorStop(0, "#ffc26ac9");
      g.addColorStop(0.27, "#ffab4d80");
      g.addColorStop(1, "#fdaa4200");
      ctx.fillStyle = g;
      ctx.fillRect(x - r * 5, y - r * 5, r * 10, r * 10);
    }
    ctx.fillStyle = bright ? "#fff2b9" : "#ac9472";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
  function ribbonPoint(n, t) {
    const u = (n + t) / 7,
      y = 0.105 + 0.825 * u;
    const a = u * 7 * TAU + 0.65;
    const r = 1.03 * Math.pow(1 - y, 0.84);
    const z = Math.sin(a) * r;
    return [
      cx + Math.cos(a) * r * radius,
      foot - (y - z * 0.044) * height,
      Math.sin(a),
    ];
  }
  function drawWires(front, visibility) {
    if (visibility < 0.01) return;
    const finalPhase = time - finaleAt;
    const finale = finalPhase >= 0 && finalPhase < 6.3;
    const sweep = clamp((finalPhase - 2.75) / 2.7) * 7;
    const steps = mobile ? 36 : 52;
    ctx.save();
    ctx.lineCap = "round";
    for (let n = 0; n < 7; n++) {
      let fill = lit.has(n) ? 1 : 0;
      let traveling = false;
      if (current === n && time - chaseAt < 2.1 && !finale) {
        fill = clamp((time - chaseAt) / 1.9);
        traveling = true;
      }
      if (finale) {
        if (n === 6) fill = clamp(sweep - n);
        if (sweep >= n && sweep < n + 1) traveling = true;
      }
      let prev = ribbonPoint(n, 0);
      for (let i = 1; i <= steps; i++) {
        const t = i / steps,
          p = ribbonPoint(n, t);
        if (p[2] >= 0 === front && (front || p[2] > -0.34)) {
          const active = t <= fill,
            run = finale ? sweep - n : fill;
          const tail = traveling
            ? clamp(1 - (run - t) / 0.22) * Number(run >= t)
            : 0;
          ctx.globalAlpha =
            visibility * (front ? 1 : 0.34) * (active ? 0.77 : 0.48);
          ctx.strokeStyle = active
            ? tail > 0.4
              ? "#ffe9a7"
              : "#c18855"
            : "#8395a4";
          ctx.lineWidth = active ? Math.max(0.85, height * 0.0025) : 0.65;
          ctx.beginPath();
          ctx.moveTo(prev[0], prev[1]);
          ctx.lineTo(p[0], p[1]);
          ctx.stroke();
          if (i % 2 === 0) {
            const size =
              Math.max(0.85, height * 0.00245) *
              (active ? (n === current ? 1.52 : 1.18) : 0.75);
            const pulse = 0.82 + 0.16 * Math.sin(time * 1.35 + i * 0.31 + n);
            bulb(
              p[0],
              p[1],
              size * (1 + tail * 0.85),
              visibility * (front ? 1 : 0.4) * (active ? pulse : 0.37),
              active,
            );
          }
        }
        prev = p;
      }
      if (traveling) {
        const t = finale ? sweep - n : fill;
        if (t >= 0 && t <= 1) {
          const [x, y, z] = ribbonPoint(n, t);
          if (z >= 0 === front && (front || z > -0.34))
            bulb(x, y, Math.max(2, height * 0.007), visibility, true);
        }
      }
      if (front && fill > 0.27) {
        const [x, y] = ribbonPoint(n, 0.12 + (n % 3) * 0.055);
        const r = Math.max(2, height * (0.0095 - n * 0.00063)),
          cy = y + r * 2.65;
        ctx.globalAlpha = visibility * 0.91;
        ctx.strokeStyle = "#d9bb84";
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, cy - r);
        ctx.stroke();
        const glass = ctx.createRadialGradient(
          x - r * 0.4,
          cy - r * 0.45,
          0,
          x,
          cy,
          r,
        );
        glass.addColorStop(0, "#fff6cb");
        glass.addColorStop(0.22, "#ffe2a1");
        glass.addColorStop(0.65, "#c68b45");
        glass.addColorStop(1, "#724b24");
        ctx.fillStyle = glass;
        ctx.beginPath();
        ctx.arc(x, cy, r, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }
  function star(alpha) {
    if (alpha < 0.01) return;
    const x = cx,
      y = foot - height * 0.995,
      size = Math.max(6, height * 0.031);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "#ffe3a2";
    ctx.shadowColor = "#ffb548";
    ctx.shadowBlur = size;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2,
        r = i % 2 ? size * 0.45 : size;
      const px = x + r * Math.cos(a),
        py = y + r * Math.sin(a);
      if (i) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  function cycle(elapsed, out, hold, back) {
    if (elapsed < 0) return 0;
    if (elapsed < out) return ease(elapsed / out);
    if (elapsed < out + hold) return 1;
    return 1 - ease((elapsed - out - hold) / back);
  }
  function animate(ms) {
    frame = requestAnimationFrame(animate);
    if (document.hidden || !w || ms - lastFrame < (mobile ? 32 : 24)) return;
    lastFrame = ms;
    time = ms / 1000;
    intro = reduced ? 1 : clamp((time - start) / 3.45);
    spread = Math.max(
      cycle(time - scatterAt, 0.92, 0.43, 1.55),
      cycle(time - finaleAt, 1.04, 0.36, 1.56),
    );
    if (reduced) spread *= 0.07;
    const visibility = (1 - ease(spread / 0.76)) * ease((intro - 0.55) / 0.45);
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    for (const [fx, fy, s, phase] of flakes) {
      const x = ((fx + Math.sin(time * 0.22 + phase) * 0.019 + 1) % 1) * w,
        y = ((fy + time * 0.012 * s) % 1) * h;
      ctx.fillStyle = "rgba(218,239,247,.52)";
      ctx.fillRect(x, y, s, s);
    }
    ctx.restore();
    drawWires(false, visibility);
    if (intro === 1 && spread < 0.0001) {
      ctx.drawImage(still, 0, 0, w, h);
      ctx.save();
      for (const p of sparks) {
        if (p.appearing > 0.05) continue;
        const float = Math.pow(Math.max(0, Math.sin(time * 0.62 + p.phase)), 4);
        const [x, y] = project(p);
        ctx.globalAlpha = 0.2 + float * 0.74;
        ctx.fillStyle = p.color;
        ctx.fillRect(
          x + Math.sin(p.phase) * float * radius * 0.15,
          y - float * height * 0.036,
          1.6,
          1.6,
        );
      }
      ctx.restore();
    } else paintParticles(ctx, false);
    drawWires(true, visibility);
    starAlpha = lit.has(6) ? 1 : 0;
    if (finaleAt > 0 && time - finaleAt < 6.2)
      starAlpha = ease((time - finaleAt - 5.36) / 0.56);
    star(starAlpha * visibility);
    window.dispatchEvent(frameEvent);
  }
  // The page displays six frames at a time. Separate their centres in both axes.
  const photoLayout = [
    [-0.16, 0.69],
    [0.35, 0.35],
    [-0.41, 0.44],
    [0.21, 0.54],
    [-0.63, 0.18],
    [0.08, 0.19],
  ];
  function anchor(i, n) {
    let slot = photoSlots.get(i);
    if (!slot) {
      const [x, y] = photoLayout[i % photoLayout.length],
        wave = i * 2.399;
      slot = {
        x,
        y,
        z: 0.26,
        phase: wave,
        sx: 0.5 + 0.39 * Math.cos(wave),
        sy: 0.48 + 0.34 * Math.sin(wave),
      };
      photoSlots.set(i, slot);
    }
    const amount = Math.max(spread, 1 - ease((intro - slot.y * 0.51) / 0.46));
    const [x, y] = drift(slot, amount);
    return { x, y };
  }
  function ignite(n, finale) {
    current = n;
    lit.add(n);
    chaseAt = performance.now() / 1000;
    if (finale) {
      finaleAt = chaseAt;
      scatterAt = -100;
    }
  }
  function scatter() {
    const now = performance.now() / 1000;
    if (now - finaleAt < 6 || now - scatterAt < 2.9) return;
    scatterAt = now;
  }
  function init() {
    if (canvas) return;
    scene = document.querySelector("#scene");
    canvas = document.querySelector("#tree-canvas");
    ctx = canvas.getContext("2d");
    generate();
    resize();
    start = performance.now() / 1000;
    new ResizeObserver(resize).observe(scene);
    canvas.tabIndex = 0;
    canvas.setAttribute("role", "button");
    canvas.setAttribute("aria-label", "让圣诞树的粒子散开再聚拢");
    canvas.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (!e.repeat) scatter();
      }
    });
    canvas.addEventListener("click", (e) => {
      const box = canvas.getBoundingClientRect();
      const x = e.clientX - box.left,
        y = e.clientY - box.top,
        rel = (foot - y) / height;
      if (
        rel >= -0.03 &&
        rel <= 1.04 &&
        Math.abs(x - cx) <= Math.max(16, (1 - rel) * radius * 1.13)
      )
        scatter();
    });
    frame = requestAnimationFrame(animate);
  }
  window.beaconTree = {
    init,
    anchor,
    scatter,
    ignite,
    setLit(days) {
      lit = new Set(days);
      if (!lit.size) {
        current = -1;
        chaseAt = -100;
        finaleAt = -100;
        scatterAt = -100;
      }
    },
  };
})();
