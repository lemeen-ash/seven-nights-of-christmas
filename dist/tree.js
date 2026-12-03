/*
 * lerp and damp below are from three.js r160, src/math/MathUtils.js.
 * https://github.com/mrdoob/three.js/blob/r160/src/math/MathUtils.js
 *
 * The MIT License
 * Copyright © 2010-2023 three.js authors
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in
 * all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
 * THE SOFTWARE.
 */
(() => {
  "use strict";
  function lerp(x, y, t) {
    return (1 - t) * x + t * y;
  }
  function damp(x, y, lambda, dt) {
    return lerp(x, y, 1 - Math.exp(-lambda * dt));
  }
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
    halo,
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
    texture = document.getElementById("fir-texture"),
    dust = [],
    ornaments = [],
    photoSlots = new Map();
  const frameEvent = new Event("beacon-frame");
  let letters = "",
    requestedLetters = "",
    mappingPending = false,
    previewQueued = false,
    letterMask,
    letterBlend = 0,
    letterStill;
  const inkLights = [];
  function makeInkLight(core, rim) {
    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = 24;
    const c = sprite.getContext("2d");
    const glow = c.createRadialGradient(12, 12, 0, 12, 12, 12);
    glow.addColorStop(0, core);
    glow.addColorStop(0.22, core);
    glow.addColorStop(0.49, rim);
    glow.addColorStop(1, "#cdd9ec00");
    c.fillStyle = glow;
    c.fillRect(0, 0, 24, 24);
    return sprite;
  }
  // Sample the ink itself, including the thin strokes of the italic capitals.
  // Store destinations in font coordinates so a resize preserves each assignment.
  function mapLetters() {
    letterMask = null;
    letterStill = null;
    if (!letters || !particles.length) return;
    const mask = document.createElement("canvas");
    const ink = mask.getContext("2d", { willReadFrequently: true });
    const font = document.fonts.check('160px "Beacon Italic"')
      ? '160px "Beacon Italic"'
      : "italic 160px Georgia, serif";
    ink.font = font;
    const m = ink.measureText(letters);
    mask.width = Math.max(
      1,
      Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight) + 6,
    );
    mask.height = Math.max(
      1,
      Math.ceil(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) + 6,
    );
    ink.font = font;
    ink.lineWidth = 1.15;
    const left = 3 + m.actualBoundingBoxLeft,
      baseline = 3 + m.actualBoundingBoxAscent;
    ink.strokeText(letters, left, baseline);
    ink.fillText(letters, left, baseline);
    const pixels = ink.getImageData(0, 0, mask.width, mask.height).data;
    const points = [];
    for (let i = 3; i < pixels.length; i += 4) {
      if (pixels[i] >= 90) points.push((i - 3) / 4);
    }
    if (!points.length) return;
    letterMask = {
      width: mask.width,
      height: mask.height,
      inkArea: points.length,
    };
    const destinations = [];
    particles.forEach((p, i) => {
      const index = Math.floor(((i + 0.5) * points.length) / particles.length);
      const pixel = points[index];
      destinations.push({
        x: (pixel % mask.width) + 0.5 - mask.width / 2,
        y: Math.floor(pixel / mask.width) + 0.5 - mask.height / 2,
      });
    });
    // Match little groups of boughs to nearby strokes, keeping the outward
    // motion coherent without forcing all the grains along parallel tracks.
    const boughs = [...particles].sort((a, b) => a.x - b.x);
    destinations.sort((a, b) => a.x - b.x);
    for (let start = 0; start < boughs.length; start += 48) {
      const group = boughs.slice(start, start + 48).sort((a, b) => b.y - a.y);
      const strokes = destinations
        .slice(start, start + 48)
        .sort((a, b) => a.y - b.y);
      group.forEach((p, i) => {
        p.letterX = strokes[i].x + 0.4 * Math.sin(p.phase);
        p.letterY = strokes[i].y + 0.4 * Math.cos(p.phase);
      });
    }
  }
  function updateLetterMap() {
    if (
      spread > 0 ||
      performance.now() / 1000 - scatterAt < scatterDuration()
    ) {
      mappingPending = true;
      return;
    }
    mappingPending = false;
    letters = requestedLetters;
    mapLetters();
  }
  function setLetters(value) {
    if (value === requestedLetters) return;
    requestedLetters = value;
    document.getElementById("scatter-tree").textContent = value
      ? "让星光成字"
      : "散开圣诞树";
    canvas.setAttribute(
      "aria-label",
      value ? "让树上的粒子组成字母，再聚回圣诞树" : "让圣诞树的粒子散开再聚拢",
    );
    updateLetterMap();
    if (value)
      document.fonts
        .load('160px "Beacon Italic"')
        .then(updateLetterMap)
        .catch(() => {});
  }
  // Each particle owns one textured patch of the photographed boughs. Resting
  // patches share the same projection as their assembled, cached raster.
  function sampleTexture() {
    if (!texture.naturalWidth) return;
    const cols = mobile ? 63 : 86;
    const rows = Math.round(
      (cols * texture.naturalHeight) / texture.naturalWidth,
    );
    const sample = document.createElement("canvas");
    sample.width = cols;
    sample.height = rows;
    const sc = sample.getContext("2d", { willReadFrequently: true });
    sc.drawImage(texture, 0, 0, cols, rows);
    const rgba = sc.getImageData(0, 0, cols, rows).data;
    const sw = texture.naturalWidth / cols,
      sh = texture.naturalHeight / rows;
    particles.length = 0;
    for (let row = 0; row < rows; row++)
      for (let col = 0; col < cols; col++) {
        const k = (row * cols + col) * 4;
        if (rgba[k + 3] < 6) continue;
        const phase = random() * TAU,
          a = random() * TAU,
          reach = 0.13 + Math.sqrt(random()) * 0.38;
        const warm = random() < 0.16;
        const light = warm ? [250, 204, 141] : [185, 202, 238];
        const tint = light.map((v, i) =>
          Math.round(rgba[k + i] * 0.42 + v * 0.58),
        );
        particles.push({
          x: (2 * (col + 0.5)) / cols - 1,
          y: 1 - (row + 0.5) / rows,
          z: 0,
          px: col * sw,
          py: row * sh,
          sw,
          sh,
          sx: 0.5 + Math.cos(a) * reach,
          sy: 0.5 + Math.sin(a) * reach * 0.93,
          phase,
          inkLight: phase < 1.5 ? 2 : phase < 4.8 ? 1 : 0,
          release: 0.025 + 0.16 * (row / rows) + 0.12 * (phase / TAU),
          arrival: 0.025 + 0.065 * random(),
          coverage: Math.sqrt(rgba[k + 3] / 255),
          twist: random() * 1.9 - 0.95,
          appearing: random() * 0.14,
          color: "rgb(" + tint.join(",") + ")",
        });
      }
    resize();
    mapLetters();
    start = performance.now() / 1000;
  }
  function generate() {
    for (let i = 0; i < (mobile ? 23 : 45); i++) {
      dust.push({
        height: random(),
        phase: random() * TAU,
        aperture: 0.5 + 0.55 * random(),
        speed: 0.03 + 0.047 * random(),
        size: 0.5 + random() * 0.85,
      });
    }
    for (let row = 0; row < 7; row++) {
      const y = 0.14 + row * 0.105;
      const count = Math.max(1, Math.round(5 - row * 0.62));
      for (let i = 0; i < count; i++) {
        const a = 0.25 + ((i + 0.22 * (row % 2) + 0.1) / count) * 2.65;
        const x = (1 - y) * 0.91 * Math.cos(a),
          z = (1 - y) * Math.sin(a);
        // Keep frames readable even when all six photo slots are occupied.
        if (
          photoLayout.some(
            ([px, py]) => Math.abs(px - x) < 0.145 && Math.abs(py - y) < 0.057,
          )
        )
          continue;
        const phase = random() * TAU;
        ornaments.push({
          x,
          y,
          z,
          phase,
          twist: 0.8,
          sx: 0.5 + 0.37 * Math.cos(phase),
          sy: 0.49 + 0.32 * Math.sin(phase),
          kind: (row + i) % 3,
          scale: 0.73 + 0.45 * random(),
        });
      }
    }
  }
  function project(p) {
    return [cx + p.x * radius, foot - (p.y - p.z * 0.039) * height];
  }
  function drift(p, amount) {
    const [x, y] = project(p);
    const swirl = Math.sin(amount * Math.PI);
    const arc = p.phase + amount * (3.5 + (p.twist || 0));
    return [
      lerp(x, w * p.sx, amount) + Math.sin(arc) * radius * 0.38 * swirl,
      lerp(y, h * p.sy, amount) + Math.cos(arc) * height * 0.13 * swirl,
    ];
  }
  function paintParticles(target, writing, staticInk = false) {
    if (!particles.length) return;
    const scaleX = (radius * 2) / texture.naturalWidth,
      scaleY = height / texture.naturalHeight;
    const letterScale = letterMask
      ? Math.min(
          (w * 0.79) / letterMask.width,
          (height * 0.43) / letterMask.height,
        )
      : 0;
    const letterSize = letterMask
      ? Math.max(
          0.85,
          Math.min(
            2.8,
            letterScale *
              Math.sqrt(letterMask.inkArea / particles.length) *
              0.9,
          ),
        )
      : 1;
    const baseline = foot - height * 0.56;
    // Every grain has reached its endpoint before the hold is cached.
    const settled = writing && (staticInk || (spread >= 0.98 && intro === 1));
    if (settled && letterStill) {
      target.drawImage(letterStill, 0, 0, w, h);
      return;
    }
    let brush = target;
    if (settled) {
      letterStill = document.createElement("canvas");
      letterStill.width = canvas.width;
      letterStill.height = canvas.height;
      brush = letterStill.getContext("2d");
      brush.scale(ratio, ratio);
    }
    const layerAlpha = brush.globalAlpha;
    brush.save();
    for (const p of particles) {
      const opening = clamp((intro - p.y * 0.54 - p.appearing) / 0.3);
      const flight = 1 - ease(opening);
      const local = clamp((spread - p.release) / (1 - p.release - p.arrival));
      const travel = settled ? 1 : lerp(local, ease(local), 0.45);
      const amount = 1 - (1 - travel) * (1 - flight);
      const visible =
        p.appearing < 0.015 ? 1 : lerp(ease(opening * 3), 1, travel);
      if (visible <= 0) continue;
      let x, y;
      if (writing) {
        // When clicked during the opening spiral, depart from the actual
        // in-flight position, not from a branch that hasn't assembled yet.
        const [originX, originY] = flight ? drift(p, flight) : project(p);
        const arc = Math.sin(Math.PI * travel);
        x =
          lerp(originX, cx + p.letterX * letterScale, travel) +
          arc *
            radius *
            (0.19 * Math.sin(p.y * TAU + travel * 2) +
              0.09 * Math.sin(p.phase));
        y =
          lerp(originY, baseline + p.letterY * letterScale, travel) -
          arc * height * (0.075 + 0.045 * Math.cos(p.phase));
      } else {
        [x, y] = drift(p, amount);
      }
      const ink = ease((amount - 0.08 - p.release * 0.4) / 0.56);
      const tileWidth = p.sw * scaleX;
      const tileHeight = p.sh * scaleY;
      const shrink = 1 - 0.84 * amount;
      if (ink < 1) {
        const width = tileWidth * shrink + 0.25,
          height = tileHeight * shrink + 0.25;
        brush.globalAlpha = layerAlpha * visible * (1 - ink);
        brush.drawImage(
          texture,
          p.px,
          p.py,
          p.sw,
          p.sh,
          x - width / 2,
          y - height / 2,
          width,
          height,
        );
      }
      if (ink > 0) {
        const atRest = writing
          ? letterSize * (2.5 + 0.65 * Math.cos(p.phase))
          : Math.max(
              1.65,
              Math.min(tileWidth, tileHeight) *
                (0.3 + 0.13 * Math.cos(p.phase)),
            );
        const diameter = lerp(
          Math.min(tileWidth, tileHeight) * 1.05,
          atRest,
          amount,
        );
        brush.globalAlpha = layerAlpha * visible * ink * p.coverage;
        brush.drawImage(
          inkLights[p.inkLight],
          x - diameter / 2,
          y - diameter / 2,
          diameter,
          diameter,
        );
        if (writing && p.phase < 0.045) {
          const glow = diameter * 4;
          brush.globalAlpha *= ease((travel - 0.62) / 0.38);
          brush.drawImage(halo, x - glow / 2, y - glow / 2, glow, glow);
        }
      }
    }
    brush.restore();
    if (settled) target.drawImage(letterStill, 0, 0, w, h);
  }
  function resize() {
    letterStill = null;
    const box = scene.getBoundingClientRect();
    if (!box.width || !box.height) return;
    w = box.width;
    h = box.height;
    ratio = Math.min(devicePixelRatio || 1, mobile ? 1.45 : 1.75);
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    height = Math.min(h * 0.95, w * 1.12);
    radius =
      (height * (texture.naturalWidth / texture.naturalHeight || 0.83)) / 2;
    cx = w * 0.5;
    foot = h * 0.984;
    still = document.createElement("canvas");
    still.width = canvas.width;
    still.height = canvas.height;
    const c = still.getContext("2d");
    c.scale(ratio, ratio);
    if (texture.naturalWidth)
      c.drawImage(texture, cx - radius, foot - height, radius * 2, height);
  }
  function bulb(x, y, r, alpha, bright) {
    ctx.globalAlpha = alpha;
    if (bright) {
      ctx.drawImage(halo, x - r * 5, y - r * 5, r * 10, r * 10);
    }
    ctx.fillStyle = bright ? "#fff2b9" : "#ac9472";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
  function createHalo() {
    const texture = document.createElement("canvas");
    texture.width = texture.height = 64;
    const c = texture.getContext("2d"),
      g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "#fff2c7f0");
    g.addColorStop(0.17, "#ffb450b0");
    g.addColorStop(0.58, "#e89b422f");
    g.addColorStop(1, "#d7882600");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
    return texture;
  }
  function ground(visibility) {
    if (visibility < 0.01) return;
    ctx.save();
    // The low light comes from the left. Keep the entire penumbra on the snow.
    const shadowX = cx + radius * 0.21;
    const shadowY = foot - height * 0.012;
    const shadowWidth = Math.min(radius * 1.15, w - shadowX - 6);
    const shadowHeight = Math.min(height * 0.026, h - shadowY - 3);
    ctx.translate(shadowX, shadowY);
    ctx.scale(Math.max(1, shadowWidth), Math.max(1, shadowHeight));
    let g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, "#011126d9");
    g.addColorStop(0.48, "#07152c8c");
    g.addColorStop(1, "#07152c00");
    ctx.globalAlpha = visibility;
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
    ctx.save();
    ctx.translate(cx, foot - height * 0.01);
    ctx.scale(radius * 0.27, height * 0.013);
    g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, "#03101cea");
    g.addColorStop(1, "#03101c00");
    ctx.fillStyle = g;
    ctx.globalAlpha = visibility;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  function goldDust() {
    if (intro < 0.05) return;
    ctx.save();
    for (const p of dust) {
      const angle = p.phase + (reduced ? 0 : time * p.speed);
      const u = p.height;
      const ring = radius * (1.12 - u * 0.7 + spread * 0.37) * p.aperture;
      const x = cx + Math.cos(angle) * ring;
      const y =
        foot -
        height * (u + 0.035 * Math.sin(angle * 2 + p.phase)) +
        0.06 * height * Math.sin(angle);
      const twinkle = 0.5 + 0.5 * Math.sin(p.phase + time * 0.85);
      const sz = p.size * Math.max(0.8, height / 600);
      ctx.globalAlpha = (0.12 + 0.51 * twinkle) * ease(intro / 0.5);
      ctx.fillStyle = twinkle > 0.83 ? "#ffeac0" : "#daa566";
      ctx.beginPath();
      ctx.arc(x, y, sz, 0, TAU);
      ctx.fill();
      if (twinkle > 0.93) {
        ctx.drawImage(halo, x - sz * 5, y - sz * 5, sz * 10, sz * 10);
        ctx.fillRect(x - sz * 2.2, y - 0.38, sz * 4.4, 0.76);
        ctx.fillRect(x - 0.38, y - sz * 2.2, 0.76, sz * 4.4);
      }
    }
    ctx.restore();
  }
  const ornamentTints = [
    ["#fff7ce", "#d49a49", "#734326", "#382816"],
    ["#ffdaaa", "#bc594a", "#792b32", "#3b1924"],
    ["#e0f4f0", "#76a9a7", "#35626c", "#1f3d49"],
  ];
  function dressBranches() {
    ctx.save();
    for (const p of ornaments) {
      const arrive = ease((intro - 0.15 - p.y * 0.43) / 0.36);
      if (arrive < 0.01) continue;
      const amount = Math.max(spread, 1 - arrive);
      const [x, y] = drift(p, amount);
      const r = Math.max(1.9, height * 0.007 * p.scale) * (1 - 0.27 * amount);
      const colors = ornamentTints[p.kind];
      ctx.globalAlpha = arrive;
      ctx.strokeStyle = "#d0aa6b";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(x, y - r * 2.55);
      ctx.lineTo(x, y - r);
      ctx.stroke();
      ctx.fillStyle = "#b79867";
      ctx.fillRect(x - r * 0.29, y - r * 1.2, r * 0.58, r * 0.37);
      const g = ctx.createRadialGradient(
        x - r * 0.32,
        y - r * 0.46,
        0,
        x + r * 0.13,
        y + r * 0.12,
        r * 1.23,
      );
      g.addColorStop(0, colors[0]);
      g.addColorStop(0.27, colors[1]);
      g.addColorStop(0.78, colors[2]);
      g.addColorStop(1, colors[3]);
      ctx.fillStyle = g;
      ctx.beginPath();
      if (p.kind === 2) {
        ctx.moveTo(x, y - r);
        ctx.lineTo(x + r * 0.73, y - r * 0.1);
        ctx.lineTo(x, y + r * 1.25);
        ctx.lineTo(x - r * 0.73, y - r * 0.1);
        ctx.closePath();
      } else ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "#fff1ce";
      ctx.globalAlpha = arrive * 0.83;
      ctx.beginPath();
      ctx.ellipse(
        x - r * 0.28,
        y - r * 0.47,
        r * 0.24,
        r * 0.105,
        -0.6,
        0,
        TAU,
      );
      ctx.fill();
    }
    ctx.restore();
  }
  function ribbonPoint(n, t) {
    const u = (n + t) / 7,
      y = 0.105 + 0.825 * u;
    const a = u * 7 * TAU + 0.65;
    const r = 0.92 * Math.pow(1 - y, 0.85);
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
        const tucked = front && Math.sin(t * TAU * 5 + n * 1.7) > 0.78;
        if (p[2] >= 0 === front && (front || p[2] > -0.34) && !tucked) {
          const active = t <= fill,
            run = finale ? sweep - n : fill;
          const tail = traveling
            ? clamp(1 - (run - t) / 0.22) * Number(run >= t)
            : 0;
          ctx.globalAlpha =
            visibility * (front ? 1 : 0.34) * (active ? 0.65 : 0.17);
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
              visibility * (front ? 1 : 0.4) * (active ? pulse : 0.14),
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
    const opening = document.getElementById("opening");
    if (opening?.open) {
      opening.addEventListener("close", () => {
        start = performance.now() / 1000;
        frame = requestAnimationFrame(animate);
      }, { once: true });
      return;
    }
    frame = requestAnimationFrame(animate);
    if (document.hidden || !w || ms - lastFrame < (mobile ? 32 : 24)) return;
    const dt = (ms - lastFrame) / 1000;
    lastFrame = ms;
    time = ms / 1000;
    intro = reduced ? 1 : clamp((time - start) / 3.45);
    const letterScatter = Boolean(
      letterMask && scatterAt > finaleAt && time >= scatterAt,
    );
    const target = Math.max(
      cycle(
        time - scatterAt,
        letterScatter ? 1.55 : 1.22,
        letterScatter ? 2.05 : 0.52,
        letterScatter ? 1.85 : 1.55,
      ),
      cycle(time - finaleAt, 1.04, 0.36, 1.56),
    );
    // Frame-rate-independent settling leaves a short inertial tail on regrouping.
    spread = damp(
      spread,
      reduced ? target * 0.07 : target,
      target > spread ? 13 : 15,
      dt,
    );
    if (target === 0 && spread < 0.001) spread = 0;
    if (spread === 0 && time - scatterAt >= scatterDuration()) {
      if (mappingPending) updateLetterMap();
      if (previewQueued && time - finaleAt >= 6.3) {
        previewQueued = false;
        scatter();
      }
    }
    const dissolve = reduced && letterScatter ? ease(target) : 0;
    letterBlend = letterScatter ? ease((spread - 0.25) / 0.75) : 0;
    const visibility =
      (1 - dissolve) * (1 - ease(spread / 0.76)) * ease((intro - 0.55) / 0.45);
    ctx.clearRect(0, 0, w, h);
    ground(visibility);
    drawWires(false, visibility);
    if (dissolve > 0) {
      ctx.globalAlpha = 1 - dissolve;
      ctx.drawImage(still, 0, 0, w, h);
      ctx.globalAlpha = dissolve;
      paintParticles(ctx, true, true);
      ctx.globalAlpha = 1;
    } else if (intro === 1 && spread < 0.0001) {
      ctx.drawImage(still, 0, 0, w, h);
    } else paintParticles(ctx, letterScatter && spread > 0);
    drawWires(true, visibility);
    dressBranches();
    goldDust();
    starAlpha = lit.has(6) ? 1 : 0;
    if (finaleAt > 0 && time - finaleAt < 6.2)
      starAlpha = ease((time - finaleAt - 5.36) / 0.56);
    star(starAlpha * visibility);
    window.dispatchEvent(frameEvent);
  }
  // These points are the knots on the boughs. Each picture hangs below its knot.
  const photoLayout = [
    [-0.59, 0.22],
    [0.69, 0.2],
    [0.0, 0.17],
    [0.18, 0.39],
    [-0.44, 0.47],
    [0.37, 0.58],
    [-0.15, 0.73],
  ];
  function anchor(i) {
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
    let [x, y] = drift(slot, amount);
    if (letterBlend) {
      const column = i < 3 ? 0.18 + i * 0.31 : 0.13 + (i - 3) * 0.245;
      x = lerp(x, w * column, letterBlend);
      y = lerp(y, foot - height * (i < 3 ? 0.92 : 0.22), letterBlend);
    }
    const rest = [-0.065, 0.055, -0.03, 0.075, 0.025, -0.07][i % 6];
    const angle =
      rest +
      (reduced
        ? 0
        : Math.sin(time * 0.87 + slot.phase) * 0.017 +
          Math.sin(time * 2.4 + slot.phase) * amount * 0.22);
    return { x, y, angle };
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
  function scatterDuration() {
    return letterMask ? 5.45 : 3.29;
  }
  function scatter(preview = false) {
    const now = performance.now() / 1000;
    if (
      now - finaleAt < 6.3 ||
      now - scatterAt < scatterDuration() ||
      spread > 0
    ) {
      if (preview) previewQueued = true;
      return;
    }
    scatterAt = now;
    document.getElementById("letter-announcement").textContent = letters
      ? "星光组成了 " + letters
      : "";
  }
  function init() {
    if (canvas) return;
    scene = document.querySelector("#scene");
    canvas = document.querySelector("#tree-canvas");
    ctx = canvas.getContext("2d");
    halo = createHalo();
    inkLights.push(
      makeInkLight("#dee9f4", "#a7bfdf85"),
      makeInkLight("#f4e6cf", "#d9c39c91"),
      makeInkLight("#ffdf9c", "#e6b06c9a"),
    );
    generate();
    if (texture.complete && texture.naturalWidth) sampleTexture();
    else texture.addEventListener("load", sampleTexture, { once: true });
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
    setLetters,
    ignite,
    setLit(days) {
      lit = new Set(days);
      if (!lit.size) {
        current = -1;
        chaseAt = -100;
        finaleAt = -100;
      }
    },
  };
})();
