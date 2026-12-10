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
    snowCool,
    snowWarm,
    snowMist,
    snowClump,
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
    foot = 0,
    tipU = 0,
    tipV = 0.994;
  let scatterAt = -100,
    finaleAt = -100,
    chaseAt = -100,
    current = -1;
  let lit = new Set(),
    intro = 0,
    spread = 0,
    starAlpha = 0,
    warmth = 0,
    bonusCharms = false,
    bonusCharmAlpha = 0;
  const particles = [],
    texture = document.getElementById("fir-texture"),
    dust = [],
    ornaments = [],
    snowPockets = [],
    embers = [],
    flurry = [],
    photoSlots = new Map();
  const frameEvent = new Event("beacon-frame");
  let formed = false;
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
    snowPockets.length = 0;
    let tipRow = -1,
      tipSum = 0,
      tipCount = 0;
    const rawPockets = [];
    for (let row = 0; row < rows; row++)
      for (let col = 0; col < cols; col++) {
        const k = (row * cols + col) * 4;
        if (rgba[k + 3] < 6) continue;
        if (rgba[k + 3] >= 48) {
          if (tipRow === -1) tipRow = row;
          if (row <= tipRow + 1) {
            tipSum += (2 * (col + 0.5)) / cols - 1;
            tipCount++;
          }
        }
        const rCh = rgba[k],
          gCh = rgba[k + 1],
          bCh = rgba[k + 2],
          aCh = rgba[k + 3];
        const lum = rCh * 0.29 + gCh * 0.42 + bCh * 0.29;
        // Identify genuine snow pads sitting on the pine boughs (bright cool-white pixels).
        if (aCh >= 130 && lum >= 108 && bCh >= rCh - 8 && row > 2 && row < rows - 3) {
          rawPockets.push({
            x: (2 * (col + 0.5)) / cols - 1,
            y: 1 - (row + 0.5) / rows,
            weight: 0.55 + 0.45 * clamp((lum - 108) / 95),
            readyAt: 0,
          });
        }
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
    if (tipCount) {
      tipU = tipSum / tipCount;
      tipV = 1 - (tipRow + 0.65) / rows;
    }
    const maxPockets = mobile ? 200 : 300;
    const stride = Math.max(1, Math.floor(rawPockets.length / maxPockets));
    for (let i = 0; i < rawPockets.length; i += stride) {
      snowPockets.push(rawPockets[i]);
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
          sway: 0,
          swayVel: 0,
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
    height = Math.min(h * 0.895, w * 1.08);
    radius =
      (height * (texture.naturalWidth / texture.naturalHeight || 0.83)) / 2;
    cx = w * 0.5;
    foot = h * 0.985;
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
  function createSnowSprites() {
    const makeDisc = (size, stops) => {
      const sprite = document.createElement("canvas");
      sprite.width = sprite.height = size;
      const c = sprite.getContext("2d");
      const mid = size / 2;
      const g = c.createRadialGradient(mid, mid, 0, mid, mid, mid);
      for (const [at, col] of stops) g.addColorStop(at, col);
      c.fillStyle = g;
      c.fillRect(0, 0, size, size);
      return sprite;
    };
    snowCool = makeDisc(32, [
      [0, "rgba(246, 250, 255, 0.96)"],
      [0.34, "rgba(222, 235, 253, 0.78)"],
      [0.68, "rgba(188, 210, 242, 0.24)"],
      [1, "rgba(176, 202, 238, 0)"],
    ]);
    snowWarm = makeDisc(32, [
      [0, "rgba(255, 248, 230, 0.95)"],
      [0.36, "rgba(248, 224, 182, 0.76)"],
      [0.7, "rgba(226, 186, 126, 0.22)"],
      [1, "rgba(218, 174, 110, 0)"],
    ]);
    snowMist = makeDisc(64, [
      [0, "rgba(232, 242, 255, 0.36)"],
      [0.42, "rgba(210, 226, 250, 0.16)"],
      [0.78, "rgba(190, 212, 244, 0.04)"],
      [1, "rgba(180, 205, 240, 0)"],
    ]);
    // Irregular multi-lobed soft snow cluster so tumbling clumps don't look like circles.
    snowClump = document.createElement("canvas");
    snowClump.width = snowClump.height = 36;
    const c = snowClump.getContext("2d");
    for (const [ox, oy, r, a] of [
      [15, 16, 10, 0.92],
      [21, 19, 8.5, 0.84],
      [17, 22, 7.5, 0.74],
      [20, 13, 6.5, 0.68],
    ]) {
      const g = c.createRadialGradient(ox, oy, 0, ox, oy, r);
      g.addColorStop(0, "rgba(242, 247, 255, " + a + ")");
      g.addColorStop(0.55, "rgba(208, 224, 248, " + (a * 0.62).toFixed(2) + ")");
      g.addColorStop(1, "rgba(182, 204, 238, 0)");
      c.fillStyle = g;
      c.beginPath();
      c.arc(ox, oy, r, 0, TAU);
      c.fill();
    }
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
    if (warmth > 0.005) {
      // Warm amber snow-bounce light pooling under the lower boughs as nights light up.
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      const glowW = Math.min(
        radius * (0.98 + 0.34 * warmth),
        Math.max(1, cx - 4),
        Math.max(1, w - cx - 4),
      );
      const glowH = Math.min(height * (0.052 + 0.024 * warmth), Math.max(1, h - foot + height * 0.02));
      ctx.translate(cx, foot - height * 0.014);
      ctx.scale(Math.max(1, glowW), Math.max(1, glowH));
      g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, "rgba(255, 206, 124, " + (0.26 * warmth).toFixed(3) + ")");
      g.addColorStop(0.42, "rgba(235, 160, 74, " + (0.13 * warmth).toFixed(3) + ")");
      g.addColorStop(1, "rgba(220, 136, 48, 0)");
      ctx.globalAlpha = visibility;
      ctx.fillStyle = g;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }
  }
  function warmCanopy(visibility) {
    if (visibility < 0.01 || warmth < 0.005) return;
    const finalPhase = time - finaleAt;
    const finale = finalPhase >= 0 && finalPhase < 6.3;
    const sweep = clamp((finalPhase - 2.75) / 2.7) * 7;
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    for (let n = 0; n < 7; n++) {
      if (!lit.has(n)) continue;
      let fill = 1;
      if (current === n && time - chaseAt < 2.1 && !finale)
        fill = clamp((time - chaseAt) / 1.9);
      if (finale && n === 6) fill = clamp(sweep - n);
      if (fill < 0.02) continue;
      const u = (n + 0.5) / 7;
      const bandY = foot - height * (0.115 + 0.8 * u);
      const bandRx = Math.max(12, radius * 0.88 * Math.pow(1 - (0.115 + 0.8 * u), 0.78));
      const bandRy = Math.max(10, height * 0.115);
      const pulse = reduced ? 1 : 0.93 + 0.07 * Math.sin(time * 1.2 + n * 1.1);
      ctx.save();
      ctx.translate(cx, bandY);
      ctx.scale(bandRx, bandRy);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      const strength = (n === current ? 0.135 : 0.098) * fill * pulse;
      g.addColorStop(0, "rgba(255, 206, 128, " + strength.toFixed(3) + ")");
      g.addColorStop(0.55, "rgba(232, 158, 76, " + (strength * 0.42).toFixed(3) + ")");
      g.addColorStop(1, "rgba(220, 136, 48, 0)");
      ctx.globalAlpha = visibility;
      ctx.fillStyle = g;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }
    ctx.restore();
  }
  function spawnEmbers(n, finale) {
    if (reduced || !w) return;
    const now = performance.now() / 1000;
    const count = mobile ? 16 : 26;
    for (let i = 0; i < count; i++) {
      const t = (i + Math.random()) / count;
      const [x, y] = ribbonPoint(n, t);
      embers.push({
        x: x + (Math.random() - 0.5) * 14,
        y: y + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * 14,
        vy: -(16 + Math.random() * 26),
        size: 0.9 + Math.random() * 1.6,
        born: now + (finale ? 2.75 + ((n + t) / 7) * 2.55 : t * 1.7),
        life: 1.55 + Math.random() * 1.25,
        phase: Math.random() * TAU,
        bright: Math.random() < 0.45,
      });
    }
    if (finale) {
      const crownCount = mobile ? 14 : 22;
      const sx = cx + tipU * radius;
      const sy = foot - height * tipV - Math.max(8, height * 0.036) * 0.24;
      for (let i = 0; i < crownCount; i++) {
        const a = (i / crownCount) * TAU + Math.random() * 0.35;
        const speed = 14 + Math.random() * 34;
        embers.push({
          x: sx,
          y: sy,
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed * 0.72 - 10,
          size: 1.0 + Math.random() * 1.5,
          born: now + 5.36 + Math.random() * 0.16,
          life: 1.4 + Math.random() * 1.1,
          phase: Math.random() * TAU,
          bright: true,
        });
      }
    }
    if (embers.length > 160) embers.splice(0, embers.length - 160);
  }
  function stepEmbers(dt, visibility) {
    if (!embers.length || visibility < 0.01) return;
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    for (let i = embers.length - 1; i >= 0; i--) {
      const e = embers[i];
      const age = time - e.born;
      if (age < 0) continue;
      if (age >= e.life) {
        embers.splice(i, 1);
        continue;
      }
      const p = age / e.life;
      e.x += (e.vx + Math.sin(time * 3.1 + e.phase) * 11) * dt;
      e.y += e.vy * dt;
      e.vy *= Math.exp(-0.55 * dt);
      e.vx *= Math.exp(-0.9 * dt);
      const fade = Math.min(1, p * 5.5) * Math.pow(1 - p, 1.35);
      const twinkle = 0.72 + 0.28 * Math.sin(time * 9 + e.phase);
      const alpha = visibility * fade * twinkle;
      if (alpha < 0.01) continue;
      const sz = e.size * Math.max(0.85, height / 620) * (1 - 0.35 * p);
      ctx.globalAlpha = alpha * (e.bright ? 0.95 : 0.78);
      if (e.bright) {
        ctx.drawImage(halo, e.x - sz * 4.5, e.y - sz * 4.5, sz * 9, sz * 9);
      }
      ctx.fillStyle = e.bright ? "#fff4cc" : "#f5c574";
      ctx.beginPath();
      ctx.arc(e.x, e.y, sz, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }
  function onTree(x, y) {
    const rel = (foot - y) / height;
    return (
      rel >= -0.03 &&
      rel <= 1.04 &&
      Math.abs(x - cx) <= Math.max(16, (1 - rel) * radius * 1.13)
    );
  }
  function brushTree(x, y, vx, vy, activeDrag = false) {
    if (reduced || !w || spread > 0.15 || document.documentElement.dataset.intro) return;
    if (!onTree(x, y)) return;
    const speed = Math.hypot(vx, vy);
    if (!activeDrag && speed < 8.5) return;
    const energy = activeDrag
      ? clamp(speed / 16) * 0.85 + 0.35
      : clamp((speed - 7) / 26) * 0.42 + 0.14;
    const pushX = Math.max(-24, Math.min(24, vx));

    // Locate real snow-covered bough pockets near the brush instead of spraying from cursor air.
    const pocketReach = Math.max(28, radius * (activeDrag ? 0.21 : 0.15));
    const hits = [];
    for (const pk of snowPockets) {
      if (pk.readyAt > time) continue;
      const px = cx + pk.x * radius;
      const py = foot - pk.y * height;
      const d = Math.hypot(px - x, py - y);
      if (d <= pocketReach) hits.push({ pk, px, py, d });
    }
    hits.sort((a, b) => a.d - b.d);
    const maxHits = activeDrag ? 3 : 2;
    const chosen = hits.slice(0, maxHits);
    const scaleH = Math.max(0.75, height / 620);

    for (let hIdx = 0; hIdx < chosen.length; hIdx++) {
      const { pk, px, py } = chosen[hIdx];
      pk.readyAt = time + (activeDrag ? 1.45 : 2.15) + Math.random() * 1.15;
      const groundY = foot - height * (0.008 + Math.random() * 0.038);
      const band = Math.min(6, Math.max(0, Math.floor(((pk.y - 0.1) / 0.84) * 7)));
      const nearLit = lit.has(band) || (band > 0 && lit.has(band - 1));

      // 1. Subtle cold-air powder mist puff dislodged right at the snowy bough edge.
      if (hIdx === 0 && (activeDrag || energy > 0.32)) {
        flurry.push({
          kind: "mist",
          x: px + (Math.random() - 0.5) * 6,
          y: py + 2 + Math.random() * 4,
          vx: pushX * 0.22 + (Math.random() - 0.5) * 8,
          vy: 10 + Math.random() * 12,
          vt: 22 + Math.random() * 12,
          drag: 2.2,
          size: (9 + Math.random() * 7) * scaleH * pk.weight,
          grow: (18 + Math.random() * 14) * scaleH,
          alpha: (0.2 + 0.16 * energy) * pk.weight,
          born: time,
          life: 0.72 + Math.random() * 0.42,
          phase: Math.random() * TAU,
          groundY,
        });
      }

      // 2. Small irregular tumbling snow clumps (heavier, faster terminal fall).
      const clumpCount = activeDrag && pk.weight > 0.68 ? (Math.random() < 0.65 ? 2 : 1) : (Math.random() < 0.45 ? 1 : 0);
      for (let i = 0; i < clumpCount; i++) {
        flurry.push({
          kind: "clump",
          x: px + (Math.random() - 0.5) * 10,
          y: py + (Math.random() - 0.3) * 6,
          vx: pushX * (0.16 + Math.random() * 0.16) + (Math.random() - 0.5) * 14,
          vy: 6 + Math.random() * 16 + Math.max(0, vy * 0.1),
          vt: (125 + Math.random() * 58) * scaleH,
          drag: 1.35 + Math.random() * 0.5,
          size: (2.6 + Math.random() * 2.1) * scaleH * pk.weight,
          rot: Math.random() * TAU,
          rotSpeed: (Math.random() - 0.5) * 5.2,
          born: time + Math.random() * 0.055,
          life: 2.8 + Math.random() * 1.4,
          phase: Math.random() * TAU,
          groundY,
          landedAt: -1,
        });
      }

      // 3. Staggered cascading powder flakes drifting slowly with air drag & flutter.
      const flakeCount = Math.round((activeDrag ? 4 : 2) * (0.7 + 0.5 * pk.weight));
      for (let i = 0; i < flakeCount; i++) {
        const heavy = Math.random() < 0.35;
        flurry.push({
          kind: "flake",
          x: px + (Math.random() - 0.5) * 16,
          y: py + (Math.random() - 0.25) * 10,
          vx: pushX * (0.12 + Math.random() * 0.18) + (Math.random() - 0.5) * 16,
          vy: 3 + Math.random() * 12,
          vt: (heavy ? 58 + Math.random() * 34 : 24 + Math.random() * 26) * scaleH,
          drag: heavy ? 1.8 : 2.8 + Math.random() * 0.9,
          swayAmp: heavy ? 7 + Math.random() * 6 : 12 + Math.random() * 11,
          swayFreq: 2.1 + Math.random() * 2.2,
          size: (heavy ? 1.7 + Math.random() * 1.15 : 0.95 + Math.random() * 0.95) * scaleH,
          alpha: 0.56 + Math.random() * 0.34,
          born: time + 0.02 + Math.random() * 0.22,
          life: (heavy ? 2.4 : 3.1) + Math.random() * 1.6,
          phase: Math.random() * TAU,
          groundY,
          landedAt: -1,
        });
      }

      // 4. Rare frost-crystal glint only when brushing a lit branch (no fairy-wand spam).
      if (nearLit && Math.random() < (activeDrag ? 0.22 : 0.1)) {
        flurry.push({
          kind: "glint",
          x: px + (Math.random() - 0.5) * 14,
          y: py + (Math.random() - 0.5) * 8,
          vx: pushX * 0.1 + (Math.random() - 0.5) * 8,
          vy: 8 + Math.random() * 14,
          vt: 22 * scaleH,
          drag: 2.4,
          size: (1.1 + Math.random() * 0.8) * scaleH,
          born: time + Math.random() * 0.1,
          life: 0.75 + Math.random() * 0.55,
          phase: Math.random() * TAU,
          groundY,
        });
      }
    }
    const cap = mobile ? 140 : 210;
    if (flurry.length > cap) flurry.splice(0, flurry.length - cap);

    // Nudge nearby glass ornaments and hanging photo frames into a gentle pendulum sway.
    const reach = Math.max(54, radius * 0.42);
    const impulse = Math.max(-1, Math.min(1, vx / 18)) * (activeDrag ? 1 : 0.45);
    if (Math.abs(impulse) > 0.04) {
      for (const p of ornaments) {
        const [ox, oy] = project(p);
        const dist = Math.hypot(ox - x, oy - y);
        if (dist < reach) {
          const falloff = 1 - dist / reach;
          p.swayVel = Math.max(-3.6, Math.min(3.6, p.swayVel - impulse * falloff * 1.85));
        }
      }
      const frameReach = Math.max(76, radius * 0.54);
      for (const slot of photoSlots.values()) {
        const [fx, fy] = project(slot);
        const dist = Math.hypot(fx - x, fy - y);
        if (dist < frameReach) {
          const falloff = 1 - dist / frameReach;
          slot.swayVel = Math.max(-2.2, Math.min(2.2, (slot.swayVel || 0) - impulse * falloff * 1.1));
        }
      }
    }
  }
  function stepSway(dt) {
    if (reduced) return;
    const step = Math.min(dt, 0.05);
    for (const p of ornaments) {
      if (Math.abs(p.sway) < 0.0005 && Math.abs(p.swayVel) < 0.0005) {
        p.sway = 0;
        p.swayVel = 0;
        continue;
      }
      p.swayVel += (-26 * p.sway - 3.9 * p.swayVel) * step;
      p.sway = Math.max(-0.48, Math.min(0.48, p.sway + p.swayVel * step));
    }
    for (const slot of photoSlots.values()) {
      const s = slot.sway || 0;
      const v = slot.swayVel || 0;
      if (Math.abs(s) < 0.0005 && Math.abs(v) < 0.0005) {
        slot.sway = 0;
        slot.swayVel = 0;
        continue;
      }
      slot.swayVel = v + (-18 * s - 3.3 * v) * step;
      slot.sway = Math.max(-0.28, Math.min(0.28, s + slot.swayVel * step));
    }
  }
  function stepFlurry(dt, visibility) {
    if (!flurry.length || visibility < 0.01) return;
    const step = Math.min(dt, 0.05);
    ctx.save();
    for (let i = flurry.length - 1; i >= 0; i--) {
      const f = flurry[i];
      const age = time - f.born;
      if (age < 0) continue;
      if (age >= f.life) {
        flurry.splice(i, 1);
        continue;
      }
      const p = age / f.life;
      if (f.kind === "mist") {
        f.vx *= Math.exp(-f.drag * step);
        f.vy += (f.vt - f.vy) * (1 - Math.exp(-f.drag * step));
        f.x += f.vx * step;
        f.y += f.vy * step;
        const r = f.size + f.grow * Math.pow(p, 0.72);
        const alpha = visibility * f.alpha * Math.min(1, p * 6) * Math.pow(1 - p, 1.7);
        if (alpha > 0.004) {
          ctx.globalAlpha = alpha;
          ctx.drawImage(snowMist, f.x - r, f.y - r, r * 2, r * 2);
        }
        continue;
      }
      if (f.kind === "glint") {
        f.vx *= Math.exp(-f.drag * step);
        f.vy += (f.vt - f.vy) * (1 - Math.exp(-f.drag * step));
        f.x += (f.vx + Math.sin(time * 5 + f.phase) * 5) * step;
        f.y += f.vy * step;
        const twinkle = Math.pow(0.5 + 0.5 * Math.sin(time * 13 + f.phase), 2);
        const alpha = visibility * Math.min(1, p * 7) * Math.pow(1 - p, 1.4) * twinkle * 0.85;
        if (alpha > 0.01) {
          ctx.globalAlpha = alpha;
          const r = f.size * 3.8;
          ctx.drawImage(halo, f.x - r, f.y - r, r * 2, r * 2);
        }
        continue;
      }

      // Clumps and powder flakes share aerodynamic terminal-velocity fall & soft ground settling.
      let settleFade = 1;
      if (f.landedAt >= 0) {
        const settled = (time - f.landedAt) / 0.32;
        if (settled >= 1) {
          flurry.splice(i, 1);
          continue;
        }
        settleFade = 1 - settled;
      } else {
        f.vx *= Math.exp(-f.drag * step);
        f.vy += (f.vt - f.vy) * (1 - Math.exp(-f.drag * step));
        const flutter = f.kind === "flake"
          ? Math.sin(time * f.swayFreq + f.phase) * f.swayAmp +
            Math.cos(time * (f.swayFreq * 0.53) + f.phase * 1.7) * (f.swayAmp * 0.35)
          : Math.sin(time * 2.8 + f.phase) * 4.5;
        f.x += (f.vx + flutter) * step;
        f.y += f.vy * step;
        if (f.kind === "clump") f.rot += f.rotSpeed * step;
        if (f.y >= f.groundY) {
          f.y = f.groundY;
          f.landedAt = time;
        }
      }

      // Catch warm bulb illumination dynamically when passing through a lit tier.
      const rel = clamp((foot - f.y) / height);
      const band = Math.min(6, Math.max(0, Math.floor(((rel - 0.1) / 0.84) * 7)));
      const warmTint = lit.has(band) && Math.abs(f.x - cx) < (1 - rel * 0.85) * radius * 1.05 ? 0.52 : 0;
      const lifeFade = Math.min(1, age * 9) * Math.pow(1 - p, f.kind === "clump" ? 0.7 : 1.15);
      const alpha = visibility * lifeFade * settleFade * (f.kind === "clump" ? 0.86 : f.alpha);
      if (alpha < 0.008) continue;

      if (f.kind === "clump") {
        const r = f.size * (f.landedAt >= 0 ? 1 + (1 - settleFade) * 0.25 : 1);
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(f.rot);
        ctx.globalAlpha = alpha;
        ctx.drawImage(snowClump, -r * 1.5, -r * 1.5, r * 3, r * 3);
        if (warmTint) {
          ctx.globalAlpha = alpha * warmTint * 0.55;
          ctx.drawImage(snowWarm, -r * 1.35, -r * 1.35, r * 2.7, r * 2.7);
        }
        ctx.restore();
      } else {
        const r = f.size * 2.15;
        ctx.globalAlpha = alpha * (1 - warmTint * 0.45);
        ctx.drawImage(snowCool, f.x - r, f.y - r, r * 2, r * 2);
        if (warmTint) {
          ctx.globalAlpha = alpha * warmTint;
          ctx.drawImage(snowWarm, f.x - r, f.y - r, r * 2, r * 2);
        }
      }
    }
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
      const swing = amount < 0.15 ? p.sway || 0 : 0;
      const hookY = y - r * 2.55;
      if (Math.abs(swing) > 0.002) {
        ctx.save();
        ctx.translate(x, hookY);
        ctx.rotate(swing);
        ctx.translate(-x, -hookY);
      }
      ctx.globalAlpha = arrive;
      ctx.strokeStyle = "#d0aa6b";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(x, hookY);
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
      if (Math.abs(swing) > 0.002) ctx.restore();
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
  function drawBonusCharms(visibility) {
    const target = bonusCharms ? 1 : 0;
    bonusCharmAlpha = reduced ? target : damp(bonusCharmAlpha, target, 3.2, 0.032);
    const alpha = visibility * bonusCharmAlpha;
    if (alpha < 0.01) return;
    // Three signature luminous crystal charms unlocked on Night 5 (Warm Snow)
    const charms = [
      { u: -0.27, v: 0.61, kind: "flake", phase: 0.4 },
      { u: 0.31, v: 0.44, kind: "moon", phase: 2.2 },
      { u: -0.34, v: 0.31, kind: "drop", phase: 4.1 },
    ];
    ctx.save();
    for (const c of charms) {
      const bx = cx + c.u * radius;
      const by = foot - c.v * height;
      const sway = reduced ? 0 : Math.sin(time * 1.45 + c.phase) * 0.085;
      const pulse = reduced ? 1 : 0.84 + 0.16 * Math.sin(time * 2.5 + c.phase);
      const sz = Math.max(7.5, height * 0.022);
      const cord = sz * 1.25;

      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(sway);

      // Fine gold silk thread
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = "#f4d799";
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, cord);
      ctx.stroke();

      ctx.translate(0, cord + sz * 0.7);

      // Soft starlight bloom behind charm
      ctx.globalCompositeOperation = "screen";
      const gr = sz * 2.8;
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, gr);
      if (c.kind === "flake") {
        g.addColorStop(0, "rgba(232, 246, 255, 0.82)");
        g.addColorStop(0.45, "rgba(154, 210, 255, 0.28)");
        g.addColorStop(1, "rgba(120, 180, 255, 0)");
      } else {
        g.addColorStop(0, "rgba(255, 244, 206, 0.86)");
        g.addColorStop(0.45, "rgba(255, 204, 114, 0.32)");
        g.addColorStop(1, "rgba(240, 165, 70, 0)");
      }
      ctx.globalAlpha = alpha * pulse * 0.9;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, gr, 0, TAU);
      ctx.fill();

      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = alpha * 0.96;

      if (c.kind === "flake") {
        // Faceted ice-crystal snowflake charm
        ctx.strokeStyle = "#e8f6ff";
        ctx.lineWidth = Math.max(1.15, sz * 0.14);
        ctx.lineCap = "round";
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3;
          const x2 = Math.cos(a) * sz;
          const y2 = Math.sin(a) * sz;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(x2, y2);
          ctx.stroke();
          // Tiny crystalline side spurs
          const mx = Math.cos(a) * sz * 0.56;
          const my = Math.sin(a) * sz * 0.56;
          for (const side of [-1, 1]) {
            const sa = a + side * 0.62;
            ctx.beginPath();
            ctx.moveTo(mx, my);
            ctx.lineTo(mx + Math.cos(sa) * sz * 0.34, my + Math.sin(sa) * sz * 0.34);
            ctx.stroke();
          }
        }
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(0, 0, sz * 0.22, 0, TAU);
        ctx.fill();
      } else if (c.kind === "moon") {
        // Sculpted golden crescent moon with dangling tiny star
        const mg = ctx.createLinearGradient(-sz, -sz, sz, sz);
        mg.addColorStop(0, "#fff8d8");
        mg.addColorStop(0.55, "#f5cc78");
        mg.addColorStop(1, "#c88734");
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.arc(0, 0, sz * 0.92, 0.45, Math.PI * 1.65, false);
        ctx.arc(sz * 0.34, -sz * 0.12, sz * 0.72, Math.PI * 1.52, 0.55, true);
        ctx.closePath();
        ctx.fill();
        // Tiny hanging 4-point star inside crescent curve
        ctx.fillStyle = "#fffdf2";
        const sx = sz * 0.22, sy = sz * 0.05, sr = sz * 0.26;
        ctx.beginPath();
        ctx.moveTo(sx, sy - sr);
        ctx.lineTo(sx + sr * 0.32, sy - sr * 0.32);
        ctx.lineTo(sx + sr, sy);
        ctx.lineTo(sx + sr * 0.32, sy + sr * 0.32);
        ctx.lineTo(sx, sy + sr);
        ctx.lineTo(sx - sr * 0.32, sy + sr * 0.32);
        ctx.lineTo(sx - sr, sy);
        ctx.lineTo(sx - sr * 0.32, sy - sr * 0.32);
        ctx.closePath();
        ctx.fill();
      } else {
        // Faceted warm amber-gold crystal teardrop prism
        const dg = ctx.createLinearGradient(-sz * 0.6, -sz, sz * 0.7, sz);
        dg.addColorStop(0, "#fff9de");
        dg.addColorStop(0.42, "#ffd98c");
        dg.addColorStop(0.85, "#da9444");
        dg.addColorStop(1, "#995c22");
        ctx.fillStyle = dg;
        ctx.beginPath();
        ctx.moveTo(0, -sz * 1.08);
        ctx.lineTo(sz * 0.62, -sz * 0.1);
        ctx.lineTo(0, sz * 1.05);
        ctx.lineTo(-sz * 0.62, -sz * 0.1);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "rgba(255, 252, 236, 0.78)";
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        ctx.moveTo(0, -sz * 1.02);
        ctx.lineTo(0, sz * 0.98);
        ctx.moveTo(-sz * 0.54, -sz * 0.1);
        ctx.lineTo(sz * 0.54, -sz * 0.1);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }
  function star(alpha) {
    if (alpha < 0.01) return;
    const x = cx + tipU * radius;
    const tipY = foot - height * tipV;
    const baseSize = Math.max(8, height * 0.036);
    const scale = 0.78 + 0.22 * alpha;
    const size = baseSize * scale;
    const y = tipY - size * 0.24;
    const pulse = reduced ? 1 : 0.9 + 0.1 * Math.sin(time * 1.55);
    const shimmer = reduced ? 1 : 0.84 + 0.16 * Math.sin(time * 2.4 + 0.9);
    ctx.save();
    ctx.translate(x, y);

    // Wide warm atmospheric beacon glow (bounded so it never clips against canvas top)
    const headroom = Math.max(size * 1.5, y - 2);
    const bloomR = Math.min(size * 3.6 * (0.94 + 0.06 * pulse), headroom);
    const bloom = ctx.createRadialGradient(0, 0, 0, 0, 0, bloomR);
    bloom.addColorStop(0, "rgba(255, 250, 224, 0.76)");
    bloom.addColorStop(0.24, "rgba(255, 214, 134, 0.42)");
    bloom.addColorStop(0.58, "rgba(236, 165, 76, 0.12)");
    bloom.addColorStop(0.86, "rgba(220, 140, 48, 0.02)");
    bloom.addColorStop(1, "rgba(220, 140, 48, 0)");
    ctx.globalAlpha = alpha * pulse;
    ctx.fillStyle = bloom;
    ctx.beginPath();
    ctx.arc(0, 0, bloomR, 0, TAU);
    ctx.fill();

    // Whisper-thin golden beacon ripple ring expanding on Night 7 ignition
    if (!reduced && finaleAt > 0) {
      const rippleAge = time - finaleAt - 5.36;
      const maxRing = Math.min(size * 5.0, Math.max(size * 1.9, y - 3));
      for (const [delay, scaleMul, strength] of [
        [0, 1, 0.65],
        [0.26, 0.82, 0.42],
      ]) {
        const t = (rippleAge - delay) / 1.95;
        if (t > 0 && t < 1) {
          const expand = 1 - Math.pow(1 - t, 2.4);
          const ringR = size * 0.55 + (maxRing * scaleMul - size * 0.55) * expand;
          ctx.globalAlpha = alpha * strength * Math.pow(1 - t, 1.65);
          ctx.strokeStyle = "#ffe8b4";
          ctx.lineWidth = Math.max(0.45, 1.55 * (1 - t * 0.72));
          ctx.beginPath();
          ctx.arc(0, 0, ringR, 0, TAU);
          ctx.stroke();
        }
      }
    }

    // Subtle brass finial stem seating the star onto the fir leader tip
    ctx.globalAlpha = alpha * 0.92;
    const stemTop = size * 0.45;
    const stemBottom = tipY - y + size * 0.22;
    const stemGrad = ctx.createLinearGradient(-size * 0.12, stemTop, size * 0.12, stemTop);
    stemGrad.addColorStop(0, "#f5d48c");
    stemGrad.addColorStop(0.55, "#b77c34");
    stemGrad.addColorStop(1, "#6b4016");
    ctx.fillStyle = stemGrad;
    ctx.beginPath();
    ctx.moveTo(-size * 0.09, stemTop);
    ctx.lineTo(size * 0.09, stemTop);
    ctx.lineTo(size * 0.045, stemBottom);
    ctx.lineTo(-size * 0.045, stemBottom);
    ctx.closePath();
    ctx.fill();

    // Optical starburst lens spikes (vertical/horizontal + gentle diagonals)
    const drawRay = (angle, len, thick, strength) => {
      ctx.save();
      ctx.rotate(angle);
      const grad = ctx.createLinearGradient(0, 0, len, 0);
      grad.addColorStop(0, "rgba(255, 252, 234, 0.92)");
      grad.addColorStop(0.28, "rgba(255, 224, 152, 0.45)");
      grad.addColorStop(1, "rgba(255, 200, 110, 0)");
      ctx.globalAlpha = alpha * strength;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, -thick);
      ctx.quadraticCurveTo(len * 0.35, -thick * 0.22, len, 0);
      ctx.quadraticCurveTo(len * 0.35, thick * 0.22, 0, thick);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    const vLen = Math.min(size * 2.55 * shimmer, Math.max(size * 1.5, y - 3));
    const hLen = size * 2.15 * shimmer;
    drawRay(-Math.PI / 2, vLen, size * 0.075, 0.72);
    drawRay(Math.PI / 2, Math.min(size * 2.15 * shimmer, vLen * 0.92), size * 0.07, 0.58);
    drawRay(0, hLen, size * 0.068, 0.68);
    drawRay(Math.PI, hLen, size * 0.068, 0.68);
    for (let d = 0; d < 4; d++) {
      drawRay(Math.PI / 4 + (d * Math.PI) / 2, size * 1.18 * pulse, size * 0.045, 0.36);
    }

    // Sculpted 8-point faceted metallic Bethlehem / Beacon Star
    // Angles clockwise from top; alternating long cardinal & shorter diagonal tips
    const tips = [
      { a: -Math.PI / 2, r: size * 1.38 },
      { a: -Math.PI / 4, r: size * 0.58 },
      { a: 0, r: size * 1.04 },
      { a: Math.PI / 4, r: size * 0.56 },
      { a: Math.PI / 2, r: size * 1.12 },
      { a: (3 * Math.PI) / 4, r: size * 0.56 },
      { a: Math.PI, r: size * 1.04 },
      { a: (-3 * Math.PI) / 4, r: size * 0.58 },
    ];
    const innerR = size * 0.21;
    ctx.globalAlpha = alpha;
    for (let i = 0; i < tips.length; i++) {
      const tip = tips[i];
      const prevA = tip.a - Math.PI / 8;
      const nextA = tip.a + Math.PI / 8;
      const tx = Math.cos(tip.a) * tip.r;
      const ty = Math.sin(tip.a) * tip.r;
      const px = Math.cos(prevA) * innerR;
      const py = Math.sin(prevA) * innerR;
      const nx = Math.cos(nextA) * innerR;
      const ny = Math.sin(nextA) * innerR;
      const isCardinal = i % 2 === 0;

      // Lit bevel facet (catches upper-left light)
      const litGrad = ctx.createLinearGradient(0, 0, tx, ty);
      litGrad.addColorStop(0, "#fffdf2");
      litGrad.addColorStop(0.45, isCardinal ? "#fae09e" : "#efd089");
      litGrad.addColorStop(1, isCardinal ? "#dfad57" : "#c7913e");
      ctx.fillStyle = litGrad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(px, py);
      ctx.lineTo(tx, ty);
      ctx.closePath();
      ctx.fill();

      // Shaded bevel facet (warm burnished bronze for 3D depth)
      const shadeGrad = ctx.createLinearGradient(0, 0, tx, ty);
      shadeGrad.addColorStop(0, "#f3cf80");
      shadeGrad.addColorStop(0.5, isCardinal ? "#c28436" : "#a96e2a");
      shadeGrad.addColorStop(1, isCardinal ? "#7b4c1b" : "#673d15");
      ctx.fillStyle = shadeGrad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(tx, ty);
      ctx.lineTo(nx, ny);
      ctx.closePath();
      ctx.fill();

      // Crisp specular center ridge
      ctx.strokeStyle = isCardinal ? "rgba(255, 252, 232, 0.72)" : "rgba(255, 244, 210, 0.45)";
      ctx.lineWidth = Math.max(0.6, size * 0.032);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(tx * 0.94, ty * 0.94);
      ctx.stroke();
    }

    // Incandescent jewel core at the center of the beacon star
    const coreR = size * 0.42;
    const core = ctx.createRadialGradient(0, 0, 0, 0, 0, coreR);
    core.addColorStop(0, "rgba(255, 255, 248, 0.98)");
    core.addColorStop(0.32, "rgba(255, 240, 188, 0.78)");
    core.addColorStop(1, "rgba(255, 212, 128, 0)");
    ctx.globalAlpha = alpha;
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(0, 0, coreR, 0, TAU);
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
    const dt = (ms - lastFrame) / 1000;
    lastFrame = ms;
    time = ms / 1000;
    intro = reduced ? 1 : clamp((time - start) / 2.65);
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
    warmth = reduced ? lit.size / 7 : damp(warmth, lit.size / 7, 3.1, dt);
    stepSway(dt);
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
    warmCanopy(visibility);
    drawWires(true, visibility);
    dressBranches();
    drawBonusCharms(visibility);
    goldDust();
    stepEmbers(dt, visibility);
    stepFlurry(dt, visibility);
    starAlpha = lit.has(6) ? 1 : 0;
    if (finaleAt > 0 && time - finaleAt < 6.2)
      starAlpha = ease((time - finaleAt - 5.36) / 0.56);
    star(starAlpha * visibility);
    if (!formed && intro >= 0.82 && particles.length) {
      formed = true;
      window.dispatchEvent(new Event("beacon-tree-formed"));
    }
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
          Math.sin(time * 2.4 + slot.phase) * amount * 0.22 +
          (slot.sway || 0));
    return { x, y, angle };
  }
  function ignite(n, finale) {
    current = n;
    lit.add(n);
    if (n === 4) bonusCharms = true;
    chaseAt = performance.now() / 1000;
    if (finale) {
      finaleAt = chaseAt;
      scatterAt = -100;
    }
    spawnEmbers(n, finale);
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
    createSnowSprites();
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
    let pointerDown = false,
      hasLast = false,
      dragDist = 0,
      suppressClick = false,
      lastX = 0,
      lastY = 0,
      lastBrushAt = 0;
    const canvasPoint = (e) => {
      const box = canvas.getBoundingClientRect();
      return [e.clientX - box.left, e.clientY - box.top];
    };
    canvas.addEventListener("pointerdown", (e) => {
      pointerDown = true;
      hasLast = true;
      dragDist = 0;
      suppressClick = false;
      [lastX, lastY] = canvasPoint(e);
    });
    canvas.addEventListener("pointermove", (e) => {
      const [x, y] = canvasPoint(e);
      if (!hasLast) {
        lastX = x;
        lastY = y;
        hasLast = true;
        return;
      }
      const dx = x - lastX,
        dy = y - lastY;
      const dist = Math.hypot(dx, dy);
      if (pointerDown) {
        dragDist += dist;
        if (dragDist > 14) suppressClick = true;
      }
      if (e.pointerType !== "mouse" && !pointerDown) return;
      const now = performance.now();
      const minDist = pointerDown ? 7 : 10;
      const minInterval = pointerDown ? 36 : 48;
      if (dist >= minDist && now - lastBrushAt >= minInterval) {
        brushTree(x, y, dx, dy, pointerDown);
        lastBrushAt = now;
        lastX = x;
        lastY = y;
      }
    });
    const endPointer = () => {
      pointerDown = false;
    };
    canvas.addEventListener("pointerup", endPointer);
    canvas.addEventListener("pointercancel", () => {
      pointerDown = false;
      hasLast = false;
    });
    canvas.addEventListener("pointerleave", () => {
      pointerDown = false;
      hasLast = false;
    });
    canvas.addEventListener("click", (e) => {
      if (suppressClick) {
        suppressClick = false;
        return;
      }
      const [x, y] = canvasPoint(e);
      if (onTree(x, y)) scatter();
    });
    frame = requestAnimationFrame(animate);
  }
  window.beaconTree = {
    init,
    get formed() { return formed; },
    center() { return { x: cx, y: foot - height / 2 }; },
    metrics() {
      return {
        cx,
        foot,
        height,
        radius,
        w,
        h,
        tipX: cx + tipU * radius,
        tipY: foot - height * tipV,
        spread,
      };
    },
    onTree(x, y) {
      return onTree(x, y);
    },
    brushAt(x, y, vx = 0, vy = 0) {
      brushTree(x, y, vx, vy, true);
    },
    setBonusCharms(enabled) {
      bonusCharms = Boolean(enabled);
    },
    anchor,
    scatter,
    setLetters,
    ignite,
    setLit(days) {
      lit = new Set(days);
      bonusCharms = lit.has(4);
      if (!lit.size) {
        current = -1;
        chaseAt = -100;
        finaleAt = -100;
        embers.length = 0;
      }
    },
  };
})();
