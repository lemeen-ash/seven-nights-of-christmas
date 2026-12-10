(() => {
  "use strict";
  const TAU = Math.PI * 2;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
  const rand = (a, b) => a + Math.random() * (b - a);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  let world, canvas, ctx, scene, footer, daysNav;
  let sprGold, sprIce, sprAmber, sprMist;
  let w = 0,
    h = 0,
    ratio = 1,
    mobile = false;
  let meadowTop = 0,
    meadowBottom = 0,
    treeX = 0,
    treeFootY = 0,
    treeHalf = 0;
  let time = 0,
    lastMs = 0,
    warmth = 0,
    targetWarmth = 0;

  const pointer = {
    active: false,
    x: 0,
    y: 0,
    speed: 0,
    lastAt: 0,
    overInteractive: false,
  };

  const animals = [];
  const trails = [];
  const ripples = [];
  const unlockedKinds = { bunny: false, fox: false, deer: false };
  let unlocksInitialized = false;

  function makeGlowSprite(core, mid, outer, size = 36) {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const gctx = c.getContext("2d");
    const m = size / 2;
    const g = gctx.createRadialGradient(m, m, 0, m, m, m);
    g.addColorStop(0, core);
    g.addColorStop(0.24, mid);
    g.addColorStop(0.62, outer);
    g.addColorStop(1, "rgba(0,0,0,0)");
    gctx.fillStyle = g;
    gctx.fillRect(0, 0, size, size);
    return c;
  }

  function initSprites() {
    sprGold = makeGlowSprite(
      "rgba(255, 250, 224, 0.96)",
      "rgba(255, 208, 112, 0.68)",
      "rgba(238, 148, 52, 0.14)",
      36,
    );
    sprIce = makeGlowSprite(
      "rgba(248, 252, 255, 0.96)",
      "rgba(168, 212, 255, 0.7)",
      "rgba(104, 162, 255, 0.14)",
      36,
    );
    sprAmber = makeGlowSprite(
      "rgba(255, 240, 204, 0.96)",
      "rgba(255, 152, 76, 0.74)",
      "rgba(232, 92, 42, 0.16)",
      36,
    );
    sprMist = makeGlowSprite(
      "rgba(255, 242, 210, 0.28)",
      "rgba(204, 218, 255, 0.12)",
      "rgba(142, 174, 248, 0.03)",
      64,
    );
  }

  function layout() {
    if (!world || !canvas) return;
    const wb = world.getBoundingClientRect();
    if (!wb.width || !wb.height) return;
    w = wb.width;
    h = wb.height;
    mobile = w <= 720;
    ratio = Math.min(devicePixelRatio || 1, mobile ? 1.5 : 1.75);
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

    const sb = scene.getBoundingClientRect();
    const fb = footer.getBoundingClientRect();
    const nb = daysNav ? daysNav.getBoundingClientRect() : fb;
    const footerTop = fb.top - wb.top;
    const navTop = nb.top - wb.top;
    treeX = sb.left - wb.left + sb.width * 0.5;
    treeFootY = sb.top - wb.top + sb.height * 0.985;
    const treeH = Math.min(sb.height * 0.895, sb.width * 1.08);
    treeHalf = treeH * 0.42;

    // Exact CSS background-size: cover vertical mapping of valley.webp (1672x941)
    // so animals stay strictly on the foreground snowfield at ANY viewport aspect ratio (e.g. 2:1 widescreen).
    const bgScale = Math.max(w / 1672, h / 941);
    const bgRenderedH = 941 * bgScale;
    const bgOffsetY = (h - bgRenderedH) / 2;
    const valleySnowLine = bgOffsetY + 0.805 * bgRenderedH;

    if (mobile) {
      meadowBottom = footerTop - 6;
      meadowTop = Math.min(
        meadowBottom - 10,
        Math.max(valleySnowLine, treeFootY - 4, meadowBottom - 20),
      );
    } else {
      // On desktop, the open snow clearing extends between "十二月" (far left) and "已点亮" (far right)
      // all the way down to the top edge of the calendar rail (<nav id="days">).
      meadowBottom = Math.min(navTop - 5, Math.max(treeFootY + 18, valleySnowLine + 24));
      meadowTop = Math.min(
        meadowBottom - 10,
        Math.max(valleySnowLine, treeFootY - 6),
      );
    }

    if (!animals.length) populate();
    else clampAnimals();
  }

  function snowY(depth) {
    return lerp(meadowTop, meadowBottom, clamp(depth, 0, 1));
  }

  function depthScale(depth) {
    const base = mobile ? 0.8 : clamp(w / 1440, 0.92, 1.14);
    return base * lerp(0.88, 1.08, clamp(depth, 0, 1));
  }

  function validZones() {
    if (mobile) {
      return {
        fox: [w * 0.73, w * 0.92],
        deer: [w * 0.1, w * 0.3],
        bunny: [w * 0.24, w * 0.46],
      };
    }
    const clearingRight = Math.max(w * 0.46, Math.min(w * 0.56, treeX - treeHalf * 1.04));
    return {
      fox: [w * 0.17, Math.max(w * 0.31, clearingRight * 0.56)],
      bunny: [w * 0.27, clearingRight - 16],
      deer: [w * 0.35, clearingRight],
    };
  }

  function pickTarget(animal, awayFromX = null) {
    const zones = validZones();
    const range = zones[animal.kind] || zones.bunny;
    const span = Math.max(20, range[1] - range[0]);
    const minStep = Math.min(span * 0.24, animal.kind === "deer" ? 60 : 40);
    const maxStep = Math.min(span * 0.72, animal.kind === "deer" ? 155 : 105);
    let dir = Math.random() < 0.5 ? -1 : 1;
    if (awayFromX !== null) {
      dir = animal.x >= awayFromX ? 1 : -1;
      if ((dir < 0 && animal.x - range[0] < 32) || (dir > 0 && range[1] - animal.x < 32)) {
        dir = -dir;
      }
    }
    let tx = animal.x + dir * rand(minStep, maxStep);
    if (tx < range[0] || tx > range[1]) tx = rand(range[0], range[1]);
    const dMin = animal.kind === "deer" ? (mobile ? 0.35 : 0.26) : (mobile ? 0.55 : 0.46);
    const dMax = animal.kind === "deer" ? (mobile ? 0.78 : 0.64) : 0.94;
    const td = clamp(animal.depth + rand(-0.22, 0.22), dMin, dMax);
    return { x: clamp(tx, range[0], range[1]), depth: td };
  }

  function makeMotes(kind, count) {
    const list = [];
    for (let i = 0; i < count; i++) {
      const r = Math.random();
      let region = "body";
      if (kind === "deer") {
        region = r < 0.5 ? "body" : r < 0.72 ? "neck" : r < 0.86 ? "antler" : "tail";
      } else if (kind === "bunny") {
        region = r < 0.62 ? "body" : r < 0.82 ? "head" : r < 0.93 ? "ear" : "tail";
      } else {
        region = r < 0.4 ? "body" : r < 0.76 ? "tail" : "head";
      }
      list.push({
        region,
        sub: Math.floor(Math.random() * 4),
        u: Math.random(),
        v: Math.random() * 2 - 1,
        a: Math.random() * TAU,
        rad: Math.sqrt(Math.random()),
        size: 0.65 + Math.random() * 1.15,
        phase: Math.random() * TAU,
        speed: 1.5 + Math.random() * 2.5,
        stiff: 12 + Math.random() * 10,
        warm: Math.random(),
        x: null,
        y: null,
      });
    }
    return list;
  }

  function populate() {
    animals.length = 0;
    const zones = validZones();
    const mScale = mobile ? 0.68 : 1;

    animals.push({
      kind: "deer",
      reveal: unlockedKinds.deer ? 1 : 0,
      x: lerp(zones.deer[0], zones.deer[1], mobile ? 0.44 : 0.76),
      depth: mobile ? 0.52 : 0.42,
      facing: 1,
      flipScale: 1,
      state: "idle",
      timer: rand(0.8, 1.8),
      phase: rand(0, TAU),
      walkPhase: rand(0, TAU),
      strideAmp: 0,
      grazeAmt: 0,
      lookAngle: 0,
      earPerk: 0,
      bloomAmt: 0,
      reactCooldown: 0,
      tx: 0,
      tDepth: mobile ? 0.52 : 0.42,
      stepDist: 0,
      sizeMul: mobile ? 1.04 : 1.16,
      motes: makeMotes("deer", Math.round(74 * mScale)),
    });

    animals.push({
      kind: "bunny",
      reveal: unlockedKinds.bunny ? 1 : 0,
      x: lerp(zones.bunny[0], zones.bunny[1], mobile ? 0.62 : 0.58),
      depth: mobile ? 0.84 : 0.76,
      facing: 1,
      flipScale: 1,
      state: "sit",
      timer: rand(0.6, 1.5),
      phase: rand(0, TAU),
      hopT: 0,
      hopFromX: 0,
      hopFromD: 0.76,
      hopToX: 0,
      hopToD: 0.76,
      hopsLeft: 0,
      binky: false,
      standAmt: 0,
      lookAngle: 0,
      earPerk: 0.2,
      bloomAmt: 0,
      reactCooldown: 0,
      sizeMul: mobile ? 0.9 : 0.96,
      motes: makeMotes("bunny", Math.round(48 * mScale)),
    });

    if (!mobile) {
      animals.push({
        kind: "bunny",
        reveal: unlockedKinds.bunny ? 1 : 0,
        x: lerp(zones.bunny[0], zones.bunny[1], 0.42),
        depth: 0.88,
        facing: 1,
        flipScale: 1,
        state: "stand_look",
        timer: rand(1.0, 2.0),
        phase: rand(0, TAU),
        hopT: 0,
        hopFromX: 0,
        hopFromD: 0.88,
        hopToX: 0,
        hopToD: 0.88,
        hopsLeft: 0,
        binky: false,
        standAmt: 1,
        lookAngle: 0,
        earPerk: 0.65,
        bloomAmt: 0,
        reactCooldown: 0,
        sizeMul: 0.76,
        motes: makeMotes("bunny", 38),
      });
    }

    animals.push({
      kind: "fox",
      reveal: unlockedKinds.fox ? 1 : 0,
      x: lerp(zones.fox[0], zones.fox[1], mobile ? 0.52 : 0.44),
      depth: mobile ? 0.74 : 0.76,
      facing: mobile ? -1 : 1,
      flipScale: mobile ? -1 : 1,
      state: "sit",
      timer: rand(0.9, 2.0),
      phase: rand(0, TAU),
      trotPhase: rand(0, TAU),
      trotAmp: 0,
      sitAmt: 1,
      curlAmt: 0,
      sniffAmt: 0,
      lookAngle: 0,
      bloomAmt: 0,
      reactCooldown: 0,
      tx: 0,
      tDepth: 0.76,
      stepDist: 0,
      sizeMul: mobile ? 0.96 : 1.06,
      motes: makeMotes("fox", Math.round(64 * mScale)),
    });
  }

  function clampAnimals() {
    const zones = validZones();
    for (const a of animals) {
      const range = zones[a.kind] || zones.bunny;
      a.x = clamp(a.x, range[0], range[1]);
      if (a.state === "walk" || a.state === "trot") a.tx = clamp(a.tx, range[0], range[1]);
      if (a.state === "hop") a.hopToX = clamp(a.hopToX, range[0], range[1]);
    }
  }

  function emitTrail(x, y, vx, vy, size, life, tint = "gold", flare = false) {
    trails.push({ x, y, vx, vy, size, born: time, life, tint, flare, phase: Math.random() * TAU });
    const cap = mobile ? 110 : 180;
    if (trails.length > cap) trails.splice(0, trails.length - cap);
  }

  function emitRipple(x, y, maxR, tint = "gold") {
    ripples.push({ x, y, maxR, born: time, life: 1.5, tint });
    if (ripples.length > 24) ripples.shift();
  }

  function startBunnyHop(a, destX, destDepth, hops, binky = false) {
    a.state = "hop";
    a.binky = binky;
    a.hopsLeft = Math.max(1, hops);
    a.hopFromX = a.x;
    a.hopFromD = a.depth;
    const dx = destX - a.x;
    const dd = destDepth - a.depth;
    a.hopToX = a.x + dx / a.hopsLeft;
    a.hopToD = a.depth + dd / a.hopsLeft;
    a.finalX = destX;
    a.finalD = destDepth;
    if (Math.abs(dx) > 1.5) a.facing = Math.sign(dx);
    a.hopT = 0;
    const y = snowY(a.depth);
    emitRipple(a.x, y, 16 * a.sizeMul, "ice");
    for (let i = 0; i < (binky ? 8 : 4); i++) {
      emitTrail(
        a.x + rand(-6, 6),
        y - rand(2, 8),
        -a.facing * rand(6, 22) + rand(-8, 8),
        -rand(10, 26),
        rand(0.95, 1.8),
        rand(0.7, 1.3),
        i % 3 === 0 ? "gold" : "ice",
        binky && i < 2,
      );
    }
  }

  function nextState(a) {
    if (a.kind === "deer") {
      const roll = Math.random();
      if (roll < 0.38) {
        const dest = pickTarget(a);
        a.state = "walk";
        a.tx = dest.x;
        a.tDepth = dest.depth;
        a.facing = dest.x >= a.x ? 1 : -1;
        a.timer = rand(4, 8);
      } else if (roll < 0.66) {
        a.state = "graze";
        a.timer = rand(3.2, 5.8);
      } else if (roll < 0.85) {
        a.state = "admire";
        a.facing = treeX >= a.x ? 1 : -1;
        a.timer = rand(3.5, 6.0);
      } else {
        a.state = "idle";
        a.timer = rand(2.5, 4.8);
      }
      return;
    }

    if (a.kind === "bunny") {
      const mate = animals.find((o) => o !== a && o.kind === "bunny");
      const roll = Math.random();
      if (mate && roll < 0.26 && Math.abs(mate.x - a.x) > 36) {
        const offset = mate.x > a.x ? -26 : 26;
        const targetX = mate.x + offset;
        const targetD = clamp(mate.depth + rand(-0.06, 0.06), 0.48, 0.92);
        const hops = Math.max(1, Math.min(4, Math.round(Math.abs(targetX - a.x) / 36)));
        startBunnyHop(a, targetX, targetD, hops);
      } else if (roll < 0.58) {
        const dest = pickTarget(a);
        const hops = Math.max(1, Math.min(3, Math.round(Math.abs(dest.x - a.x) / 34)));
        startBunnyHop(a, dest.x, dest.depth, hops);
      } else if (roll < 0.8) {
        a.state = "stand_look";
        a.facing = Math.random() < 0.65 ? (treeX >= a.x ? 1 : -1) : a.facing;
        a.timer = rand(2.2, 4.2);
      } else {
        a.state = "sit";
        a.timer = rand(2.4, 5.0);
      }
      return;
    }

    if (a.kind === "fox") {
      const roll = Math.random();
      if (roll < 0.36) {
        const dest = pickTarget(a);
        a.state = "trot";
        a.tx = dest.x;
        a.tDepth = dest.depth;
        a.facing = dest.x >= a.x ? 1 : -1;
        a.timer = rand(3.5, 6.5);
      } else if (roll < 0.58) {
        a.state = "curl_nap";
        a.timer = rand(5.5, 9.5);
      } else if (roll < 0.8) {
        a.state = "sit";
        a.facing = treeX >= a.x ? 1 : -1;
        a.timer = rand(3.2, 5.8);
      } else {
        a.state = "sniff";
        a.timer = rand(2.4, 4.2);
      }
    }
  }

  function stepPointerInteraction(a, dt) {
    if (reduced || !pointer.active || pointer.overInteractive || document.documentElement.dataset.intro) {
      a.lookAngle = damp(a.lookAngle || 0, 0, 4.5, dt);
      a.bloomAmt = damp(a.bloomAmt, 0, 3.2, dt);
      return;
    }
    const ay = snowY(a.depth);
    const dx = pointer.x - a.x;
    const dy = pointer.y - (ay - (a.kind === "deer" ? 30 : 16));
    const dist = Math.hypot(dx, dy);
    const noticeR = a.kind === "deer" ? 190 : 155;
    const closeR = a.kind === "deer" ? 56 : 44;
    const fastSwipe = pointer.speed > 260;

    if (dist > noticeR) {
      a.lookAngle = damp(a.lookAngle || 0, 0, 4.0, dt);
      a.bloomAmt = damp(a.bloomAmt, 0, 3.2, dt);
      return;
    }

    const facingToMouse = dx >= 0 ? 1 : -1;
    const desiredLook = clamp(Math.atan2(dy, Math.max(28, Math.abs(dx))), -0.42, 0.32);
    a.lookAngle = damp(a.lookAngle || 0, desiredLook, 7.0, dt);

    if (a.kind === "deer") {
      if (dist < closeR && !fastSwipe) {
        a.bloomAmt = damp(a.bloomAmt, 1, 5.2, dt);
        a.state = "admire";
        a.facing = facingToMouse;
        a.timer = Math.max(a.timer, 2.0);
        if (time >= a.reactCooldown) {
          a.reactCooldown = time + 1.3;
          const sc = depthScale(a.depth) * a.sizeMul;
          for (let i = 0; i < 4; i++) {
            emitTrail(
              a.x + a.facing * rand(12, 22) * sc,
              ay - rand(34, 48) * sc,
              rand(-8, 8),
              -rand(14, 28),
              rand(1.0, 1.8),
              rand(1.0, 1.7),
              "gold",
              i === 0,
            );
          }
        }
      } else {
        a.bloomAmt = damp(a.bloomAmt, clamp(1 - dist / noticeR) * 0.45, 4, dt);
        if (dist < 115 && fastSwipe && time >= a.reactCooldown && a.state !== "walk") {
          a.reactCooldown = time + 1.9;
          const dest = pickTarget(a, pointer.x);
          a.state = "walk";
          a.tx = dest.x;
          a.tDepth = dest.depth;
          a.facing = dest.x >= a.x ? 1 : -1;
        } else if (dist < 145 && a.state === "graze") {
          a.state = "admire";
          a.facing = facingToMouse;
          a.timer = rand(2.5, 4.0);
        } else if (dist < 140 && (a.state === "idle" || a.state === "admire")) {
          a.facing = facingToMouse;
        }
      }
      return;
    }

    if (a.kind === "bunny") {
      a.bloomAmt = damp(a.bloomAmt, clamp(1 - dist / noticeR) * 0.7, 5, dt);
      if (a.state === "hop") return;
      if (dist < (fastSwipe ? 110 : 48) && time >= a.reactCooldown) {
        a.reactCooldown = time + 1.4;
        const dest = pickTarget(a, pointer.x);
        startBunnyHop(a, dest.x, dest.depth, 2, false);
        return;
      }
      if (dist < 140) {
        a.state = "stand_look";
        a.facing = facingToMouse;
        a.timer = Math.max(a.timer, 1.4);
      }
      return;
    }

    if (a.kind === "fox") {
      a.bloomAmt = damp(a.bloomAmt, clamp(1 - dist / noticeR) * 0.75, 5, dt);
      if (dist < 85 && a.state === "curl_nap" && time >= a.reactCooldown) {
        a.reactCooldown = time + 2.0;
        a.state = "sit";
        a.facing = facingToMouse;
        a.timer = rand(3.0, 4.8);
        return;
      }
      if (
        dist < 160 &&
        dist > 48 &&
        !fastSwipe &&
        pointer.y >= meadowTop - 50 &&
        pointer.y <= meadowBottom + 25 &&
        time >= a.reactCooldown &&
        a.state !== "trot" &&
        a.state !== "curl_nap"
      ) {
        const zones = validZones();
        const range = zones.fox;
        const desiredX = clamp(pointer.x - Math.sign(dx || 1) * 36, range[0], range[1]);
        if (Math.abs(desiredX - a.x) > 22) {
          a.reactCooldown = time + 2.2;
          a.state = "trot";
          a.tx = desiredX;
          a.tDepth = clamp((pointer.y - meadowTop) / Math.max(1, meadowBottom - meadowTop), 0.5, 0.9);
          a.facing = desiredX >= a.x ? 1 : -1;
          return;
        }
      }
      if (dist < 130 && a.state === "sit") {
        a.facing = facingToMouse;
      }
    }
  }

  function stepAnimals(dt) {
    pointer.speed = damp(pointer.speed, 0, 8, dt);
    if (pointer.active && time - pointer.lastAt > 4.5) pointer.active = false;

    for (const a of animals) {
      const targetRev = unlockedKinds[a.kind] ? 1 : 0;
      a.reveal = reduced ? targetRev : damp(a.reveal ?? 0, targetRev, targetRev ? 3.2 : 6, dt);
      if (a.reveal < 0.01 && !targetRev) continue;
      if (reduced) continue;
      a.phase += dt;
      a.flipScale = damp(a.flipScale, a.facing, 11, dt);
      stepPointerInteraction(a, dt);

      if (a.kind === "deer") {
        const walking = a.state === "walk";
        a.strideAmp = damp(a.strideAmp, walking ? 1 : 0, 6.5, dt);
        a.grazeAmt = damp(a.grazeAmt, a.state === "graze" ? 1 : 0, 3.4, dt);
        a.earPerk = damp(a.earPerk, a.state === "admire" || a.bloomAmt > 0.2 ? 0.24 : 0, 5, dt);
        if (walking) a.walkPhase += dt * 5.8;

        if (walking) {
          const dx = a.tx - a.x;
          const dd = a.tDepth - a.depth;
          const dist = Math.hypot(dx, dd * 70);
          const speed = (mobile ? 22 : 30) * depthScale(a.depth);
          if (dist < 4) {
            a.x = a.tx;
            a.depth = a.tDepth;
            a.state = "idle";
            a.timer = rand(2.2, 4.4);
          } else {
            const step = Math.min(dist, speed * dt);
            a.x += (dx / dist) * step;
            a.depth += (dd / dist) * step;
            a.facing = dx >= 0 ? 1 : -1;
            a.stepDist += step;
            if (a.stepDist > 18) {
              a.stepDist = 0;
              const y = snowY(a.depth);
              emitRipple(a.x - a.facing * 4, y, 13 * depthScale(a.depth), "gold");
              emitTrail(
                a.x - a.facing * 8,
                y - rand(10, 24),
                -a.facing * rand(5, 14),
                -rand(6, 16),
                rand(0.85, 1.5),
                rand(0.9, 1.5),
                "gold",
                false,
              );
            }
          }
        } else {
          if (a.state === "graze" && Math.random() < dt * 1.4) {
            const sc = depthScale(a.depth) * a.sizeMul;
            emitTrail(
              a.x + a.facing * 18 * sc,
              snowY(a.depth) - 2,
              a.facing * rand(4, 12),
              -rand(10, 20),
              rand(0.8, 1.4),
              rand(0.7, 1.2),
              "gold",
              false,
            );
          }
          a.timer -= dt;
          if (a.timer <= 0) nextState(a);
        }
      } else if (a.kind === "bunny") {
        a.standAmt = damp(a.standAmt, a.state === "stand_look" ? 1 : 0, 6.5, dt);
        a.earPerk = damp(a.earPerk, a.state === "stand_look" ? 0.78 : a.state === "hop" ? -0.35 : 0.16, 6.5, dt);

        if (a.state === "hop") {
          a.hopT += dt * (a.binky ? 2.25 : 2.05);
          if (Math.random() < dt * 26) {
            const sc = depthScale(a.depth) * a.sizeMul;
            const arc = Math.sin(clamp(a.hopT) * Math.PI);
            const jy = snowY(a.depth) - arc * (a.binky ? 25 : 18) * sc;
            emitTrail(
              a.x - a.facing * 6 * sc + rand(-4, 4),
              jy - 6 * sc + rand(-3, 3),
              -a.facing * rand(4, 12),
              rand(-4, 8),
              rand(0.8, 1.5),
              rand(0.65, 1.15),
              Math.random() < 0.25 ? "gold" : "ice",
              a.binky && Math.random() < 0.2,
            );
          }
          if (a.hopT >= 1) {
            a.x = a.hopToX;
            a.depth = a.hopToD;
            const y = snowY(a.depth);
            emitRipple(a.x, y, 15 * a.sizeMul, "ice");
            a.hopsLeft--;
            if (a.hopsLeft > 0) {
              startBunnyHop(a, a.finalX, a.finalD, a.hopsLeft, false);
            } else {
              a.hopT = 0;
              a.binky = false;
              a.state = "stand_look";
              if (pointer.active) a.facing = pointer.x >= a.x ? 1 : -1;
              a.timer = rand(1.9, 3.8);
            }
          } else {
            const t = a.hopT;
            a.x = lerp(a.hopFromX, a.hopToX, t);
            a.depth = lerp(a.hopFromD, a.hopToD, t);
          }
        } else {
          a.timer -= dt;
          if (a.timer <= 0) nextState(a);
        }
      } else if (a.kind === "fox") {
        const trotting = a.state === "trot";
        a.trotAmp = damp(a.trotAmp, trotting ? 1 : 0, 7.2, dt);
        a.sitAmt = damp(a.sitAmt, a.state === "sit" ? 1 : 0, 5.2, dt);
        a.curlAmt = damp(a.curlAmt, a.state === "curl_nap" ? 1 : 0, 3.6, dt);
        a.sniffAmt = damp(a.sniffAmt, a.state === "sniff" ? 1 : 0, 5.0, dt);
        if (trotting) a.trotPhase += dt * 9.2;

        if (trotting) {
          const dx = a.tx - a.x;
          const dd = a.tDepth - a.depth;
          const dist = Math.hypot(dx, dd * 70);
          const speed = (mobile ? 32 : 44) * depthScale(a.depth);
          if (Math.random() < dt * 18) {
            const sc = depthScale(a.depth) * a.sizeMul;
            emitTrail(
              a.x - a.facing * 20 * sc + rand(-4, 4),
              snowY(a.depth) - 13 * sc + rand(-4, 4),
              -a.facing * rand(8, 18),
              -rand(2, 12),
              rand(0.9, 1.6),
              rand(0.7, 1.3),
              Math.random() < 0.35 ? "gold" : "amber",
              Math.random() < 0.14,
            );
          }
          if (dist < 4) {
            a.x = a.tx;
            a.depth = a.tDepth;
            a.state = "sit";
            a.facing = pointer.active ? (pointer.x >= a.x ? 1 : -1) : (treeX >= a.x ? 1 : -1);
            a.timer = rand(3.0, 5.2);
          } else {
            const step = Math.min(dist, speed * dt);
            a.x += (dx / dist) * step;
            a.depth += (dd / dist) * step;
            a.facing = dx >= 0 ? 1 : -1;
            a.stepDist += step;
            if (a.stepDist > 16) {
              a.stepDist = 0;
              emitRipple(a.x - a.facing * 3, snowY(a.depth), 12 * depthScale(a.depth), "amber");
            }
          }
        } else {
          a.timer -= dt;
          if (a.timer <= 0) nextState(a);
        }
      }
    }
  }

  function drawSnowGlow(x, y, rx, ry, tint, strength = 1) {
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.translate(x, y + 1);
    ctx.scale(rx, ry);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    if (tint === "ice") {
      g.addColorStop(0, "rgba(210, 232, 255, " + (0.32 * strength).toFixed(3) + ")");
      g.addColorStop(0.5, "rgba(148, 194, 255, " + (0.14 * strength).toFixed(3) + ")");
      g.addColorStop(1, "rgba(120, 168, 255, 0)");
    } else if (tint === "amber") {
      g.addColorStop(0, "rgba(255, 204, 142, " + (0.34 * strength).toFixed(3) + ")");
      g.addColorStop(0.5, "rgba(240, 138, 76, " + (0.14 * strength).toFixed(3) + ")");
      g.addColorStop(1, "rgba(232, 110, 56, 0)");
    } else {
      g.addColorStop(0, "rgba(255, 228, 160, " + (0.36 * strength).toFixed(3) + ")");
      g.addColorStop(0.5, "rgba(244, 184, 96, " + (0.15 * strength).toFixed(3) + ")");
      g.addColorStop(1, "rgba(234, 152, 68, 0)");
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawFlare(x, y, r, alpha, color = "#fff6dc") {
    if (alpha < 0.02) return;
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fillRect(x - r, y - 0.45, r * 2, 0.9);
    ctx.fillRect(x - 0.45, y - r, 0.9, r * 2);
    ctx.restore();
  }

  function drawRipples() {
    if (!ripples.length) return;
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      const age = time - rp.born;
      if (age >= rp.life) {
        ripples.splice(i, 1);
        continue;
      }
      const p = age / rp.life;
      const expand = 1 - Math.pow(1 - p, 2.2);
      const rx = 2.5 + rp.maxR * expand;
      const ry = rx * 0.28;
      ctx.globalAlpha = 0.42 * Math.pow(1 - p, 1.5);
      ctx.strokeStyle =
        rp.tint === "ice" ? "#cfe6ff" : rp.tint === "amber" ? "#ffc994" : "#ffe6ad";
      ctx.lineWidth = Math.max(0.5, 1.25 * (1 - p * 0.7));
      ctx.beginPath();
      ctx.ellipse(rp.x, rp.y + 1, rx, ry, 0, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawTrails(dt) {
    if (!trails.length) return;
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    for (let i = trails.length - 1; i >= 0; i--) {
      const tr = trails[i];
      const age = time - tr.born;
      if (age >= tr.life) {
        trails.splice(i, 1);
        continue;
      }
      const p = age / tr.life;
      tr.vx *= Math.exp(-1.6 * dt);
      tr.vy *= Math.exp(-1.1 * dt);
      tr.x += (tr.vx + Math.sin(time * 4 + tr.phase) * 5) * dt;
      tr.y += (tr.vy - 3) * dt;
      const twinkle = 0.65 + 0.35 * Math.sin(time * 11 + tr.phase);
      const alpha = Math.min(1, p * 7) * Math.pow(1 - p, 1.4) * twinkle;
      if (alpha < 0.01) continue;
      const spr = tr.tint === "ice" ? sprIce : tr.tint === "amber" ? sprAmber : sprGold;
      const r = tr.size * (1 - 0.3 * p) * 3.4;
      ctx.globalAlpha = alpha * 0.88;
      ctx.drawImage(spr, tr.x - r, tr.y - r, r * 2, r * 2);
      if (tr.flare && twinkle > 0.75) {
        drawFlare(tr.x, tr.y, tr.size * 3.0, alpha * 0.82);
      }
    }
    ctx.restore();
  }

  // Draw a plush, organically tapered 2-segment limb (wide muscular thigh/shoulder -> slim ankle -> neat paw/hoof)
  function drawTaperedLimb(pts, wTop, wMid, wFoot, fillStyle) {
    const [p0, p1, p2] = pts;
    const norm = (a, b) => {
      const dx = b[0] - a[0],
        dy = b[1] - a[1];
      const d = Math.hypot(dx, dy) || 1;
      return [-dy / d, dx / d];
    };
    const n0 = norm(p0, p1);
    const n1 = norm(p1, p2);
    const nm = [(n0[0] + n1[0]) * 0.5, (n0[1] + n1[1]) * 0.5];
    const nd = Math.hypot(nm[0], nm[1]) || 1;
    nm[0] /= nd;
    nm[1] /= nd;

    ctx.fillStyle = fillStyle;
    ctx.beginPath();
    ctx.moveTo(p0[0] + n0[0] * wTop, p0[1] + n0[1] * wTop);
    ctx.quadraticCurveTo(
      p1[0] + nm[0] * wMid,
      p1[1] + nm[1] * wMid,
      p2[0] + n1[0] * wFoot,
      p2[1] + n1[1] * wFoot,
    );
    ctx.arc(p2[0], p2[1], wFoot, Math.atan2(n1[1], n1[0]), Math.atan2(-n1[1], -n1[0]), false);
    ctx.quadraticCurveTo(
      p1[0] - nm[0] * wMid,
      p1[1] - nm[1] * wMid,
      p0[0] - n0[0] * wTop,
      p0[1] - n0[1] * wTop,
    );
    ctx.closePath();
    ctx.fill();
  }

  function limbPoints(hx, hy, l1, l2, phase, amp, backLeg = false) {
    const swing = Math.sin(phase) * amp;
    const lift = Math.max(0, Math.cos(phase)) * amp;
    const thighAng = swing * 0.44 + (backLeg ? -0.16 : 0.06);
    const kneeBend = backLeg ? -0.26 - lift * 0.42 : 0.12 + lift * 0.56;
    const kx = hx + Math.sin(thighAng) * l1;
    const ky = hy + Math.cos(thighAng) * l1;
    const shinAng = thighAng + kneeBend;
    const fx = kx + Math.sin(shinAng) * l2;
    const fy = ky + Math.cos(shinAng) * l2;
    return [
      [hx, hy],
      [kx, ky],
      [fx, fy],
    ];
  }

  // Draw a soft rounded-tip cute ear (never sharp/pointy!)
  function drawLeafEar(len, width, fillStyle) {
    ctx.fillStyle = fillStyle;
    ctx.beginPath();
    ctx.moveTo(-width * 0.45, 0);
    ctx.bezierCurveTo(-width, -len * 0.35, -width * 0.92, -len * 0.92, 0, -len);
    ctx.bezierCurveTo(width * 0.92, -len * 0.92, width, -len * 0.35, width * 0.45, 0);
    ctx.closePath();
    ctx.fill();
  }
  function drawCuteEye(x, y, rx, ry, closed = false) {
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    if (closed) {
      ctx.strokeStyle = "rgba(32, 26, 46, 0.8)";
      ctx.lineWidth = 1.25;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(x, y + 0.4, rx * 0.95, 0.15, Math.PI - 0.15);
      ctx.stroke();
    } else {
      ctx.fillStyle = "rgba(22, 22, 42, 0.88)";
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
      ctx.fill();
      // Upper bright sparkle + lower tiny catchlight for expressive baby-animal eyes
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(x + rx * 0.3, y - ry * 0.34, rx * 0.38, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 250, 238, 0.75)";
      ctx.beginPath();
      ctx.arc(x - rx * 0.28, y + ry * 0.34, rx * 0.2, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  // Draw a filled, organically tapered curved ribbon (for lush billowing fox tail or antlers)
  function drawTaperedRibbon(pts, widths, fillStyle) {
    const left = [],
      right = [];
    for (let i = 0; i < pts.length; i++) {
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      const dx = next[0] - prev[0],
        dy = next[1] - prev[1];
      const d = Math.hypot(dx, dy) || 1;
      const nx = -dy / d,
        ny = dx / d;
      const r = widths[i];
      left.push([pts[i][0] + nx * r, pts[i][1] + ny * r]);
      right.push([pts[i][0] - nx * r, pts[i][1] - ny * r]);
    }
    ctx.fillStyle = fillStyle;
    ctx.beginPath();
    ctx.moveTo(left[0][0], left[0][1]);
    for (let i = 1; i < left.length; i++) {
      const xc = (left[i - 1][0] + left[i][0]) * 0.5;
      const yc = (left[i - 1][1] + left[i][1]) * 0.5;
      ctx.quadraticCurveTo(left[i - 1][0], left[i - 1][1], xc, yc);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last[0], last[1]);
    for (let i = right.length - 1; i >= 1; i--) {
      const xc = (right[i][0] + right[i - 1][0]) * 0.5;
      const yc = (right[i][1] + right[i - 1][1]) * 0.5;
      ctx.quadraticCurveTo(right[i][0], right[i][1], xc, yc);
    }
    ctx.lineTo(right[0][0], right[0][1]);
    ctx.closePath();
    ctx.fill();
  }

  function updateAndDrawMotes(a, dt, sampleFn, primarySpr, secondarySpr, glowBoost) {
    const step = Math.min(dt, 0.05);
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    for (const m of a.motes) {
      const [tx, ty] = sampleFn(m);
      if (m.x === null || reduced) {
        m.x = tx;
        m.y = ty;
      } else {
        m.x = damp(m.x, tx, m.stiff, step);
        m.y = damp(m.y, ty, m.stiff, step);
      }
      const driftX = Math.sin(time * m.speed + m.phase) * 0.9;
      const driftY = Math.cos(time * (m.speed * 0.85) + m.phase) * 0.9;
      const px = m.x + driftX;
      const py = m.y + driftY;
      const twinkle = 0.5 + 0.5 * Math.sin(time * m.speed * 1.3 + m.phase);
      const r = m.size * (1.7 + glowBoost * 0.32);
      const spr = m.warm > 0.28 ? primarySpr : secondarySpr;
      ctx.globalAlpha = clamp((0.3 + 0.44 * twinkle) * (0.85 + glowBoost * 0.2), 0, 0.9);
      ctx.drawImage(spr, px - r, py - r, r * 2, r * 2);
      if (twinkle > 0.94 && m.size > 1.2) {
        drawFlare(px, py, m.size * 2.0, 0.55 * twinkle);
      }
    }
    ctx.restore();
  }

  // 1. CUTE ROUND-HEADED CARTOON STARLIGHT REINDEER FAWN
  // Proportions: big round baby cranium + distinct forehead stop + short stubby rounded snout + compact plump body
  function drawDeer(a, dt) {
    const sc = depthScale(a.depth) * a.sizeMul;
    const flip = Math.abs(a.flipScale) < 0.08 ? (a.facing >= 0 ? 0.08 : -0.08) : a.flipScale;
    const y = snowY(a.depth);
    const bob = Math.abs(Math.sin(a.walkPhase)) * 1.8 * a.strideAmp + Math.sin(a.phase * 1.6) * 0.3;
    const glowBoost = 0.35 + warmth * 0.45 + a.bloomAmt * 0.55;

    drawSnowGlow(a.x, y, 27 * sc, 6.0 * sc, "gold", 0.85 + glowBoost * 0.4);

    const toWorld = (lx, ly) => [a.x + lx * flip * sc, y - bob * sc + ly * sc];

    // Compact, cute soft-curved fawn legs
    const bl = limbPoints(-8.5, -16.2, 7.6, 8.2, a.walkPhase + Math.PI * 1.5, a.strideAmp, true);
    const fl = limbPoints(6.4, -15.8, 7.4, 8.0, a.walkPhase, a.strideAmp, false);
    const br = limbPoints(-5.8, -16.2, 7.6, 8.2, a.walkPhase + Math.PI * 0.5, a.strideAmp, true);
    const fr = limbPoints(8.6, -15.8, 7.4, 8.0, a.walkPhase + Math.PI, a.strideAmp, false);

    // Big round fawn head position (lowers gently when grazing)
    const g = a.grazeAmt;
    const gaze = g < 0.25 ? a.lookAngle * 0.42 : 0;
    const headX = lerp(11.0, 16.5, g) + Math.sin(gaze) * 1.6;
    const headY = lerp(-33.5, -20.5, g) + gaze * 3.0;
    const headRot = g * 0.52 + gaze * 0.5;

    // Antler tips in local-to-deer coords for motes & flares
    const cR = Math.cos(headRot),
      sR = Math.sin(headRot);
    const h2d = (hx, hy) => [headX + hx * cR - hy * sR, headY + hx * sR + hy * cR];
    const antRoot = h2d(-1.0, -7.8);
    const antTips = [h2d(-5.8, -17.5), h2d(2.2, -18.8), h2d(6.8, -14.8)];

    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.translate(a.x, y - bob * sc);
    ctx.scale(flip * sc, sc);

    ctx.globalAlpha = 0.22 + glowBoost * 0.12;
    ctx.drawImage(sprMist, -34, -56, 76, 62);
    ctx.globalAlpha = 1;

    // Far tapered legs
    drawTaperedLimb(bl, 4.0, 2.0, 1.4, "rgba(246, 196, 114, 0.36)");
    drawTaperedLimb(fl, 3.5, 1.85, 1.35, "rgba(248, 202, 122, 0.4)");

    // Cute perky upturned little tail
    ctx.fillStyle = "rgba(255, 244, 212, 0.78)";
    ctx.beginPath();
    ctx.ellipse(-13.8, -22.5, 4.2, 2.7, -0.58, 0, TAU);
    ctx.fill();

    // Compact, plump pear-shaped baby fawn body + smooth short curved neck (NO stick neck!)
    const bodyG = ctx.createRadialGradient(2, -22, 2, 0, -20, 22);
    bodyG.addColorStop(0, "rgba(255, 236, 184, 0.72)");
    bodyG.addColorStop(0.55, "rgba(250, 194, 112, 0.5)");
    bodyG.addColorStop(1, "rgba(232, 152, 70, 0.18)");
    ctx.fillStyle = bodyG;
    ctx.beginPath();
    ctx.moveTo(-12.8, -19.0);
    ctx.bezierCurveTo(-13.8, -25.8, -7.8, -27.8, -0.5, -26.8);
    ctx.bezierCurveTo(4.5, -26.2, lerp(6.8, 10.5, g), lerp(-27.2, -25.0, g), headX - 4.0, headY + 2.5);
    ctx.lineTo(headX + 2.5, headY + 6.5);
    ctx.bezierCurveTo(lerp(13.2, 15.2, g), lerp(-24.5, -17.5, g), 13.8, -18.5, 11.2, -13.8);
    ctx.bezierCurveTo(5.2, -11.4, -4.8, -11.8, -9.8, -14.2);
    ctx.bezierCurveTo(-12.2, -15.4, -13.0, -17.0, -12.8, -19.0);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "rgba(255, 248, 224, 0.58)";
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Plush ivory-gold fluffy chest ruff
    const ruffG = ctx.createRadialGradient(9.8, -20.5, 1, 9.6, -19.8, 7.6);
    ruffG.addColorStop(0, "rgba(255, 252, 236, 0.65)");
    ruffG.addColorStop(1, "rgba(255, 230, 174, 0)");
    ctx.fillStyle = ruffG;
    ctx.beginPath();
    ctx.ellipse(9.6, -20.2, 5.8, 6.8, 0.22, 0, TAU);
    ctx.fill();

    // Soft cream fawn spots along the back
    ctx.fillStyle = "rgba(255, 250, 232, 0.64)";
    for (const [dx, dy, dr] of [
      [-7.8, -22.8, 1.35],
      [-3.8, -23.8, 1.2],
      [-5.6, -19.8, 1.05],
      [-0.8, -21.8, 1.15],
    ]) {
      ctx.beginPath();
      ctx.arc(dx, dy, dr, 0, TAU);
      ctx.fill();
    }

    // Near tapered legs
    drawTaperedLimb(br, 4.4, 2.15, 1.45, "rgba(255, 224, 158, 0.7)");
    drawTaperedLimb(fr, 3.8, 2.0, 1.4, "rgba(255, 232, 174, 0.78)");

    // BIG ROUND CARTOON FAWN HEAD (Circle 1: big round cranium + Circle 2: short stubby rounded snout!)
    ctx.save();
    ctx.translate(headX, headY);
    ctx.rotate(headRot);

    // Back stubby cute rounded baby antler
    const antCol = "rgba(255, 244, 212, " + (0.78 + a.bloomAmt * 0.2).toFixed(2) + ")";
    ctx.strokeStyle = antCol;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-2.2, -7.2);
    ctx.quadraticCurveTo(-5.0, -12.2, -5.6, -17.2);
    ctx.moveTo(-4.0, -12.0);
    ctx.lineTo(-0.8, -14.2);
    ctx.stroke();

    // Oversized soft rounded-tip fawn ear at back-top of the round head
    ctx.save();
    ctx.translate(-5.6, -4.6);
    ctx.rotate(-0.98 + a.earPerk);
    drawLeafEar(10.8, 3.8, "rgba(255, 236, 192, 0.78)");
    drawLeafEar(7.2, 1.8, "rgba(255, 214, 206, 0.42)");
    ctx.restore();

    // Front stubby cute rounded baby antler
    ctx.strokeStyle = antCol;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(1.2, -7.6);
    ctx.quadraticCurveTo(2.4, -13.0, 2.0, -18.4);
    ctx.moveTo(2.2, -12.6);
    ctx.lineTo(6.4, -14.8);
    ctx.stroke();

    // Circle 1: Big pillowy round cranium/forehead (ZERO pointy head!)
    const headG = ctx.createRadialGradient(-1.5, -2.5, 1.5, 0, 0, 11.5);
    headG.addColorStop(0, "rgba(255, 244, 208, 0.86)");
    headG.addColorStop(0.62, "rgba(252, 200, 120, 0.68)");
    headG.addColorStop(1, "rgba(234, 158, 76, 0.32)");
    ctx.fillStyle = headG;
    ctx.beginPath();
    ctx.ellipse(-0.4, -0.6, 8.6, 8.0, -0.06, 0, TAU);
    ctx.fill();

    // Circle 2: Short, stubby, rounded overlapping snout with soft baby forehead-to-nose stop!
    const snoutG = ctx.createRadialGradient(7.2, 1.6, 0.8, 6.8, 2.2, 6.0);
    snoutG.addColorStop(0, "rgba(255, 250, 234, 0.88)");
    snoutG.addColorStop(0.7, "rgba(255, 224, 166, 0.68)");
    snoutG.addColorStop(1, "rgba(244, 186, 108, 0.25)");
    ctx.fillStyle = snoutG;
    ctx.beginPath();
    ctx.ellipse(6.8, 2.2, 4.8, 3.6, 0.08, 0, TAU);
    ctx.fill();

    // Cute plump button nose right at the rounded snout tip
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "rgba(116, 54, 62, 0.86)";
    ctx.beginPath();
    ctx.ellipse(10.8, 1.0, 1.9, 1.4, -0.1, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 240, 232, 0.72)";
    ctx.beginPath();
    ctx.arc(10.3, 0.55, 0.55, 0, TAU);
    ctx.fill();
    // Subtle tiny happy fawn smile under the button nose
    ctx.strokeStyle = "rgba(92, 54, 62, 0.55)";
    ctx.lineWidth = 0.85;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(8.2, 2.7, 2.0, 0.2, Math.PI * 0.72);
    ctx.stroke();
    ctx.restore();

    // Giant expressive vertical baby-fawn eye with dual highlights (low-middle quadrant -> big cute forehead above!)
    drawCuteEye(2.8, 0.2, 2.15, 2.55, false);

    ctx.restore();
    ctx.restore();

    for (let i = 0; i < antTips.length; i++) {
      const [wx, wy] = toWorld(antTips[i][0], antTips[i][1]);
      const tw = 0.5 + 0.5 * Math.sin(time * 3.2 + i * 2.1 + a.phase);
      const r = (3.2 + a.bloomAmt * 3.0) * sc * (0.7 + 0.3 * tw);
      drawFlare(wx, wy, r, (0.45 + 0.45 * tw) * (0.75 + a.bloomAmt * 0.35));
    }

    updateAndDrawMotes(
      a,
      dt,
      (m) => {
        if (m.region === "body") {
          return toWorld(-1 + Math.cos(m.a) * m.rad * 12.5, -19.5 + Math.sin(m.a) * m.rad * 7.2);
        }
        if (m.region === "neck") {
          return toWorld(headX + Math.cos(m.a) * m.rad * 8.2, headY + Math.sin(m.a) * m.rad * 7.2);
        }
        if (m.region === "antler") {
          const tip = antTips[m.sub % antTips.length];
          return toWorld(lerp(antRoot[0], tip[0], m.u), lerp(antRoot[1], tip[1], m.u));
        }
        return toWorld(-14.0 + m.v * 2.4, -22.5 + m.u * 2.2);
      },
      sprGold,
      sprIce,
      glowBoost,
    );
  }

  // 2. CUTE ROUND-HEADED MARSHMALLOW SNOW BUNNY
  function drawBunny(a, dt) {
    const sc = depthScale(a.depth) * a.sizeMul;
    const flip = Math.abs(a.flipScale) < 0.08 ? (a.facing >= 0 ? 0.08 : -0.08) : a.flipScale;
    const baseY = snowY(a.depth);
    const hopping = a.state === "hop";
    const arc = hopping ? Math.sin(clamp(a.hopT) * Math.PI) : 0;
    const jumpH = arc * (a.binky ? 25 : 18) * sc;
    const st = hopping ? 0 : a.standAmt;
    const pitch = hopping ? (0.42 - a.hopT) * 0.46 : 0;
    const stretch = hopping ? arc * 0.2 : 0;
    const glowBoost = 0.3 + warmth * 0.35 + a.bloomAmt * 0.55;

    drawSnowGlow(a.x, baseY, (16 - arc * 3) * sc, (4.2 - arc * 0.8) * sc, "ice", (0.85 + glowBoost * 0.38) * (1 - arc * 0.3));

    const toWorld = (lx, ly) => {
      const rx = lx * (1 + stretch * 0.5);
      const ry = ly * (1 - stretch * 0.2);
      return [a.x + rx * flip * sc, baseY - jumpH + ry * sc];
    };

    const headX = lerp(5.2, 2.2, st);
    const headY = lerp(-15.5, -22.5, st);
    const earBase = [headX - 2.4, headY - 5.2];
    const earLen = 12.8 + a.earPerk * 1.5;
    const earRot1 = -0.58 - a.earPerk * 0.14;
    const earRot2 = -0.22 - a.earPerk * 0.18;
    const tailC = [lerp(-10.8, -9.8, st), lerp(-6.2, -5.0, st)];

    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.translate(a.x, baseY - jumpH);
    ctx.rotate(pitch * flip);
    ctx.scale(flip * sc * (1 + stretch * 0.5), sc * (1 - stretch * 0.2));

    // Back rounded paddle ear
    ctx.save();
    ctx.translate(earBase[0] - 1.2, earBase[1] + 0.5);
    ctx.rotate(earRot1);
    drawLeafEar(earLen, 3.3, "rgba(186, 218, 255, 0.56)");
    ctx.restore();

    // Big puffy cottonball tail
    const tailG = ctx.createRadialGradient(tailC[0], tailC[1] - 0.5, 0.5, tailC[0], tailC[1], 5.4);
    tailG.addColorStop(0, "rgba(255, 253, 248, 0.94)");
    tailG.addColorStop(0.65, "rgba(218, 236, 255, 0.6)");
    tailG.addColorStop(1, "rgba(186, 218, 255, 0.16)");
    ctx.fillStyle = tailG;
    ctx.beginPath();
    ctx.arc(tailC[0], tailC[1], 5.0, 0, TAU);
    ctx.fill();

    // Plump round marshmallow bunny body
    const bodyG = ctx.createRadialGradient(0, lerp(-9, -12, st), 1.5, -1, lerp(-8, -11, st), 13);
    bodyG.addColorStop(0, "rgba(250, 252, 255, 0.78)");
    bodyG.addColorStop(0.6, "rgba(182, 214, 255, 0.52)");
    bodyG.addColorStop(1, "rgba(128, 174, 255, 0.18)");
    ctx.fillStyle = bodyG;
    ctx.save();
    ctx.translate(lerp(-1.2, -1.0, st), lerp(-7.8, -10.5, st));
    ctx.rotate(-st * 0.42);
    ctx.beginPath();
    ctx.ellipse(0, 0, lerp(9.6, 8.0, st), lerp(7.8, 9.8, st), 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "rgba(240, 248, 255, 0.58)";
    ctx.lineWidth = 1.05;
    ctx.stroke();
    ctx.restore();

    // Cute grounded hind paw or hopping stretched paws
    if (hopping) {
      const ext = arc * 5.6;
      ctx.fillStyle = "rgba(226, 242, 255, 0.76)";
      ctx.beginPath();
      ctx.ellipse(-9.5 - ext * 0.7, -2.5 + ext * 0.35, 5.2, 2.3, -0.35, 0, TAU);
      ctx.ellipse(8.8 + ext * 0.5, -4.8 - ext * 0.2, 4.0, 1.9, 0.35, 0, TAU);
      ctx.fill();
    } else {
      ctx.fillStyle = "rgba(224, 240, 255, 0.74)";
      ctx.beginPath();
      ctx.ellipse(2.2, -1.5, 4.8, 2.0, 0, 0, TAU);
      ctx.fill();
      if (st > 0.15) {
        ctx.globalAlpha = st;
        ctx.fillStyle = "rgba(248, 252, 255, 0.84)";
        ctx.beginPath();
        ctx.ellipse(headX + 3.4, headY + 8.6, 3.0, 1.9, 0.5, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }

    // BIG ROUND CHUBBY BUNNY HEAD (overlapping soft round cranium + chubby round cheek — zero pointy nose!)
    const hg = ctx.createRadialGradient(headX - 1, headY - 2, 1, headX, headY, 9.2);
    hg.addColorStop(0, "rgba(255, 255, 255, 0.9)");
    hg.addColorStop(0.65, "rgba(196, 224, 255, 0.62)");
    hg.addColorStop(1, "rgba(146, 188, 255, 0.22)");
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.ellipse(headX, headY, 7.2, 6.6, 0, 0, TAU);
    ctx.fill();
    // Soft chubby cheek puff
    ctx.beginPath();
    ctx.ellipse(headX + 3.8, headY + 1.8, 4.2, 3.3, 0.08, 0, TAU);
    ctx.fill();

    // Front rounded paddle ear with soft pink inner ear
    ctx.save();
    ctx.translate(earBase[0] + 0.8, earBase[1] + 0.4);
    ctx.rotate(earRot2);
    drawLeafEar(earLen, 3.6, "rgba(240, 248, 255, 0.84)");
    drawLeafEar(earLen * 0.72, 1.7, "rgba(255, 212, 226, 0.46)");
    ctx.restore();

    // Tiny soft pink button nose
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "rgba(226, 146, 174, 0.85)";
    ctx.beginPath();
    ctx.ellipse(headX + 7.4, headY + 0.8, 1.25, 0.95, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    // Giant glossy baby bunny eye
    drawCuteEye(headX + 2.8, headY - 0.3, 1.85, 2.15, false);

    ctx.restore();

    const e1x = earBase[0] + Math.sin(-earRot2) * earLen;
    const e1y = earBase[1] - Math.cos(earRot2) * earLen;
    updateAndDrawMotes(
      a,
      dt,
      (m) => {
        if (m.region === "body") {
          return toWorld(
            lerp(-1, -1.0, st) + Math.cos(m.a) * m.rad * (9.0 - st * 1.2),
            lerp(-8.2, -10.8, st) + Math.sin(m.a) * m.rad * (7.2 + st * 2.2),
          );
        }
        if (m.region === "head") {
          return toWorld(headX + Math.cos(m.a) * m.rad * 6.8, headY + Math.sin(m.a) * m.rad * 6.0);
        }
        if (m.region === "ear") {
          return toWorld(lerp(earBase[0], e1x, m.u), lerp(earBase[1], e1y, m.u));
        }
        return toWorld(tailC[0] + Math.cos(m.a) * 3.8, tailC[1] + Math.sin(m.a) * 3.8);
      },
      sprIce,
      sprGold,
      glowBoost,
    );
  }

  // 3. CUTE ROUND-HEADED CARTOON STARLIGHT WINTER FOX (round fluffy cheeks + short button snout + tall S-plume tail)
  function drawFox(a, dt) {
    const sc = depthScale(a.depth) * a.sizeMul;
    const flip = Math.abs(a.flipScale) < 0.08 ? (a.facing >= 0 ? 0.08 : -0.08) : a.flipScale;
    const y = snowY(a.depth);
    const curl = a.curlAmt;
    const sit = a.sitAmt * (1 - curl);
    const trot = a.trotAmp * (1 - curl);
    const bob = Math.abs(Math.sin(a.trotPhase)) * 2.1 * trot;
    const glowBoost = 0.35 + warmth * 0.45 + a.bloomAmt * 0.55;

    drawSnowGlow(a.x, y, (23 + curl * 2) * sc, 5.2 * sc, "amber", 0.85 + glowBoost * 0.4);

    const toWorld = (lx, ly) => [a.x + lx * flip * sc, y - bob * sc + ly * sc];

    const headX = lerp(11.4, 5.6, sit + curl * 0.72);
    const headY = lerp(-20.2, -23.0, sit) * (1 - curl) + -11.8 * curl + a.sniffAmt * 4.6;

    // 5-segment waving plume tail centerline & lush teardrop widths
    const tailPts = [];
    const tailWidths = curl > 0.5 ? [2.8, 4.6, 5.4, 4.6, 1.2] : [2.8, 5.8, 7.4, 5.6, 1.0];
    const tBaseX = lerp(-10.0, -7.0, sit) * (1 - curl) + -10.5 * curl;
    const tBaseY = lerp(-13.8, -5.2, sit) * (1 - curl) + -5.8 * curl;
    for (let s = 0; s <= 4; s++) {
      const f = s / 4;
      if (curl > 0.5) {
        const ang = lerp(Math.PI * 0.88, -0.18, f);
        tailPts.push([Math.cos(ang) * 11.2, -4.2 + Math.sin(ang) * 2.4 - Math.max(0, f - 0.65) * 9.2]);
      } else if (sit > 0.5) {
        const wave = Math.sin(a.phase * 2.4 - s * 0.75) * 1.8 * f;
        tailPts.push([tBaseX - Math.sin(f * Math.PI * 0.82) * 14.5 + wave, tBaseY - f * 20.5]);
      } else {
        const wave = Math.sin(a.phase * (3.0 + trot * 4.5) - s * 0.85) * (2.4 + trot * 1.8) * f;
        const lift = -6.8 * Math.sin(f * Math.PI * 0.82) - trot * 3.2 * f;
        tailPts.push([tBaseX - f * 19.5, tBaseY + lift + wave]);
      }
    }

    // Nimble dainty fox legs
    const bl = limbPoints(-7.5, -13.0, 6.7, 6.7, a.trotPhase + Math.PI, trot, true);
    const fl = limbPoints(6.6, -13.0, 6.5, 6.7, a.trotPhase, trot, false);
    const br = limbPoints(-5.0, -13.0, 6.7, 6.7, a.trotPhase, trot, true);
    const fr = limbPoints(8.8, -13.0, 6.5, 6.7, a.trotPhase + Math.PI, trot, false);

    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.translate(a.x, y - bob * sc);
    ctx.scale(flip * sc, sc);

    ctx.globalAlpha = 0.22 + glowBoost * 0.12;
    ctx.drawImage(sprMist, -34, -40, 70, 46);
    ctx.globalAlpha = 1;

    const tg = ctx.createLinearGradient(tailPts[0][0], tailPts[0][1], tailPts[4][0], tailPts[4][1]);
    tg.addColorStop(0, "rgba(248, 138, 68, 0.62)");
    tg.addColorStop(0.55, "rgba(255, 186, 108, 0.76)");
    tg.addColorStop(0.76, "rgba(255, 244, 224, 0.88)");
    tg.addColorStop(1, "rgba(255, 252, 242, 0.94)");
    if (curl <= 0.55) drawTaperedRibbon(tailPts, tailWidths, tg);

    if (curl < 0.7 && sit < 0.75) {
      const aLeg = (1 - curl / 0.7) * (1 - sit / 0.75);
      ctx.globalAlpha = aLeg;
      drawTaperedLimb(bl, 3.4, 1.7, 1.2, "rgba(244, 148, 84, 0.44)");
      drawTaperedLimb(fl, 3.2, 1.65, 1.15, "rgba(248, 158, 92, 0.48)");
      ctx.globalAlpha = 1;
    }

    // Compact plump fox body
    const fg = ctx.createRadialGradient(2, -12, 2, 0, -11, 18);
    fg.addColorStop(0, "rgba(255, 224, 168, 0.76)");
    fg.addColorStop(0.55, "rgba(255, 148, 76, 0.54)");
    fg.addColorStop(1, "rgba(228, 94, 44, 0.18)");
    ctx.fillStyle = fg;

    if (curl > 0.55) {
      const breathe = Math.sin(a.phase * 1.5) * 0.35;
      ctx.beginPath();
      ctx.ellipse(-1.2, -8.6 - breathe * 0.3, 12.8, 8.2 + breathe * 0.3, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 224, 174, 0.55)";
      ctx.lineWidth = 1.05;
      ctx.stroke();
      drawTaperedRibbon(tailPts, tailWidths, tg);
    } else {
      ctx.beginPath();
      const backX = lerp(-11.4, -8.4, sit);
      const backY = lerp(-15.8, -6.5, sit);
      ctx.moveTo(backX, backY);
      ctx.bezierCurveTo(
        lerp(-12.6, -10.0, sit),
        lerp(-21.2, -16.5, sit),
        lerp(-1.0, -1.5, sit),
        lerp(-21.6, -21.0, sit),
        headX - 3.0,
        headY + 1.5,
      );
      ctx.bezierCurveTo(
        headX + 4.5,
        headY + 4.5,
        lerp(12.6, 10.6, sit),
        lerp(-13.8, -10.0, sit),
        lerp(9.0, 7.8, sit),
        lerp(-9.6, -1.2, sit),
      );
      ctx.bezierCurveTo(
        lerp(2.0, 2.2, sit),
        lerp(-8.8, 0.2, sit),
        lerp(-8.0, -6.2, sit),
        lerp(-9.8, 0.2, sit),
        backX,
        backY,
      );
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 228, 180, 0.6)";
      ctx.lineWidth = 1.05;
      ctx.stroke();

      const bibG = ctx.createRadialGradient(lerp(8.6, 7.0, sit), lerp(-14.0, -12.5, sit), 1, lerp(8.6, 7.0, sit), lerp(-14.0, -12.5, sit), 6.5);
      bibG.addColorStop(0, "rgba(255, 250, 236, 0.68)");
      bibG.addColorStop(1, "rgba(255, 224, 174, 0)");
      ctx.fillStyle = bibG;
      ctx.beginPath();
      ctx.ellipse(lerp(8.4, 7.0, sit), lerp(-13.8, -12.2, sit), 4.8, 5.8, 0.15, 0, TAU);
      ctx.fill();
    }

    if (curl < 0.7 && sit < 0.75) {
      const aLeg = (1 - curl / 0.7) * (1 - sit / 0.75);
      ctx.globalAlpha = aLeg;
      drawTaperedLimb(br, 3.8, 1.85, 1.25, "rgba(255, 182, 112, 0.7)");
      drawTaperedLimb(fr, 3.5, 1.8, 1.25, "rgba(255, 196, 130, 0.78)");
      ctx.globalAlpha = 1;
    }

    // BIG ROUND FLUFFY CARTOON FOX HEAD (wide fluffy cheeks + short cute rounded muzzle, ZERO pointy rat nose!)
    ctx.save();
    ctx.translate(headX, headY);
    ctx.rotate((curl < 0.5 ? a.lookAngle * 0.42 : 0.12) + a.sniffAmt * 0.4);

    // Big plush rounded-tip fox ears perched prominently on top
    for (const [ex, rot, col] of [
      [-3.8, -0.34, "rgba(255, 176, 108, 0.68)"],
      [1.8, 0.2, "rgba(255, 206, 142, 0.84)"],
    ]) {
      ctx.save();
      ctx.translate(ex, -4.4);
      ctx.rotate(rot);
      drawLeafEar(9.0, 3.8, col);
      drawLeafEar(5.8, 1.9, "rgba(255, 248, 232, 0.5)");
      ctx.restore();
    }

    // Circle 1: Big round fox cranium
    const hg = ctx.createRadialGradient(-1, -2, 1, 0, 0, 10.5);
    hg.addColorStop(0, "rgba(255, 236, 192, 0.88)");
    hg.addColorStop(0.62, "rgba(255, 158, 86, 0.66)");
    hg.addColorStop(1, "rgba(232, 106, 52, 0.24)");
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.ellipse(-0.4, -0.6, 7.6, 6.8, 0, 0, TAU);
    ctx.fill();

    // Wide plush snowy-cream cheek fluff & short cute rounded fox muzzle
    ctx.fillStyle = "rgba(255, 248, 236, 0.76)";
    ctx.beginPath();
    ctx.ellipse(1.6, 2.4, 6.8, 3.6, 0.04, 0, TAU);
    ctx.ellipse(6.8, 1.6, 4.0, 2.6, 0.08, 0, TAU);
    ctx.fill();

    // Cute tiny dark button nose at the rounded tip
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "rgba(32, 22, 34, 0.88)";
    ctx.beginPath();
    ctx.ellipse(10.3, 0.9, 1.45, 1.15, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    // Expressive baby fox eye
    drawCuteEye(2.8, -0.3, 1.85, 2.15, curl > 0.6);

    ctx.restore();
    ctx.restore();

    const [twx, twy] = toWorld(tailPts[4][0], tailPts[4][1]);
    drawFlare(twx, twy, (3.0 + a.bloomAmt * 2.4) * sc, 0.42 + 0.35 * Math.sin(time * 3.8 + a.phase));

    updateAndDrawMotes(
      a,
      dt,
      (m) => {
        if (m.region === "tail") {
          const seg = Math.min(3, Math.floor(m.u * 4));
          const lt = m.u * 4 - seg;
          const tx = lerp(tailPts[seg][0], tailPts[seg + 1][0], lt) + m.v * 3.4;
          const ty = lerp(tailPts[seg][1], tailPts[seg + 1][1], lt) + m.v * 3.4;
          return toWorld(tx, ty);
        }
        if (m.region === "head") {
          return toWorld(headX + Math.cos(m.a) * m.rad * 7.2, headY + Math.sin(m.a) * m.rad * 6.2);
        }
        return toWorld(
          lerp(-1, -0.5, sit) + Math.cos(m.a) * m.rad * 11.4,
          lerp(-13.5, -9.5, sit + curl * 0.5) + Math.sin(m.a) * m.rad * 6.0,
        );
      },
      sprAmber,
      sprGold,
      glowBoost,
    );
  }

  function reactToTap(clientX, clientY) {
    if (reduced || !w || document.documentElement.dataset.intro) return;
    const wb = world.getBoundingClientRect();
    const x = clientX - wb.left;
    const y = clientY - wb.top;
    if (y < meadowTop - 60 || y > meadowBottom + 24) return;
    for (const a of animals) {
      if (!unlockedKinds[a.kind] || (a.reveal ?? 0) < 0.4) continue;
      const ay = snowY(a.depth);
      const hitR = a.kind === "deer" ? 46 : 34;
      const hitY = ay - (a.kind === "deer" ? 26 : 15);
      if (Math.hypot(x - a.x, y - hitY) <= hitR) {
        if (a.kind === "bunny") {
          const dest = pickTarget(a);
          const hopX = lerp(a.x, dest.x, 0.42);
          startBunnyHop(a, hopX, a.depth, 1, true);
        } else if (a.kind === "deer") {
          a.state = "admire";
          a.facing = treeX >= a.x ? 1 : -1;
          a.bloomAmt = 1;
          a.timer = rand(3.5, 5.5);
          emitRipple(a.x, ay, 28 * depthScale(a.depth), "gold");
          for (let i = 0; i < 10; i++) {
            emitTrail(
              a.x + rand(-14, 14),
              ay - rand(24, 48),
              rand(-14, 14),
              -rand(18, 36),
              rand(1.0, 1.8),
              rand(1.0, 1.8),
              "gold",
              i < 3,
            );
          }
        } else if (a.kind === "fox") {
          emitRipple(a.x, ay, 22 * depthScale(a.depth), "amber");
          if (a.state === "curl_nap") {
            a.state = "sit";
            a.facing = treeX >= a.x ? 1 : -1;
            a.timer = rand(3.5, 5.5);
          } else {
            const dest = pickTarget(a);
            a.state = "trot";
            a.tx = dest.x;
            a.tDepth = dest.depth;
            a.facing = dest.x >= a.x ? 1 : -1;
          }
        }
        return;
      }
    }
  }

  function animate(ms) {
    requestAnimationFrame(animate);
    if (document.hidden || !w) return;
    if (ms - lastMs < (mobile ? 32 : 24)) return;
    const dt = Math.min(0.05, (ms - lastMs) / 1000 || 0.016);
    lastMs = ms;
    time = ms / 1000;
    warmth = reduced ? targetWarmth : damp(warmth, targetWarmth, 2.5, dt);

    stepAnimals(dt);

    ctx.clearRect(0, 0, w, h);
    drawRipples();

    const ordered = [...animals].sort((a, b) => a.depth - b.depth);
    for (const a of ordered) {
      const rev = a.reveal ?? 0;
      if (rev < 0.015) continue;
      ctx.save();
      ctx.globalAlpha = rev;
      if (a.kind === "deer") drawDeer(a, dt);
      else if (a.kind === "bunny") drawBunny(a, dt);
      else if (a.kind === "fox") drawFox(a, dt);
      ctx.restore();
    }

    drawTrails(dt);
  }

  function init() {
    if (canvas) return;
    world = document.querySelector("main.world");
    canvas = document.getElementById("meadow-wildlife");
    scene = document.getElementById("scene");
    footer = document.querySelector("footer");
    daysNav = document.getElementById("days");
    if (!world || !canvas || !scene || !footer) return;
    ctx = canvas.getContext("2d");
    initSprites();
    layout();
    const ro = new ResizeObserver(layout);
    ro.observe(world);
    ro.observe(scene);
    ro.observe(footer);

    world.addEventListener("pointermove", (e) => {
      const wb = world.getBoundingClientRect();
      const nx = e.clientX - wb.left;
      const ny = e.clientY - wb.top;
      const dt = Math.max(0.008, performance.now() / 1000 - (pointer.lastAt || time));
      if (pointer.active) {
        const speed = Math.hypot(nx - pointer.x, ny - pointer.y) / dt;
        pointer.speed = Math.min(1200, speed);
      }
      pointer.x = nx;
      pointer.y = ny;
      pointer.active = true;
      pointer.lastAt = performance.now() / 1000;
      pointer.overInteractive = Boolean(e.target.closest("button, dialog, nav, a, input, textarea"));
    });
    world.addEventListener("pointerleave", () => {
      pointer.active = false;
      pointer.speed = 0;
    });
    world.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button, dialog, nav, a, input, textarea")) return;
      reactToTap(e.clientX, e.clientY);
    });
    requestAnimationFrame(animate);
  }

  function burstArrival(kind) {
    if (reduced || !w) return;
    const tint = kind === "bunny" ? "ice" : kind === "fox" ? "amber" : "gold";
    for (const a of animals) {
      if (a.kind !== kind) continue;
      const ay = snowY(a.depth);
      a.bloomAmt = 1;
      emitRipple(a.x, ay, (kind === "deer" ? 36 : 26) * depthScale(a.depth), tint);
      for (let i = 0; i < 14; i++) {
        const ang = (i / 14) * TAU + rand(-0.2, 0.2);
        const spd = rand(14, 38);
        emitTrail(
          a.x + rand(-10, 10),
          ay - rand(10, kind === "deer" ? 42 : 24),
          Math.cos(ang) * spd,
          -rand(16, 42),
          rand(1.0, 2.0),
          rand(1.0, 1.8),
          tint,
          i % 3 === 0,
        );
      }
      if (kind === "bunny") {
        a.state = "stand_look";
        a.facing = treeX >= a.x ? 1 : -1;
        a.timer = rand(2.5, 4.0);
      } else if (kind === "deer") {
        a.state = "admire";
        a.facing = treeX >= a.x ? 1 : -1;
        a.timer = rand(4.5, 6.5);
      } else if (kind === "fox") {
        a.state = "sit";
        a.facing = treeX >= a.x ? 1 : -1;
        a.timer = rand(3.5, 5.5);
      }
    }
  }

  window.beaconWildlife = {
    init,
    setLightLevel(count) {
      targetWarmth = clamp(count / 7);
    },
    setUnlocked(litSet, animateNew = true) {
      const next = {
        bunny: Boolean(litSet && litSet.has(0)),
        fox: Boolean(litSet && litSet.has(1)),
        deer: Boolean(litSet && litSet.has(2)),
      };
      for (const kind of ["bunny", "fox", "deer"]) {
        const was = unlockedKinds[kind];
        unlockedKinds[kind] = next[kind];
        if (!unlocksInitialized || !animateNew) {
          for (const a of animals) {
            if (a.kind === kind) a.reveal = next[kind] ? 1 : 0;
          }
        } else if (!was && next[kind]) {
          burstArrival(kind);
        }
      }
      unlocksInitialized = true;
    },
    getAnchor(kind) {
      const a = animals.find((it) => it.kind === kind);
      if (!a || !w) return { x: w * 0.32, y: h * 0.78 };
      return { x: a.x, y: snowY(a.depth) - (kind === "deer" ? 18 : 10) };
    },
    celebrate() {
      if (reduced) return;
      for (const a of animals) {
        if (!unlockedKinds[a.kind]) continue;
        a.bloomAmt = 1;
        const ay = snowY(a.depth);
        const tint = a.kind === "bunny" ? "ice" : a.kind === "fox" ? "amber" : "gold";
        emitRipple(a.x, ay, 30 * depthScale(a.depth), tint);
        if (a.kind === "bunny") {
          const dest = pickTarget(a);
          startBunnyHop(a, lerp(a.x, dest.x, 0.35), a.depth, 1, true);
        } else if (a.kind === "deer") {
          a.state = "admire";
          a.facing = treeX >= a.x ? 1 : -1;
          a.timer = 6.5;
        } else if (a.kind === "fox") {
          a.state = "sit";
          a.facing = treeX >= a.x ? 1 : -1;
          a.timer = 6.5;
        }
      }
    },
    drawCard(targetCtx, cw, ch) {
      if (!targetCtx || !cw || !ch) return;
      if (!sprGold) initSprites();
      if (!animals.length) populate();
      const savedCtx = ctx,
        savedW = w,
        savedH = h,
        savedMobile = mobile,
        savedTop = meadowTop,
        savedBottom = meadowBottom;
      try {
        ctx = targetCtx;
        w = 1360;
        h = ch;
        mobile = false;
        meadowTop = ch * 0.905;
        meadowBottom = ch * 0.978;

        // Art-directed foreground snowfield poses flanking the centered postcard pine tree
        const specs = [
          { kind: "fox",   x: cw * 0.145, depth: 0.68, facing: 1,  sizeMul: 1.12 },
          { kind: "bunny", x: cw * 0.255, depth: 0.85, facing: 1,  sizeMul: 1.02 },
          { kind: "bunny", x: cw * 0.745, depth: 0.88, facing: -1, sizeMul: 0.86 },
          { kind: "deer",  x: cw * 0.855, depth: 0.56, facing: -1, sizeMul: 1.18 },
        ];
        let bunnySeen = 0;
        const cardAnimals = [];
        for (const sp of specs) {
          if (!unlockedKinds[sp.kind]) continue;
          let src;
          if (sp.kind === "bunny") {
            const bunnies = animals.filter((a) => a.kind === "bunny");
            src = bunnies[bunnySeen % bunnies.length];
            bunnySeen++;
          } else {
            src = animals.find((a) => a.kind === sp.kind);
          }
          if (!src) continue;
          cardAnimals.push({
            ...src,
            x: sp.x,
            depth: sp.depth,
            facing: sp.facing,
            flipScale: sp.facing,
            sizeMul: sp.sizeMul,
            strideAmp: 0,
            trotAmp: 0,
            grazeAmt: 0,
            curlAmt: 0,
            sitAmt: sp.kind === "fox" ? 1 : 0,
            standAmt: sp.kind === "bunny" && sp.sizeMul < 0.95 ? 1 : 0,
            state: sp.kind === "deer" ? "admire" : sp.kind === "fox" ? "sit" : "sit",
            bloomAmt: 0.55,
            motes: src.motes.map((m) => ({ ...m, x: null, y: null })),
          });
        }
        cardAnimals.sort((a, b) => a.depth - b.depth);
        for (const a of cardAnimals) {
          if (a.kind === "deer") drawDeer(a, 0);
          else if (a.kind === "bunny") drawBunny(a, 0);
          else if (a.kind === "fox") drawFox(a, 0);
        }
      } finally {
        ctx = savedCtx;
        w = savedW;
        h = savedH;
        mobile = savedMobile;
        meadowTop = savedTop;
        meadowBottom = savedBottom;
      }
    },
    onIgnite() {
      if (reduced) return;
      for (const a of animals) {
        if (!unlockedKinds[a.kind]) continue;
        a.bloomAmt = 0.85;
        if (a.kind === "deer") {
          a.state = "admire";
          a.facing = treeX >= a.x ? 1 : -1;
          a.timer = rand(4.0, 6.5);
        } else if (a.kind === "bunny" && a.state !== "hop") {
          a.state = "stand_look";
          a.facing = treeX >= a.x ? 1 : -1;
          a.timer = rand(2.8, 4.5);
        } else if (a.kind === "fox") {
          a.state = "sit";
          a.facing = treeX >= a.x ? 1 : -1;
          a.timer = rand(4.0, 6.5);
        }
      }
    },
  };

  // Self-initialize reliably even if beacon.js is cached or deferred in an external browser.
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
