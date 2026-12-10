(() => {
  "use strict";
  const TAU = Math.PI * 2;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const get = (id) => document.getElementById(id);

  const NIGHT_META = [
    {
      date: "12 月 18 日",
      title: "第一夜",
      defaultNote: "「初雪兑现券」这个冬天，请你喝一杯你最想喝的热饮，随时生效。",
    },
    {
      date: "12 月 19 日",
      title: "第二夜",
      defaultNote: "「暖灯小笺」天冷了，记得多穿一点；今晚所有的好梦都分你一半。",
    },
    {
      date: "12 月 20 日",
      title: "第三夜",
      defaultNote: "「摘星兑现券」陪你去散一次没有目的地的冬夜散步，听你想听的歌。",
    },
    {
      date: "12 月 21 日",
      title: "第四夜",
      defaultNote: "「冬至暖愿」漫长的黑夜过完今晚就开始变短，以后的日子都会更亮一点。",
    },
    {
      date: "12 月 22 日",
      title: "第五夜",
      defaultNote: "「雪落小笺」不管今年有多匆忙，你已经把日子过得很闪亮了。",
    },
    {
      date: "12 月 23 日",
      title: "第六夜",
      defaultNote: "「烛光兑现券」由你指定一顿温暖的冬日晚餐，时间和地点都听你的。",
    },
    {
      date: "12 月 24 日",
      title: "第七夜",
      defaultNote:
        "亲爱的你：\n\n七盏灯都为你点亮了。谢谢你陪我走过这一年的晴天与落雪，愿接下来的每一个冬天，你身边都有暖灯、热茶和一直亮着的星星。\n\nMerry Christmas.",
    },
  ];

  const NOTES_KEY = "seven-nights-custom-notes-v1";
  const FINALE_KEY = "seven-nights-custom-finale-v1";

  function readLS(k) {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  }
  function saveLS(k, v) {
    try {
      localStorage.setItem(k, v);
    } catch {}
  }

  function getSavedCustomNotes() {
    let arr = [];
    try {
      const parsed = JSON.parse(readLS(NOTES_KEY) || "[]");
      if (Array.isArray(parsed)) arr = parsed;
    } catch {}
    return Array.from({ length: 6 }, (_, i) =>
      typeof arr[i] === "string" ? arr[i].trim().slice(0, 80) : "",
    );
  }
  function getSavedCustomFinale() {
    return (readLS(FINALE_KEY) || "").trim().slice(0, 240);
  }
  function saveCustomKeepsakes(notes, finale) {
    const cleanNotes = Array.from({ length: 6 }, (_, i) =>
      typeof notes?.[i] === "string" ? notes[i].trim().slice(0, 80) : "",
    );
    const cleanFinale = typeof finale === "string" ? finale.trim().slice(0, 240) : "";
    saveLS(NOTES_KEY, JSON.stringify(cleanNotes));
    saveLS(FINALE_KEY, cleanFinale);
  }
  function resolveNote(night) {
    if (night === 6) {
      const fromGift = typeof window.beaconGift?.finaleLetter === "string"
        ? window.beaconGift.finaleLetter.trim()
        : "";
      if (fromGift) return fromGift;
      const fromLocal = getSavedCustomFinale();
      if (fromLocal) return fromLocal;
      return NIGHT_META[6].defaultNote;
    }
    const giftNotes = Array.isArray(window.beaconGift?.notes) ? window.beaconGift.notes : null;
    const fromGift = typeof giftNotes?.[night] === "string" ? giftNotes[night].trim() : "";
    if (fromGift) return fromGift;
    const fromLocal = getSavedCustomNotes()[night];
    if (fromLocal) return fromLocal;
    return NIGHT_META[night]?.defaultNote || "";
  }

  // ---- Gentle Web Audio Celesta / Music Box Synthesizer ----
  let audioCtx = null;
  let muted = false;
  function ensureAudio() {
    if (muted) return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!audioCtx) {
      try {
        audioCtx = new AC();
      } catch {
        return null;
      }
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }
  function playChime(freq, gainPeak = 0.14, duration = 1.15, delay = 0) {
    const ac = ensureAudio();
    if (!ac) return;
    const t0 = ac.currentTime + delay;
    const master = ac.createGain();
    master.gain.setValueAtTime(0.0001, t0);
    master.gain.linearRampToValueAtTime(gainPeak, t0 + 0.012);
    master.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    master.connect(ac.destination);

    // Pure celesta fundamental + delicate bell harmonic
    const osc1 = ac.createOscillator();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(freq, t0);
    osc1.connect(master);
    osc1.start(t0);
    osc1.stop(t0 + duration + 0.03);

    const g2 = ac.createGain();
    g2.gain.setValueAtTime(0.28, t0);
    g2.gain.exponentialRampToValueAtTime(0.001, t0 + duration * 0.45);
    const osc2 = ac.createOscillator();
    osc2.type = "triangle";
    osc2.frequency.setValueAtTime(freq * 2, t0);
    osc2.connect(g2);
    g2.connect(master);
    osc2.start(t0);
    osc2.stop(t0 + duration * 0.5);

    const g3 = ac.createGain();
    g3.gain.setValueAtTime(0.09, t0);
    g3.gain.exponentialRampToValueAtTime(0.001, t0 + duration * 0.22);
    const osc3 = ac.createOscillator();
    osc3.type = "sine";
    osc3.frequency.setValueAtTime(freq * 3, t0);
    osc3.connect(g3);
    g3.connect(master);
    osc3.start(t0);
    osc3.stop(t0 + duration * 0.25);
  }
  function playShimmerChord(notes = [523.25, 659.25, 783.99, 987.77]) {
    notes.forEach((f, i) => playChime(f, 0.09, 1.35, i * 0.055));
  }

  // ---- Warm Acoustic Grand Piano Synthesizer (for Night 7 in original Db Major) ----
  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }
  function playPianoNote(midi, velocity = 0.24, duration = 2.15, delay = 0) {
    const ac = ensureAudio();
    if (!ac) return;
    const freq = midiToFreq(midi);
    const t0 = ac.currentTime + delay;

    // Low-pass filter mimics warm felt-hammer brightness decaying into mellow string sustain
    const filter = ac.createBiquadFilter();
    filter.type = "lowpass";
    const peakCut = Math.min(6800, freq * 7.5);
    filter.frequency.setValueAtTime(peakCut, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(520, freq * 2.1), t0 + 0.55);
    filter.Q.value = 0.7;

    const env = ac.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(velocity, t0 + 0.008);
    env.gain.exponentialRampToValueAtTime(velocity * 0.42, t0 + 0.28);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    filter.connect(env);
    env.connect(ac.destination);

    // Rich acoustic piano harmonic stack with slight unison string detuning
    const partials = [
      { mul: 1,      type: "triangle", gain: 0.62, dur: duration },
      { mul: 1.0009, type: "sine",     gain: 0.44, dur: duration },
      { mul: 2.001,  type: "sine",     gain: 0.26, dur: duration * 0.62 },
      { mul: 3.003,  type: "sine",     gain: 0.11, dur: duration * 0.36 },
      { mul: 4.006,  type: "sine",     gain: 0.045, dur: duration * 0.22 },
    ];
    for (const p of partials) {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = p.type;
      osc.frequency.setValueAtTime(freq * p.mul, t0);
      g.gain.setValueAtTime(p.gain, t0);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + p.dur);
      osc.connect(g);
      g.connect(filter);
      osc.start(t0);
      osc.stop(t0 + p.dur + 0.04);
    }
  }

  // ---- Painterly Festive Sticker Sprites (for Night 6 & persistent tree decor) ----
  const STICKER_DEFS = [
    { id: "stocking", label: "圣诞袜" },
    { id: "gingerbread", label: "姜饼人" },
    { id: "bell", label: "暖金铃" },
    { id: "scarf", label: "红围巾" },
    { id: "cocoa", label: "热可可" },
    { id: "snowglobe", label: "水晶球" },
    { id: "candy", label: "拐杖糖" },
    { id: "letter", label: "星信封" },
  ];
  const stickerSprites = new Map();

  function buildStickerSprite(id) {
    const size = 96;
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d");
    g.translate(size / 2, size / 2);

    // Subtle warm backing glow so stickers feel integrated with the glowing tree
    const aura = g.createRadialGradient(0, 0, 4, 0, 0, 44);
    aura.addColorStop(0, "rgba(255, 228, 168, 0.34)");
    aura.addColorStop(0.6, "rgba(244, 190, 108, 0.1)");
    aura.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = aura;
    g.beginPath();
    g.arc(0, 0, 44, 0, TAU);
    g.fill();

    // Soft drop shadow
    g.shadowColor = "rgba(8, 16, 32, 0.55)";
    g.shadowBlur = 7;
    g.shadowOffsetY = 3;

    if (id === "stocking") {
      // Gold loop
      g.strokeStyle = "#f2cf84";
      g.lineWidth = 2.6;
      g.beginPath();
      g.arc(10, -28, 6, 0, TAU);
      g.stroke();
      // Velvet crimson boot
      const rg = g.createLinearGradient(-16, -22, 18, 28);
      rg.addColorStop(0, "#df4852");
      rg.addColorStop(0.6, "#b82b38");
      rg.addColorStop(1, "#7b1824");
      g.fillStyle = rg;
      g.beginPath();
      g.moveTo(-10, -20);
      g.lineTo(14, -20);
      g.lineTo(14, 12);
      g.quadraticCurveTo(14, 28, -2, 30);
      g.lineTo(-16, 30);
      g.quadraticCurveTo(-28, 30, -26, 17);
      g.quadraticCurveTo(-24, 7, -10, 7);
      g.closePath();
      g.fill();
      // Gold toe & heel patches
      g.shadowColor = "transparent";
      g.fillStyle = "#f4cf86";
      g.beginPath();
      g.arc(-18, 20, 7.5, Math.PI * 0.45, Math.PI * 1.55);
      g.fill();
      // Fluffy cream cuff
      const cg = g.createLinearGradient(-14, -27, 16, -12);
      cg.addColorStop(0, "#fffdf6");
      cg.addColorStop(1, "#e8d8bd");
      g.fillStyle = cg;
      g.beginPath();
      g.roundRect(-14, -26, 32, 13, 6);
      g.fill();
      // Tiny holly leaf & berry
      g.fillStyle = "#488f59";
      g.beginPath();
      g.ellipse(6, -13, 6, 3.2, -0.45, 0, TAU);
      g.ellipse(12, -11, 5.5, 3, 0.45, 0, TAU);
      g.fill();
      g.fillStyle = "#e83f4a";
      g.beginPath();
      g.arc(9, -13, 2.8, 0, TAU);
      g.fill();
    } else if (id === "gingerbread") {
      const bg = g.createRadialGradient(-6, -10, 4, 0, 4, 34);
      bg.addColorStop(0, "#e2a25c");
      bg.addColorStop(0.65, "#bc7433");
      bg.addColorStop(1, "#8b4d1d");
      g.fillStyle = bg;
      // Arms & legs
      g.lineCap = "round";
      g.strokeStyle = bg;
      g.lineWidth = 11;
      g.beginPath();
      g.moveTo(-22, 0);
      g.lineTo(22, 0);
      g.moveTo(-9, 14);
      g.lineTo(-14, 27);
      g.moveTo(9, 14);
      g.lineTo(14, 27);
      g.stroke();
      // Torso & round head
      g.beginPath();
      g.ellipse(0, 7, 12.5, 14, 0, 0, TAU);
      g.fill();
      g.beginPath();
      g.arc(0, -14, 13.5, 0, TAU);
      g.fill();
      g.shadowColor = "transparent";
      // Icing squiggles & smile
      g.strokeStyle = "#fff9ed";
      g.lineWidth = 2.2;
      g.beginPath();
      g.moveTo(-21, -2);
      g.lineTo(-16, 2);
      g.moveTo(21, -2);
      g.lineTo(16, 2);
      g.stroke();
      // Eyes & rosy cheeks
      g.fillStyle = "#2b1912";
      g.beginPath();
      g.arc(-4.6, -16, 2.1, 0, TAU);
      g.arc(4.6, -16, 2.1, 0, TAU);
      g.fill();
      g.fillStyle = "#ffffff";
      g.beginPath();
      g.arc(-3.9, -16.7, 0.8, 0, TAU);
      g.arc(5.3, -16.7, 0.8, 0, TAU);
      g.fill();
      g.fillStyle = "rgba(242, 120, 128, 0.55)";
      g.beginPath();
      g.arc(-7.5, -12.5, 2.6, 0, TAU);
      g.arc(7.5, -12.5, 2.6, 0, TAU);
      g.fill();
      g.strokeStyle = "#fff8eb";
      g.lineWidth = 1.9;
      g.beginPath();
      g.arc(0, -12.5, 4.8, 0.2, Math.PI - 0.2);
      g.stroke();
      // Cute bowtie & candy buttons
      g.fillStyle = "#d93d4a";
      g.beginPath();
      g.moveTo(0, -1.5);
      g.lineTo(-7, -5);
      g.lineTo(-7, 2);
      g.closePath();
      g.moveTo(0, -1.5);
      g.lineTo(7, -5);
      g.lineTo(7, 2);
      g.closePath();
      g.fill();
      g.fillStyle = "#fff4cf";
      g.beginPath();
      g.arc(0, 6.5, 2.5, 0, TAU);
      g.arc(0, 14, 2.5, 0, TAU);
      g.fill();
    } else if (id === "bell") {
      // Twin golden bells
      const drawBell = (rot, ox, oy) => {
        g.save();
        g.translate(ox, oy);
        g.rotate(rot);
        const bg = g.createLinearGradient(-12, -10, 14, 14);
        bg.addColorStop(0, "#fff4c6");
        bg.addColorStop(0.42, "#f0c268");
        bg.addColorStop(1, "#a66c24");
        g.fillStyle = bg;
        g.beginPath();
        g.moveTo(-7, -14);
        g.quadraticCurveTo(-13, 2, -16, 11);
        g.quadraticCurveTo(0, 17, 16, 11);
        g.quadraticCurveTo(13, 2, 7, -14);
        g.quadraticCurveTo(0, -20, -7, -14);
        g.closePath();
        g.fill();
        g.shadowColor = "transparent";
        g.fillStyle = "#fff3ca";
        g.beginPath();
        g.arc(0, 14.5, 4.2, 0, TAU);
        g.fill();
        g.fillStyle = "rgba(255,255,255,0.55)";
        g.beginPath();
        g.ellipse(-5, -2, 2.4, 7.5, -0.18, 0, TAU);
        g.fill();
        g.restore();
      };
      drawBell(-0.34, -9, 6);
      drawBell(0.32, 10, 5);
      // Ruby ribbon bow on top
      g.fillStyle = "#d93c49";
      g.beginPath();
      g.ellipse(-10, -14, 10, 5.5, -0.35, 0, TAU);
      g.ellipse(10, -14, 10, 5.5, 0.35, 0, TAU);
      g.fill();
      g.fillStyle = "#f25f6a";
      g.beginPath();
      g.arc(0, -13, 4.8, 0, TAU);
      g.fill();
    } else if (id === "scarf") {
      const sg = g.createLinearGradient(-24, -18, 24, 24);
      sg.addColorStop(0, "#df4650");
      sg.addColorStop(1, "#a0222f");
      g.fillStyle = sg;
      // Hanging tails
      g.beginPath();
      g.roundRect(-17, -2, 13, 30, 5);
      g.roundRect(2, 0, 13, 24, 5);
      g.fill();
      // Neck wrap loop
      g.beginPath();
      g.roundRect(-24, -17, 48, 19, 9);
      g.fill();
      g.shadowColor = "transparent";
      // Cream & gold knit stripes
      g.fillStyle = "#fae7c4";
      g.fillRect(-17, 16, 13, 3.5);
      g.fillRect(2, 13, 13, 3.5);
      g.fillStyle = "#f2c873";
      g.fillRect(-17, 21, 13, 2);
      g.fillRect(2, 18, 13, 2);
      g.strokeStyle = "rgba(255, 242, 214, 0.55)";
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(-16, -15);
      g.lineTo(-16, 1);
      g.moveTo(14, -15);
      g.lineTo(14, 1);
      g.stroke();
      // Fringe
      g.strokeStyle = "#fae7c4";
      g.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        g.beginPath();
        g.moveTo(-15 + i * 3, 27);
        g.lineTo(-15 + i * 3, 33);
        g.moveTo(4 + i * 3, 23);
        g.lineTo(4 + i * 3, 29);
        g.stroke();
      }
    } else if (id === "cocoa") {
      // Steam wisps
      g.shadowColor = "transparent";
      g.strokeStyle = "rgba(255, 248, 234, 0.72)";
      g.lineWidth = 2.2;
      g.lineCap = "round";
      for (const sx of [-7, 2, 10]) {
        g.beginPath();
        g.moveTo(sx, -15);
        g.quadraticCurveTo(sx - 4, -22, sx + 1, -28);
        g.stroke();
      }
      g.shadowColor = "rgba(8, 16, 32, 0.55)";
      // Handle
      g.strokeStyle = "#f3e5cf";
      g.lineWidth = 5.5;
      g.beginPath();
      g.arc(17, 5, 10, -Math.PI * 0.45, Math.PI * 0.45);
      g.stroke();
      // Mug body
      const mg = g.createLinearGradient(-18, -10, 18, 24);
      mg.addColorStop(0, "#fff8eb");
      mg.addColorStop(0.55, "#e6d2b5");
      mg.addColorStop(1, "#c4ab89");
      g.fillStyle = mg;
      g.beginPath();
      g.roundRect(-20, -10, 36, 34, [4, 4, 12, 12]);
      g.fill();
      g.shadowColor = "transparent";
      // Cocoa top + marshmallows
      g.fillStyle = "#6c3921";
      g.beginPath();
      g.ellipse(-2, -9, 16, 4.8, 0, 0, TAU);
      g.fill();
      g.fillStyle = "#fffdf8";
      for (const [mx, my] of [[-9, -10], [-1, -11.5], [7, -9.5]]) {
        g.beginPath();
        g.roundRect(mx - 4, my - 3.5, 8, 6, 2.5);
        g.fill();
      }
      // Gold star print on mug
      g.fillStyle = "#d99b44";
      g.beginPath();
      g.moveTo(-2, 0);
      g.lineTo(0.8, 5.5);
      g.lineTo(6.5, 6.2);
      g.lineTo(2, 10);
      g.lineTo(3.2, 15.5);
      g.lineTo(-2, 12.6);
      g.lineTo(-7.2, 15.5);
      g.lineTo(-6, 10);
      g.lineTo(-10.5, 6.2);
      g.lineTo(-4.8, 5.5);
      g.closePath();
      g.fill();
    } else if (id === "snowglobe") {
      // Base
      const bg = g.createLinearGradient(-18, 16, 18, 30);
      bg.addColorStop(0, "#b8793e");
      bg.addColorStop(0.5, "#82491f");
      bg.addColorStop(1, "#572e12");
      g.fillStyle = bg;
      g.beginPath();
      g.moveTo(-16, 14);
      g.lineTo(16, 14);
      g.lineTo(21, 29);
      g.lineTo(-21, 29);
      g.closePath();
      g.fill();
      // Glass dome
      const dg = g.createRadialGradient(-8, -12, 3, 0, -4, 26);
      dg.addColorStop(0, "rgba(224, 245, 255, 0.92)");
      dg.addColorStop(0.5, "rgba(116, 174, 232, 0.72)");
      dg.addColorStop(1, "rgba(42, 74, 130, 0.88)");
      g.fillStyle = dg;
      g.beginPath();
      g.arc(0, -4, 23, 0, TAU);
      g.fill();
      g.shadowColor = "transparent";
      // Tiny snow floor & pine inside
      g.fillStyle = "#eef6ff";
      g.beginPath();
      g.arc(0, -4, 21.5, 0.28, Math.PI - 0.28);
      g.fill();
      g.fillStyle = "#2d6a54";
      g.beginPath();
      g.moveTo(0, -18);
      g.lineTo(10, 6);
      g.lineTo(-10, 6);
      g.closePath();
      g.fill();
      // Gold star & snow dots
      g.fillStyle = "#ffe59c";
      g.beginPath();
      g.arc(0, -19, 2.5, 0, TAU);
      g.fill();
      g.fillStyle = "#ffffff";
      for (const [sx, sy, sr] of [[-11, -12, 1.4], [10, -14, 1.5], [-13, -1, 1.2], [12, -3, 1.3], [6, -7, 1.1]]) {
        g.beginPath();
        g.arc(sx, sy, sr, 0, TAU);
        g.fill();
      }
      // Glass specular highlight
      g.strokeStyle = "rgba(255,255,255,0.68)";
      g.lineWidth = 2.4;
      g.lineCap = "round";
      g.beginPath();
      g.arc(0, -4, 18.5, -Math.PI * 0.78, -Math.PI * 0.48);
      g.stroke();
    } else if (id === "candy") {
      g.rotate(-0.22);
      g.lineCap = "round";
      g.strokeStyle = "#fff8ee";
      g.lineWidth = 11.5;
      g.beginPath();
      g.moveTo(4, 27);
      g.lineTo(4, -10);
      g.arc(-7, -10, 11, 0, Math.PI, true);
      g.stroke();
      g.shadowColor = "transparent";
      g.strokeStyle = "#df3c48";
      g.lineWidth = 11.5;
      g.setLineDash([7, 8]);
      g.beginPath();
      g.moveTo(4, 27);
      g.lineTo(4, -10);
      g.arc(-7, -10, 11, 0, Math.PI, true);
      g.stroke();
      g.setLineDash([]);
      // Gold bow
      g.fillStyle = "#f2c66d";
      g.beginPath();
      g.ellipse(-3, 5, 7, 3.6, -0.35, 0, TAU);
      g.ellipse(11, 5, 7, 3.6, 0.35, 0, TAU);
      g.fill();
    } else {
      // Starlight mini envelope
      const eg = g.createLinearGradient(-22, -16, 22, 18);
      eg.addColorStop(0, "#fff8e6");
      eg.addColorStop(1, "#e2caa0");
      g.fillStyle = eg;
      g.beginPath();
      g.roundRect(-24, -15, 48, 32, 5);
      g.fill();
      g.shadowColor = "transparent";
      g.strokeStyle = "#c8a774";
      g.lineWidth = 1.8;
      g.beginPath();
      g.moveTo(-22, -13);
      g.lineTo(0, 4);
      g.lineTo(22, -13);
      g.stroke();
      // Wax seal
      g.fillStyle = "#c93844";
      g.beginPath();
      g.arc(0, 3, 7, 0, TAU);
      g.fill();
      g.fillStyle = "#ffe5a1";
      g.beginPath();
      g.arc(0, 3, 2.4, 0, TAU);
      g.fill();
    }

    return c;
  }

  function getStickerSprite(id) {
    if (!stickerSprites.has(id)) stickerSprites.set(id, buildStickerSprite(id));
    return stickerSprites.get(id);
  }

  // ---- Persistent Sky Magic + Placed Tree Stickers ----
  let world, skyCanvas, skyCtx, treeCanvas, stickerLayer;
  let stage, rCanvas, rCtx, hudTitle, hudHint, hudSkip, hudClose, stickerTray, stickerDoneBtn, stickerUndoBtn, stickerTrayList;
  let sw = 0, sh = 0, sRatio = 1, mobile = false;
  let skyTime = 0, lastSkyMs = 0, lastRitualMs = 0;
  let rRectLeft = 0, rRectTop = 0;

  let currentStorageKey = "seven-nights-default";
  let currentLit = new Set();
  let placedStickers = [];
  let onReplayCallback = null;

  const skyLanterns = [];
  const shootingStars = [];
  const skyComets = [];
  let nextMeteorAt = 4.5;

  // Real Virgo (处女座) J2000 astronomical sky projection (East/higher RA on left, North/higher Dec on top; true 1:1 angular aspect ratio)
  const VIRGO_STARS = [
    { id: "beta",   name: "右执法",  x: 1.000, y: 0.209, mag: 3.59, tint: "warm"  }, // 0 Zavijava
    { id: "eta",    name: "左执法",  x: 0.834, y: 0.265, mag: 3.89, tint: "ice"   }, // 1 Zaniah
    { id: "gamma",  name: "东上相",  x: 0.710, y: 0.283, mag: 2.74, tint: "pearl" }, // 2 Porrima
    { id: "delta",  name: "东次相",  x: 0.630, y: 0.172, mag: 3.39, tint: "warm"  }, // 3 Auva
    { id: "eps",    name: "东次将",  x: 0.593, y: 0.000, mag: 2.83, tint: "gold"  }, // 4 Vindemiatrix (G8 yellow giant)
    { id: "alpha",  name: "角宿一",  x: 0.462, y: 0.504, mag: 0.98, tint: "spica" }, // 5 Spica (B1 brilliant blue-white)
    { id: "zeta",   name: "角宿二",  x: 0.408, y: 0.263, mag: 3.38, tint: "ice"   }, // 6 Heze
    { id: "tau",    name: "τ",      x: 0.254, y: 0.215, mag: 4.26, tint: "ice"   }, // 7 Tau Vir
    { id: "v109",   name: "109",    x: 0.000, y: 0.207, mag: 3.73, tint: "ice"   }, // 8 109 Vir
    { id: "iota",   name: "亢宿一",  x: 0.172, y: 0.386, mag: 4.08, tint: "warm"  }, // 9 Syrma
    { id: "mu",     name: "亢宿四",  x: 0.018, y: 0.379, mag: 3.88, tint: "warm"  }, // 10 Mu Vir
  ];
  // Canonical IAU / Stellarium Virgo stick-figure edges
  const VIRGO_EDGES = [
    [0, 1], [1, 2],         // Western head/shoulder: Zavijava - Zaniah - Porrima
    [2, 3], [3, 4],         // Raised arm: Porrima - Auva - Vindemiatrix
    [3, 6],                 // Upper torso: Auva - Heze
    [2, 5], [5, 6],         // Iconic Spica diamond: Porrima - Spica - Heze
    [6, 7], [7, 8],         // Eastern upper branch: Heze - Tau - 109 Vir
    [6, 9], [9, 10],        // Eastern lower robe/foot: Heze - Syrma - Mu Vir
  ];
  // 7-step stargazing ritual sequence ending on Spica (角宿一)
  const VIRGO_STEPS = [
    { tap: 0, stars: [0],      edges: [] },
    { tap: 2, stars: [1, 2],   edges: [0, 1] },
    { tap: 4, stars: [3, 4],   edges: [2, 3] },
    { tap: 6, stars: [6],      edges: [4] },
    { tap: 8, stars: [7, 8],   edges: [7, 8] },
    { tap: 10, stars: [9, 10], edges: [9, 10] },
    { tap: 5, stars: [5],      edges: [5, 6] },
  ];

  function virgoPoints() {
    // Preserve true 1:1 astronomical aspect ratio (1.000 x 0.504) with gentle natural sky tilt
    const boxW = mobile ? Math.min(sw * 0.84, 340) : Math.min(sw * 0.44, sh * 0.54);
    const ox = mobile ? (sw - boxW) * 0.5 : Math.max(sw * 0.065, 42);
    const oy = mobile ? Math.max(sh * 0.16, 106) : Math.max(sh * 0.145, 112);
    const tilt = -0.075; // subtle rising angle over the Alpine ridge
    const cosT = Math.cos(tilt), sinT = Math.sin(tilt);
    const cx = 0.5, cy = 0.25;
    return VIRGO_STARS.map((s) => {
      const dx = (s.x - cx) * boxW;
      const dy = (s.y - cy) * boxW;
      return [
        ox + cx * boxW + dx * cosT - dy * sinT,
        oy + cy * boxW + dx * sinT + dy * cosT,
      ];
    });
  }

  function drawGappedStarLine(c, x1, y1, x2, y2, gap1, gap2, alpha, tint = "silver") {
    const dx = x2 - x1, dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    if (dist <= gap1 + gap2 + 2) return;
    const ux = dx / dist, uy = dy / dist;
    const ax = x1 + ux * gap1, ay = y1 + uy * gap1;
    const bx = x2 - ux * gap2, by = y2 - uy * gap2;
    const grad = c.createLinearGradient(ax, ay, bx, by);
    const rgb = tint === "gold" ? "246, 224, 174" : "202, 224, 255";
    grad.addColorStop(0, `rgba(${rgb}, ${alpha * 0.22})`);
    grad.addColorStop(0.28, `rgba(${rgb}, ${alpha})`);
    grad.addColorStop(0.72, `rgba(${rgb}, ${alpha})`);
    grad.addColorStop(1, `rgba(${rgb}, ${alpha * 0.22})`);
    c.strokeStyle = grad;
    c.beginPath();
    c.moveTo(ax, ay);
    c.lineTo(bx, by);
    c.stroke();
  }

  function drawCelestialStar(c, x, y, star, t, idx, intensity = 1) {
    // Apparent magnitude -> natural star size (Spica 0.98 brightest, fainter stars delicate pinpoints)
    const magNorm = clamp((4.5 - star.mag) / 3.6, 0.18, 1);
    const tw = reduced ? 0.88 : 0.72 + 0.28 * Math.sin(t * (1.8 + (idx % 4) * 0.45) + idx * 1.7);
    const coreR = (1.05 + magNorm * 1.75) * (0.85 + 0.15 * intensity);
    const haloR = (4.8 + magNorm * 11.5) * (0.72 + 0.28 * tw) * intensity;

    let innerCol = "rgba(246, 250, 255, ";
    let midCol = "rgba(182, 214, 255, ";
    if (star.tint === "spica") {
      innerCol = "rgba(240, 248, 255, ";
      midCol = "rgba(156, 206, 255, ";
    } else if (star.tint === "gold") {
      innerCol = "rgba(255, 248, 226, ";
      midCol = "rgba(248, 210, 138, ";
    } else if (star.tint === "warm") {
      innerCol = "rgba(255, 250, 238, ";
      midCol = "rgba(232, 214, 182, ";
    }

    c.save();
    c.globalCompositeOperation = "screen";
    const g = c.createRadialGradient(x, y, 0, x, y, haloR);
    g.addColorStop(0, innerCol + (0.92 * tw * intensity).toFixed(3) + ")");
    g.addColorStop(0.32, midCol + (0.42 * tw * intensity).toFixed(3) + ")");
    g.addColorStop(1, midCol + "0)");
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, haloR, 0, TAU);
    c.fill();

    // Fine 4-point optical diffraction spikes on primary bright stars (Spica, Porrima, Vindemiatrix)
    if (star.mag < 3.0) {
      const spikeLen = (star.mag < 1.5 ? 11.5 : 6.2) * (0.85 + 0.15 * tw) * intensity;
      c.globalAlpha = (star.mag < 1.5 ? 0.72 : 0.42) * tw * intensity;
      c.fillStyle = star.tint === "gold" ? "#fff2cf" : "#eaf5ff";
      c.fillRect(x - spikeLen, y - 0.42, spikeLen * 2, 0.84);
      c.fillRect(x - 0.42, y - spikeLen, 0.84, spikeLen * 2);
    }

    // Crisp pinpoint star nucleus
    c.globalAlpha = Math.min(1, (0.78 + 0.22 * tw) * intensity);
    c.fillStyle = "#ffffff";
    c.beginPath();
    c.arc(x, y, coreR, 0, TAU);
    c.fill();
    c.restore();
  }

  function stickerStorageKey(key) {
    return (key || "seven-nights") + "-stickers-v1";
  }
  function loadStickers(key) {
    try {
      const parsed = JSON.parse(readLS(stickerStorageKey(key)) || "[]");
      if (Array.isArray(parsed)) {
        return parsed
          .filter(
            (s) =>
              s &&
              STICKER_DEFS.some((d) => d.id === s.id) &&
              Number.isFinite(s.u) &&
              Number.isFinite(s.v),
          )
          .slice(0, 14);
      }
    } catch {}
    return [];
  }
  function saveStickers() {
    saveLS(stickerStorageKey(currentStorageKey), JSON.stringify(placedStickers));
  }
  function ensureStarterStickers() {
    if (placedStickers.length > 0) return;
    placedStickers = [
      { id: "stocking", u: -0.22, v: 0.49, rot: -0.1 },
      { id: "gingerbread", u: 0.21, v: 0.36, rot: 0.08 },
      { id: "bell", u: -0.04, v: 0.68, rot: -0.04 },
    ];
    saveStickers();
  }

  function renderPlacedStickers() {
    if (!stickerLayer) return;
    const m = window.beaconTree?.metrics?.();
    if (!m || !m.height) return;
    stickerLayer.replaceChildren();
    if (!currentLit.has(5) && !(active && active.night === 5)) return;
    const sz = Math.round(clamp(m.height * 0.082, 30, 52));
    for (const st of placedStickers) {
      const x = m.cx + st.u * m.radius;
      const y = m.foot - st.v * m.height;
      const el = document.createElement("canvas");
      el.className = "tree-sticker";
      el.width = 96;
      el.height = 96;
      el.style.width = sz + "px";
      el.style.height = sz + "px";
      el.style.left = x + "px";
      el.style.top = y + "px";
      el.style.setProperty("--rot", (st.rot || 0).toFixed(3) + "rad");
      el.getContext("2d").drawImage(getStickerSprite(st.id), 0, 0);
      stickerLayer.append(el);
    }
  }

  function drawSkyOnCard(targetCtx, cw, ch) {
    if (!targetCtx || !cw || !ch) return;
    targetCtx.save();

    // 1. Real Virgo (处女座) woven into upper-right twilight sky of the postcard (clear of upper-left title & tree spire)
    if (currentLit.has(2)) {
      const boxW = cw * 0.40;
      const ox = cw * 0.545;
      const oy = ch * 0.095;
      const tilt = -0.07;
      const cosT = Math.cos(tilt), sinT = Math.sin(tilt);
      const cx = 0.5, cy = 0.25;
      const pts = VIRGO_STARS.map((s) => {
        const dx = (s.x - cx) * boxW;
        const dy = (s.y - cy) * boxW;
        return [
          ox + cx * boxW + dx * cosT - dy * sinT,
          oy + cy * boxW + dx * sinT + dy * cosT,
        ];
      });
      targetCtx.save();
      targetCtx.lineWidth = 1.05;
      for (const [a, b] of VIRGO_EDGES) {
        const [x1, y1] = pts[a];
        const [x2, y2] = pts[b];
        const g1 = VIRGO_STARS[a].mag < 1.5 ? 14 : 8;
        const g2 = VIRGO_STARS[b].mag < 1.5 ? 14 : 8;
        drawGappedStarLine(targetCtx, x1, y1, x2, y2, g1, g2, 0.24, "silver");
      }
      targetCtx.restore();
      for (let i = 0; i < pts.length; i++) {
        drawCelestialStar(targetCtx, pts[i][0], pts[i][1], VIRGO_STARS[i], 1.2, i, 1.08);
      }
    }

    // 2. Sculpted 3D winter sky lanterns drifting gently on both sides of the pine tree
    if (currentLit.has(3)) {
      const lanterns = [
        [cw * 0.16, ch * 0.42, 1.05, 0.90],
        [cw * 0.26, ch * 0.29, 0.78, 0.80],
        [cw * 0.78, ch * 0.36, 1.12, 0.92],
        [cw * 0.88, ch * 0.25, 0.74, 0.78],
        [cw * 0.72, ch * 0.49, 0.86, 0.84],
      ];
      for (const [lx, ly, sc, al] of lanterns) {
        drawSkyLantern(targetCtx, lx, ly, sc, al, 0.25, 1.2);
      }
    }

    // 3. Delicate shooting stars when Night 6 or 7 is lit
    if (currentLit.has(5) || currentLit.has(6)) {
      const golden = currentLit.has(6);
      const streaks = golden
        ? [[cw * 0.74, ch * 0.14, -120, 56], [cw * 0.36, ch * 0.24, -88, 42]]
        : [[cw * 0.72, ch * 0.16, -104, 48]];
      targetCtx.save();
      targetCtx.globalCompositeOperation = "screen";
      for (const [hx, hy, dx, dy] of streaks) {
        const tx = hx - dx, ty = hy - dy;
        const grad = targetCtx.createLinearGradient(hx, hy, tx, ty);
        grad.addColorStop(0, golden ? "rgba(255, 250, 224, 0.92)" : "rgba(244, 250, 255, 0.88)");
        grad.addColorStop(0.35, golden ? "rgba(255, 210, 122, 0.55)" : "rgba(182, 218, 255, 0.50)");
        grad.addColorStop(1, "rgba(255,255,255,0)");
        targetCtx.strokeStyle = grad;
        targetCtx.lineWidth = golden ? 2.4 : 1.9;
        targetCtx.lineCap = "round";
        targetCtx.beginPath();
        targetCtx.moveTo(hx, hy);
        targetCtx.lineTo(tx, ty);
        targetCtx.stroke();
        targetCtx.fillStyle = "rgba(255, 253, 240, 0.95)";
        targetCtx.beginPath();
        targetCtx.arc(hx, hy, golden ? 2.6 : 2.0, 0, TAU);
        targetCtx.fill();
      }
      targetCtx.restore();
    }
    targetCtx.restore();
  }

  function drawStickersOnCanvas(ctx, ox, oy, scale) {
    if (!currentLit.has(5) || !placedStickers.length) return;
    const m = window.beaconTree?.metrics?.();
    if (!m || !m.height) return;
    const sz = clamp(m.height * 0.082, 30, 52) * scale;
    ctx.save();
    for (const st of placedStickers) {
      const x = ox + (m.cx + st.u * m.radius) * scale;
      const y = oy + (m.foot - st.v * m.height) * scale;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(st.rot || 0);
      ctx.drawImage(getStickerSprite(st.id), -sz / 2, -sz / 2, sz, sz);
      ctx.restore();
    }
    ctx.restore();
  }

  function seedSkyLanterns() {
    skyLanterns.length = 0;
    const count = mobile ? 4 : 6;
    for (let i = 0; i < count; i++) {
      skyLanterns.push({
        x: rand(0.08, 0.88),
        y: rand(0.12, 0.85),
        speed: rand(0.011, 0.022),
        swayAmp: rand(0.008, 0.018),
        phase: rand(0, TAU),
        scale: rand(0.62, 1.12),
      });
    }
  }

  function spawnShootingStar(golden = false) {
    if (!sw) return;
    const fromRight = Math.random() < 0.6;
    const sx = fromRight ? rand(sw * 0.35, sw * 0.96) : rand(sw * 0.06, sw * 0.62);
    const sy = rand(sh * 0.03, sh * 0.26);
    const ang = fromRight ? rand(2.38, 2.74) : rand(0.38, 0.72);
    const spd = rand(420, 680) * (mobile ? 0.78 : 1);
    shootingStars.push({
      x: sx,
      y: sy,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      born: skyTime,
      life: rand(0.65, 1.15),
      len: rand(70, 135),
      golden,
    });
  }

  function triggerMeteorShower() {
    if (reduced) return;
    const count = mobile ? 9 : 14;
    for (let i = 0; i < count; i++) {
      setTimeout(() => spawnShootingStar(true), i * 190 + Math.random() * 140);
    }
  }

  function launchCometToDeer() {
    if (reduced || !sw) return;
    const pts = virgoPoints();
    // Launch comet directly from Spica (角宿一, index 5) down to the snowfield reindeer
    const startPt = pts[5] || [sw * 0.35, sh * 0.26];
    const target = window.beaconWildlife?.getAnchor?.("deer") || { x: sw * 0.35, y: sh * 0.78 };
    skyComets.push({
      sx: startPt[0],
      sy: startPt[1],
      tx: target.x,
      ty: target.y,
      born: skyTime,
      life: 1.05,
    });
  }

  function layoutSky() {
    if (!world || !skyCanvas) return;
    const wb = world.getBoundingClientRect();
    if (!wb.width || !wb.height) return;
    sw = wb.width;
    sh = wb.height;
    mobile = sw <= 720;
    sRatio = Math.min(devicePixelRatio || 1, mobile ? 1.5 : 1.75);
    skyCanvas.width = Math.round(sw * sRatio);
    skyCanvas.height = Math.round(sh * sRatio);
    skyCtx.setTransform(sRatio, 0, 0, sRatio, 0, 0);

    if (rCanvas && !stage.hidden) {
      rCanvas.width = Math.round(sw * sRatio);
      rCanvas.height = Math.round(sh * sRatio);
      rCtx.setTransform(sRatio, 0, 0, sRatio, 0, 0);
      const rb = rCanvas.getBoundingClientRect();
      rRectLeft = rb.left;
      rRectTop = rb.top;
      if (active?.onResize) active.onResize();
    }
    renderPlacedStickers();
  }

  function drawSkyLantern(c, x, y, sc, alpha, glowExtra = 0, t = 0) {
    c.save();
    c.translate(x, y);
    const r = 10 * sc;
    const flick = reduced ? 0 : Math.sin(t * 9.5 + x * 0.05) * 0.5 + Math.sin(t * 15.2) * 0.25;
    const glow = 1 + glowExtra * 0.65 + flick * 0.06;

    // 1. Multi-layer atmospheric honey-amber halo (screen blend)
    c.save();
    c.globalCompositeOperation = "screen";
    const outerR = r * (3.6 + glowExtra * 1.45);
    const halo = c.createRadialGradient(0, r * 0.15, 0, 0, r * 0.15, outerR);
    halo.addColorStop(0, `rgba(255, 240, 196, ${(0.56 + glowExtra * 0.22) * alpha})`);
    halo.addColorStop(0.28, `rgba(255, 178, 86, ${(0.3 + glowExtra * 0.14) * alpha})`);
    halo.addColorStop(0.62, `rgba(232, 118, 44, ${(0.09 + glowExtra * 0.05) * alpha})`);
    halo.addColorStop(1, "rgba(216, 94, 30, 0)");
    c.fillStyle = halo;
    c.beginPath();
    c.arc(0, r * 0.15, outerR, 0, TAU);
    c.fill();
    c.restore();

    c.globalCompositeOperation = "source-over";
    c.globalAlpha = alpha;

    // Sculpted 3D rice-paper lantern contour (domed crown -> full shoulders -> tapered open mouth)
    const topY = -r * 1.34;
    const shY = -r * 0.96;
    const midY = -r * 0.15;
    const rimY = r * 0.96;
    const shX = r * 0.86;
    const rimX = r * 0.50;
    const rimRy = r * 0.14;

    const traceBody = () => {
      c.beginPath();
      c.moveTo(-rimX, rimY);
      c.bezierCurveTo(-r * 0.72, r * 0.42, -shX, midY, -r * 0.74, shY);
      c.bezierCurveTo(-r * 0.62, topY - r * 0.04, r * 0.62, topY - r * 0.04, r * 0.74, shY);
      c.bezierCurveTo(shX, midY, r * 0.72, r * 0.42, rimX, rimY);
      c.ellipse(0, rimY, rimX, rimRy, 0, 0, Math.PI, false);
      c.closePath();
    };

    // 2. Backlit translucent mulberry rice paper body (radial glow from internal flame)
    c.save();
    traceBody();
    c.clip();

    const paper = c.createRadialGradient(
      0, r * 0.52, r * 0.06,
      0, r * 0.12, r * 1.62,
    );
    paper.addColorStop(0, "#fffdf2");
    paper.addColorStop(0.24, "#ffe69e");
    paper.addColorStop(0.54, "#f4a84d");
    paper.addColorStop(0.82, "#cb6528");
    paper.addColorStop(1, "#8c3b1c");
    c.fillStyle = paper;
    c.fillRect(-r * 1.2, topY - r * 0.3, r * 2.4, r * 2.8);

    // Subtle 3D cylindrical side-edge depth falloff (keeps paper glowing warmly inside)
    const sideShade = c.createLinearGradient(-shX, 0, shX, 0);
    sideShade.addColorStop(0, "rgba(104, 38, 16, 0.36)");
    sideShade.addColorStop(0.18, "rgba(164, 72, 26, 0.08)");
    sideShade.addColorStop(0.5, "rgba(255, 248, 224, 0.10)");
    sideShade.addColorStop(0.82, "rgba(164, 72, 26, 0.08)");
    sideShade.addColorStop(1, "rgba(104, 38, 16, 0.36)");
    c.fillStyle = sideShade;
    c.fillRect(-r * 1.2, topY - r * 0.3, r * 2.4, r * 2.8);

    // 3. Curved vertical folded-paper ribs (meridian creases along 3D contour)
    if (r >= 9) {
      for (const f of [-0.52, -0.18, 0.18, 0.52]) {
        const bx = rimX * f * 1.02;
        const mx = shX * f * 1.12;
        const tx = r * 0.56 * f;
        c.strokeStyle = "rgba(122, 46, 18, 0.24)";
        c.lineWidth = Math.max(0.65, r * 0.038);
        c.beginPath();
        c.moveTo(bx, rimY + rimRy * 0.5);
        c.bezierCurveTo(mx, r * 0.22, mx * 0.96, -r * 0.55, tx, topY + r * 0.06);
        c.stroke();

        // Whisper-thin warm paper crease highlight beside each rib
        c.strokeStyle = "rgba(255, 240, 198, 0.22)";
        c.lineWidth = Math.max(0.45, r * 0.022);
        c.beginPath();
        c.moveTo(bx + r * 0.03, rimY + rimRy * 0.4);
        c.bezierCurveTo(mx + r * 0.03, r * 0.22, mx * 0.96 + r * 0.03, -r * 0.55, tx + r * 0.02, topY + r * 0.08);
        c.stroke();
      }

      // Delicate translucent horizontal paper-seam bands
      for (const bandY of [-r * 0.62, r * 0.16]) {
        const bw = bandY < 0 ? r * 0.8 : r * 0.72;
        c.strokeStyle = "rgba(138, 56, 22, 0.14)";
        c.lineWidth = Math.max(0.55, r * 0.028);
        c.beginPath();
        c.ellipse(0, bandY, bw, r * 0.11, 0, 0.12, Math.PI - 0.12);
        c.stroke();
      }
    }

    // Warm rim edge highlight on lower paper skirt
    c.strokeStyle = "rgba(255, 232, 168, 0.34)";
    c.lineWidth = Math.max(0.6, r * 0.035);
    traceBody();
    c.stroke();
    c.restore();

    // 4. Open illuminated elliptical mouth cavity & slender dark bamboo rim
    const mouth = c.createRadialGradient(0, rimY - r * 0.04, 0, 0, rimY, rimX * 1.06);
    mouth.addColorStop(0, "#fffdf0");
    mouth.addColorStop(0.55, "#ffcf74");
    mouth.addColorStop(1, "#c26126");
    c.fillStyle = mouth;
    c.beginPath();
    c.ellipse(0, rimY, rimX, rimRy, 0, 0, TAU);
    c.fill();

    // Fine bamboo rim & cross-wire fuel holder (visible on medium & large lanterns)
    c.strokeStyle = "rgba(92, 42, 18, 0.76)";
    c.lineWidth = Math.max(0.75, r * 0.045);
    c.beginPath();
    c.ellipse(0, rimY, rimX, rimRy, 0, 0, TAU);
    c.stroke();

    if (r >= 11) {
      c.strokeStyle = "rgba(74, 34, 16, 0.62)";
      c.lineWidth = Math.max(0.55, r * 0.026);
      c.beginPath();
      c.moveTo(-rimX * 0.92, rimY);
      c.lineTo(rimX * 0.92, rimY);
      c.moveTo(0, rimY - rimRy * 0.92);
      c.lineTo(0, rimY + rimRy * 0.92);
      c.stroke();

      // Tiny wax fuel cup at center of cross-wires
      c.fillStyle = "#5c2a14";
      c.beginPath();
      c.ellipse(0, rimY + r * 0.01, r * 0.095, r * 0.048, 0, 0, TAU);
      c.fill();
    }

    // 5. Living dancing teardrop flame inside the lower lantern opening
    const fH = r * (0.34 + glowExtra * 0.14) * glow;
    const fW = r * (0.14 + glowExtra * 0.05);
    const swayX = flick * r * 0.05;
    const flameBaseY = rimY - r * 0.02;

    const fg = c.createRadialGradient(swayX * 0.4, flameBaseY - fH * 0.35, 0, swayX * 0.3, flameBaseY - fH * 0.42, fH * 1.15);
    fg.addColorStop(0, "#ffffff");
    fg.addColorStop(0.38, "#fff2b2");
    fg.addColorStop(0.78, "rgba(255, 168, 62, 0.85)");
    fg.addColorStop(1, "rgba(255, 122, 34, 0)");
    c.fillStyle = fg;
    c.beginPath();
    c.moveTo(0, flameBaseY + r * 0.03);
    c.bezierCurveTo(-fW * 1.35, flameBaseY - fH * 0.25, -fW * 0.72 + swayX, flameBaseY - fH * 0.78, swayX, flameBaseY - fH);
    c.bezierCurveTo(fW * 0.72 + swayX, flameBaseY - fH * 0.78, fW * 1.35, flameBaseY - fH * 0.25, 0, flameBaseY + r * 0.03);
    c.closePath();
    c.fill();

    // Incandescent inner flame kernel
    c.fillStyle = "#ffffff";
    c.beginPath();
    c.ellipse(swayX * 0.25, flameBaseY - fH * 0.32, fW * 0.46, fH * 0.34, 0, 0, TAU);
    c.fill();

    c.restore();
  }

  function animateSky(ms) {
    requestAnimationFrame(animateSky);
    if (document.hidden || !sw) return;

    // Run active interactive mini-game at full native refresh rate (60-144Hz, zero throttle)
    if (active && !stage.hidden) {
      const rdt = Math.min(0.05, (ms - lastRitualMs) / 1000 || 0.016);
      lastRitualMs = ms;
      active.step(rdt, ms / 1000);
    }

    if (ms - lastSkyMs < (mobile ? 32 : 24)) return;
    const dt = Math.min(0.05, (ms - lastSkyMs) / 1000 || 0.016);
    lastSkyMs = ms;
    skyTime = ms / 1000;

    skyCtx.clearRect(0, 0, sw, sh);

    // 1. Persistent Night 3 Virgo (处女座) woven ethereally into the Alpine twilight sky
    if (currentLit.has(2) && !(active && active.night === 2)) {
      const pts = virgoPoints();
      const breathe = reduced ? 0.13 : 0.085 + 0.045 * Math.sin(skyTime * 0.65);
      skyCtx.save();
      skyCtx.lineWidth = 0.8;
      for (const [a, b] of VIRGO_EDGES) {
        const [x1, y1] = pts[a];
        const [x2, y2] = pts[b];
        const g1 = VIRGO_STARS[a].mag < 1.5 ? 12 : 7;
        const g2 = VIRGO_STARS[b].mag < 1.5 ? 12 : 7;
        drawGappedStarLine(skyCtx, x1, y1, x2, y2, g1, g2, breathe, "silver");
      }
      skyCtx.restore();
      for (let i = 0; i < pts.length; i++) {
        drawCelestialStar(skyCtx, pts[i][0], pts[i][1], VIRGO_STARS[i], skyTime, i, 0.84);
      }
    }

    // 2. Persistent Night 4 Slow-Rising Distant Sky Lanterns
    if (currentLit.has(3)) {
      for (const ln of skyLanterns) {
        if (!reduced) {
          ln.y -= ln.speed * dt;
          if (ln.y < -0.06) {
            ln.y = 0.84;
            ln.x = rand(0.06, 0.9);
          }
        }
        const lx = (ln.x + Math.sin(skyTime * 0.55 + ln.phase) * ln.swayAmp) * sw;
        const ly = ln.y * sh;
        const edgeFade = clamp(ln.y / 0.16) * clamp((0.84 - ln.y) / 0.14);
        const flicker = 0.86 + 0.14 * Math.sin(skyTime * 5.2 + ln.phase);
        if (edgeFade > 0.02) {
          drawSkyLantern(skyCtx, lx, ly, ln.scale * (mobile ? 0.72 : 0.9), edgeFade * 0.86 * flicker, 0, skyTime);
        }
      }
    }

    // 3. Persistent Night 6 & Night 7 Shooting Stars
    if (!reduced && (currentLit.has(5) || currentLit.has(6))) {
      if (skyTime >= nextMeteorAt) {
        spawnShootingStar(currentLit.has(6));
        nextMeteorAt = skyTime + (currentLit.has(6) ? rand(2.6, 5.2) : rand(4.5, 8.0));
      }
    }
    for (let i = shootingStars.length - 1; i >= 0; i--) {
      const st = shootingStars[i];
      const age = skyTime - st.born;
      if (age >= st.life) {
        shootingStars.splice(i, 1);
        continue;
      }
      const p = age / st.life;
      const hx = st.x + st.vx * age;
      const hy = st.y + st.vy * age;
      const mag = Math.hypot(st.vx, st.vy) || 1;
      const tx = hx - (st.vx / mag) * st.len * Math.min(1, p * 4);
      const ty = hy - (st.vy / mag) * st.len * Math.min(1, p * 4);
      const alpha = Math.sin(p * Math.PI);
      skyCtx.save();
      skyCtx.globalCompositeOperation = "screen";
      const grad = skyCtx.createLinearGradient(hx, hy, tx, ty);
      grad.addColorStop(0, st.golden ? `rgba(255, 250, 224, ${alpha})` : `rgba(244, 250, 255, ${alpha})`);
      grad.addColorStop(0.35, st.golden ? `rgba(255, 210, 122, ${alpha * 0.62})` : `rgba(182, 218, 255, ${alpha * 0.55})`);
      grad.addColorStop(1, "rgba(255,255,255,0)");
      skyCtx.strokeStyle = grad;
      skyCtx.lineWidth = st.golden ? 2.2 : 1.7;
      skyCtx.lineCap = "round";
      skyCtx.beginPath();
      skyCtx.moveTo(hx, hy);
      skyCtx.lineTo(tx, ty);
      skyCtx.stroke();
      skyCtx.fillStyle = `rgba(255, 253, 240, ${alpha})`;
      skyCtx.beginPath();
      skyCtx.arc(hx, hy, st.golden ? 2.3 : 1.7, 0, TAU);
      skyCtx.fill();
      skyCtx.restore();
    }

    // 4. Night 3 Falling Comet into Meadow (active mini-game already stepped at native Hz above)
    for (let i = skyComets.length - 1; i >= 0; i--) {
      const cm = skyComets[i];
      const age = skyTime - cm.born;
      if (age >= cm.life) {
        skyComets.splice(i, 1);
        continue;
      }
      const p = age / cm.life;
      const ease = 1 - Math.pow(1 - p, 2.2);
      const cx = lerp(cm.sx, cm.tx, ease) + Math.sin(p * Math.PI) * 38;
      const cy = lerp(cm.sy, cm.ty, ease) - Math.sin(p * Math.PI) * 44;
      const prevP = Math.max(0, p - 0.14);
      const prevEase = 1 - Math.pow(1 - prevP, 2.2);
      const px = lerp(cm.sx, cm.tx, prevEase) + Math.sin(prevP * Math.PI) * 38;
      const py = lerp(cm.sy, cm.ty, prevEase) - Math.sin(prevP * Math.PI) * 44;
      const alpha = Math.sin(p * Math.PI);
      skyCtx.save();
      skyCtx.globalCompositeOperation = "screen";
      const grad = skyCtx.createLinearGradient(cx, cy, px, py);
      grad.addColorStop(0, `rgba(255, 252, 232, ${alpha})`);
      grad.addColorStop(0.45, `rgba(255, 214, 128, ${alpha * 0.72})`);
      grad.addColorStop(1, "rgba(255, 194, 96, 0)");
      skyCtx.strokeStyle = grad;
      skyCtx.lineWidth = 4.2;
      skyCtx.lineCap = "round";
      skyCtx.beginPath();
      skyCtx.moveTo(cx, cy);
      skyCtx.lineTo(px, py);
      skyCtx.stroke();
      const head = skyCtx.createRadialGradient(cx, cy, 0, cx, cy, 18);
      head.addColorStop(0, `rgba(255, 255, 245, ${alpha})`);
      head.addColorStop(0.5, `rgba(255, 218, 134, ${alpha * 0.55})`);
      head.addColorStop(1, "rgba(255, 196, 98, 0)");
      skyCtx.fillStyle = head;
      skyCtx.beginPath();
      skyCtx.arc(cx, cy, 18, 0, TAU);
      skyCtx.fill();
      skyCtx.restore();
    }
  }

  // ---- Active Mini-Game Engine (Nights 0..6) ----
  let active = null;

  function treeToWorld(u, v) {
    const m = window.beaconTree?.metrics?.();
    if (!m || !treeCanvas || !world) return [sw * 0.5, sh * 0.5];
    const tb = treeCanvas.getBoundingClientRect();
    const wb = world.getBoundingClientRect();
    return [
      tb.left - wb.left + m.cx + u * m.radius,
      tb.top - wb.top + m.foot - v * m.height,
    ];
  }
  function worldToTree(wx, wy) {
    const m = window.beaconTree?.metrics?.();
    if (!m || !treeCanvas || !world || !m.radius || !m.height) return null;
    const tb = treeCanvas.getBoundingClientRect();
    const wb = world.getBoundingClientRect();
    const lx = wx - (tb.left - wb.left);
    const ly = wy - (tb.top - wb.top);
    return {
      lx,
      ly,
      u: (lx - m.cx) / m.radius,
      v: (m.foot - ly) / m.height,
      onTree: window.beaconTree.onTree(lx, ly),
    };
  }

  function closeRitual(completed = false) {
    if (!active) return;
    const finished = active;
    active = null;
    finished.onCleanup?.();
    stage.hidden = true;
    stickerTray.hidden = true;
    rCtx.clearRect(0, 0, sw, sh);
    renderPlacedStickers();
    if (completed && finished.onComplete) {
      finished.onComplete();
    }
  }

  function makeSparks() {
    const list = [];
    return {
      burst(x, y, count = 12, color = "#ffe7ad") {
        for (let i = 0; i < count; i++) {
          const a = (i / count) * TAU + rand(-0.25, 0.25);
          const s = rand(36, 128);
          list.push({
            x,
            y,
            vx: Math.cos(a) * s,
            vy: Math.sin(a) * s - 22,
            life: rand(0.45, 0.88),
            age: 0,
            r: rand(1.6, 3.6),
            color,
          });
        }
      },
      stepAndDraw(c, dt) {
        c.save();
        c.globalCompositeOperation = "screen";
        for (let i = list.length - 1; i >= 0; i--) {
          const sp = list[i];
          sp.age += dt;
          if (sp.age >= sp.life) {
            list.splice(i, 1);
            continue;
          }
          const p = sp.age / sp.life;
          sp.vx *= Math.exp(-2.8 * dt);
          sp.vy = sp.vy * Math.exp(-2.2 * dt) + 28 * dt;
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          c.globalAlpha = 1 - p;
          c.fillStyle = sp.color;
          c.beginPath();
          c.arc(sp.x, sp.y, sp.r * (1 - p * 0.45), 0, TAU);
          c.fill();
        }
        c.restore();
      },
    };
  }

  // ---- Exquisite Macro-Crystal Snowflake Sprites for Night 0 (3 Archetypes, 160x160 HiDPI) ----
  const snowCrystalSprites = [];
  function buildSnowCrystalSprite(variant) {
    const size = 160;
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d");
    g.translate(size / 2, size / 2);
    const R = 58;

    // 1. Soft atmospheric refraction halo (ice-blue outer mist + warm starlight heart)
    const aura = g.createRadialGradient(0, 0, 2, 0, 0, 76);
    aura.addColorStop(0, "rgba(255, 250, 228, 0.56)");
    aura.addColorStop(0.28, "rgba(208, 234, 255, 0.34)");
    aura.addColorStop(0.62, "rgba(148, 198, 252, 0.12)");
    aura.addColorStop(1, "rgba(120, 178, 255, 0)");
    g.fillStyle = aura;
    g.beginPath();
    g.arc(0, 0, 76, 0, TAU);
    g.fill();

    const drawHex = (rad, rot = 0) => {
      g.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = rot + (i * Math.PI) / 3;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.closePath();
    };

    const drawDiamond = (cx, cy, halfL, halfW) => {
      g.beginPath();
      g.moveTo(cx, cy - halfL);
      g.lineTo(cx + halfW, cy);
      g.lineTo(cx, cy + halfL);
      g.lineTo(cx - halfW, cy);
      g.closePath();
    };

    const drawTaperedSpine = (y0, y1, w0, w1) => {
      g.beginPath();
      g.moveTo(-w0, y0);
      g.lineTo(-w1, y1);
      g.lineTo(0, y1 - w1 * 2.2);
      g.lineTo(w1, y1);
      g.lineTo(w0, y0);
      g.closePath();
    };

    const drawBranchPair = (y, len, wBase, wTip, subBarb = false) => {
      for (const s of [-1, 1]) {
        g.save();
        g.translate(0, y);
        g.rotate(s * (Math.PI / 3));
        drawTaperedSpine(0, -len, wBase, wTip);
        g.fill();
        if (subBarb && len > 11) {
          for (const sb of [-1, 1]) {
            g.save();
            g.translate(0, -len * 0.52);
            g.rotate(sb * (Math.PI / 3));
            drawTaperedSpine(0, -len * 0.34, wBase * 0.62, wTip * 0.65);
            g.fill();
            g.restore();
          }
        }
        g.restore();
      }
    };

    // Subtle crisp ice shadow for depth on twilight background
    g.shadowColor = "rgba(186, 224, 255, 0.68)";
    g.shadowBlur = 7;

    // Translucent ice gradient from core to outer tips
    const iceGrad = g.createRadialGradient(0, 0, 3, 0, 0, R);
    iceGrad.addColorStop(0, "#fffdf4");
    iceGrad.addColorStop(0.28, "#f0f8ff");
    iceGrad.addColorStop(0.7, "#d6ecff");
    iceGrad.addColorStop(1, "#ffffff");

    if (variant === 0) {
      // Archetype A: Classic Stellar Dendrite (feathery multi-tier crystal needles)
      g.fillStyle = "rgba(218, 240, 255, 0.32)";
      drawHex(R * 0.24, Math.PI / 6);
      g.fill();
      g.strokeStyle = "rgba(255, 255, 255, 0.88)";
      g.lineWidth = 1.4;
      g.stroke();

      g.fillStyle = iceGrad;
      for (let k = 0; k < 6; k++) {
        g.save();
        g.rotate((k * Math.PI) / 3);
        // Main tapered crystal axis
        drawTaperedSpine(-R * 0.14, -R * 0.96, 2.25, 0.85);
        g.fill();
        // Faceted crystal lozenge near inner node
        drawDiamond(0, -R * 0.34, 4.4, 2.8);
        g.fill();
        // 3 symmetrical tiers of 60-deg dendritic fronds
        drawBranchPair(-R * 0.38, R * 0.24, 1.45, 0.55, false);
        drawBranchPair(-R * 0.61, R * 0.31, 1.6, 0.55, true);
        drawBranchPair(-R * 0.81, R * 0.17, 1.2, 0.45, false);
        g.restore();
      }
    } else if (variant === 1) {
      // Archetype B: Sectored Crystal Plate (double beveled ice hexagons + sculpted spears)
      const plateGrad = g.createRadialGradient(-4, -4, 2, 0, 0, R * 0.44);
      plateGrad.addColorStop(0, "rgba(255, 252, 238, 0.78)");
      plateGrad.addColorStop(0.55, "rgba(202, 232, 255, 0.48)");
      plateGrad.addColorStop(1, "rgba(235, 248, 255, 0.72)");
      g.fillStyle = plateGrad;
      drawHex(R * 0.42, 0);
      g.fill();
      g.strokeStyle = "rgba(255, 255, 255, 0.92)";
      g.lineWidth = 1.6;
      g.stroke();

      // Inner delicate concentric hexagon
      g.strokeStyle = "rgba(255, 248, 224, 0.8)";
      g.lineWidth = 1.1;
      drawHex(R * 0.23, 0);
      g.stroke();

      g.fillStyle = iceGrad;
      for (let k = 0; k < 6; k++) {
        g.save();
        g.rotate((k * Math.PI) / 3);
        // Sculpted crystal spear extending from hex vertex
        drawTaperedSpine(-R * 0.12, -R * 0.94, 2.3, 0.9);
        g.fill();
        // Twin broad faceted chevron blades
        drawBranchPair(-R * 0.54, R * 0.28, 2.0, 0.65, false);
        drawBranchPair(-R * 0.76, R * 0.18, 1.5, 0.5, false);
        // Faceted diamond crystal finial at tip
        drawDiamond(0, -R * 0.9, 5.8, 3.3);
        g.fill();
        g.restore();
      }
    } else {
      // Archetype C: Jeweled 12-Ray Starlight Crystal (ornate filigree web + alternating micro-spurs)
      g.strokeStyle = "rgba(244, 251, 255, 0.76)";
      g.lineWidth = 1.25;
      drawHex(R * 0.34, 0);
      g.stroke();
      g.fillStyle = "rgba(216, 238, 255, 0.26)";
      g.fill();

      g.fillStyle = iceGrad;
      for (let k = 0; k < 6; k++) {
        g.save();
        g.rotate((k * Math.PI) / 3);
        // Main ornate arm
        drawTaperedSpine(-R * 0.1, -R * 0.96, 2.1, 0.8);
        g.fill();
        // Mid-arm jeweled lozenge
        drawDiamond(0, -R * 0.52, 6.4, 3.8);
        g.fill();
        // Sharp chevron needles + trefoil crown
        drawBranchPair(-R * 0.36, R * 0.2, 1.35, 0.5, false);
        drawBranchPair(-R * 0.72, R * 0.25, 1.45, 0.52, false);
        drawBranchPair(-R * 0.87, R * 0.12, 1.05, 0.4, false);
        g.restore();

        // Alternating delicate interstitial crystal spur (30 deg offset)
        g.save();
        g.rotate((k * Math.PI) / 3 + Math.PI / 6);
        drawTaperedSpine(-R * 0.22, -R * 0.58, 1.25, 0.45);
        g.fill();
        drawDiamond(0, -R * 0.56, 3.6, 2.1);
        g.fill();
        g.restore();
      }
    }

    // Center incandescent starlight jewel core (harmonizes crystal with warm tree lights)
    g.shadowColor = "transparent";
    const core = g.createRadialGradient(0, 0, 0, 0, 0, 12);
    core.addColorStop(0, "#ffffff");
    core.addColorStop(0.4, "rgba(255, 245, 210, 0.92)");
    core.addColorStop(1, "rgba(255, 224, 152, 0)");
    g.fillStyle = core;
    g.beginPath();
    g.arc(0, 0, 12, 0, TAU);
    g.fill();

    // Subtle 4-point inner specular star
    g.fillStyle = "#ffffff";
    g.beginPath();
    g.moveTo(0, -6.5);
    g.lineTo(1.5, -1.5);
    g.lineTo(6.5, 0);
    g.lineTo(1.5, 1.5);
    g.lineTo(0, 6.5);
    g.lineTo(-1.5, 1.5);
    g.lineTo(-6.5, 0);
    g.lineTo(-1.5, -1.5);
    g.closePath();
    g.fill();

    return c;
  }
  function getSnowCrystalSprite(variant) {
    if (!snowCrystalSprites[variant]) {
      snowCrystalSprites[variant] = buildSnowCrystalSprite(variant);
    }
    return snowCrystalSprites[variant];
  }

  // Night 0: Catch 5 falling star-snowflakes
  function buildNight0(onComplete) {
    const target = 5;
    let caught = 0;
    let finishing = false;
    let spawnSeq = 0;
    const notes = [523.25, 587.33, 659.25, 783.99, 1046.5];
    const sparks = makeSparks();
    const catchRings = [];
    const flakes = [];
    const spawnFlake = (initial = false) => {
      const variant = spawnSeq++ % 3;
      flakes.push({
        variant,
        x: rand(sw * 0.14, sw * 0.86),
        y: initial ? rand(sh * 0.18, sh * 0.56) : rand(-36, sh * 0.06),
        vy: rand(38, 62) * (mobile ? 0.86 : 1),
        sway: rand(16, 36),
        phase: rand(0, TAU),
        tumblePhase: rand(0, TAU),
        r: mobile ? rand(26, 32) : rand(30, 38),
        rot: rand(0, TAU),
        rotSpd: (Math.random() < 0.5 ? -1 : 1) * rand(0.28, 0.62),
      });
    };
    for (let i = 0; i < 4; i++) spawnFlake(true);
    hudTitle.textContent = NIGHT_META[0].title;
    hudHint.textContent = `0 / ${target}`;

    function checkHit(px, py) {
      if (finishing) return;
      const hitR = mobile ? 52 : 48;
      for (let i = flakes.length - 1; i >= 0; i--) {
        const f = flakes[i];
        if (Math.hypot(px - f.x, py - f.y) <= hitR) {
          playChime(notes[Math.min(caught, notes.length - 1)], 0.14, 1.15);
          sparks.burst(f.x, f.y, 18, "#fff2cc");
          sparks.burst(f.x, f.y, 10, "#d2ecff");
          catchRings.push({ x: f.x, y: f.y, age: 0, life: 0.62, maxR: f.r * 1.9 });
          flakes.splice(i, 1);
          caught++;
          hudHint.textContent = `${caught} / ${target}`;
          if (caught >= target) {
            finishing = true;
            playShimmerChord([523.25, 659.25, 783.99, 1046.5]);
            setTimeout(() => closeRitual(true), 460);
          } else {
            spawnFlake(false);
          }
          return;
        }
      }
    }

    return {
      night: 0,
      onComplete,
      onDown: checkHit,
      onMove: (x, y, down) => {
        if (down) checkHit(x, y);
      },
      step(dt, t) {
        rCtx.clearRect(0, 0, sw, sh);
        if (!finishing && flakes.length < 4) spawnFlake(false);
        for (const f of flakes) {
          f.y += f.vy * dt;
          f.x += Math.sin(t * 1.3 + f.phase) * f.sway * dt;
          f.rot += f.rotSpd * dt;
          if (f.y > sh * 0.87) {
            f.y = -32;
            f.x = rand(sw * 0.14, sw * 0.86);
          }
          const sprite = getSnowCrystalSprite(f.variant);
          const drawSize = f.r * 2.45;
          // Gentle 3D air-glide tilt & moonlight facet twinkle
          const tilt = 0.88 + 0.12 * Math.cos(t * 1.65 + f.tumblePhase);
          const glint = 0.82 + 0.18 * Math.sin(t * 3.4 + f.phase);

          rCtx.save();
          rCtx.translate(f.x, f.y);
          rCtx.rotate(f.rot);
          rCtx.scale(tilt, 1);
          rCtx.globalAlpha = glint;
          rCtx.drawImage(sprite, -drawSize / 2, -drawSize / 2, drawSize, drawSize);

          // Delicate crystal-facet glint flash when catching moonlight
          const flash = Math.pow(Math.max(0, Math.sin(t * 2.8 + f.phase * 1.7)), 6);
          if (flash > 0.08) {
            rCtx.globalCompositeOperation = "screen";
            rCtx.globalAlpha = flash * 0.85;
            rCtx.fillStyle = "#fffdf2";
            const gl = f.r * 0.52;
            rCtx.fillRect(-gl, -0.7, gl * 2, 1.4);
            rCtx.fillRect(-0.7, -gl, 1.4, gl * 2);
          }
          rCtx.restore();
        }
        // Expanding crystalline catch ripple rings
        for (let i = catchRings.length - 1; i >= 0; i--) {
          const cr = catchRings[i];
          cr.age += dt;
          if (cr.age >= cr.life) {
            catchRings.splice(i, 1);
            continue;
          }
          const p = cr.age / cr.life;
          const easeOut = 1 - Math.pow(1 - p, 2.4);
          rCtx.save();
          rCtx.globalCompositeOperation = "screen";
          rCtx.globalAlpha = 0.72 * (1 - p);
          rCtx.strokeStyle = "#e8f5ff";
          rCtx.lineWidth = Math.max(0.6, 2.0 * (1 - p));
          rCtx.beginPath();
          rCtx.arc(cr.x, cr.y, 10 + cr.maxR * easeOut, 0, TAU);
          rCtx.stroke();
          rCtx.restore();
        }
        sparks.stepAndDraw(rCtx, dt);
      },
    };
  }

  // Night 1: Wipe/melt frosted winter window (high-FPS half-res offscreen frost + interpolated brush)
  function buildNight1(onComplete) {
    const frost = document.createElement("canvas");
    const fCtx = frost.getContext("2d");
    // Pre-rendered soft radial brush stamp (eliminates per-event radialGradient allocations)
    const brushStamp = document.createElement("canvas");
    brushStamp.width = brushStamp.height = 64;
    {
      const bCtx = brushStamp.getContext("2d");
      const bg = bCtx.createRadialGradient(32, 32, 6, 32, 32, 32);
      bg.addColorStop(0, "rgba(0,0,0,1)");
      bg.addColorStop(0.58, "rgba(0,0,0,0.88)");
      bg.addColorStop(1, "rgba(0,0,0,0)");
      bCtx.fillStyle = bg;
      bCtx.fillRect(0, 0, 64, 64);
    }

    const cols = 20, rows = 14;
    const grid = new Uint8Array(cols * rows);
    let clearedCount = 0;
    let lastPctInt = -1;
    const targetPct = 0.34;
    let finishing = false;
    let fade = 1;
    let touched = false;
    let frostScale = 0.5;
    let lastX = null, lastY = null;
    const pendingPts = [];
    const sparks = makeSparks();
    let lastSoundAt = 0;

    function paintFrost() {
      // Half-resolution frost buffer (max 960px wide): 4x-8x lighter GPU upload & softer glass blur
      frostScale = Math.min(0.5, 960 / Math.max(1, sw));
      const fw = Math.max(1, Math.round(sw * frostScale));
      const fh = Math.max(1, Math.round(sh * frostScale));
      frost.width = fw;
      frost.height = fh;
      fCtx.setTransform(frostScale, 0, 0, frostScale, 0, 0);

      const g = fCtx.createRadialGradient(sw * 0.5, sh * 0.5, sw * 0.08, sw * 0.5, sh * 0.5, Math.max(sw, sh) * 0.72);
      g.addColorStop(0, "rgba(182, 212, 240, 0.60)");
      g.addColorStop(0.55, "rgba(196, 224, 248, 0.74)");
      g.addColorStop(1, "rgba(216, 238, 255, 0.90)");
      fCtx.globalCompositeOperation = "source-over";
      fCtx.clearRect(0, 0, sw, sh);
      fCtx.fillStyle = g;
      fCtx.fillRect(0, 0, sw, sh);

      // Subtle frosted crystal impressions stamped once around the pane (zero per-frame cost)
      fCtx.save();
      for (let i = 0; i < 20; i++) {
        const edge = i < 14;
        const fx = edge
          ? (Math.random() < 0.5 ? rand(0, sw * 0.24) : rand(sw * 0.76, sw))
          : rand(sw * 0.18, sw * 0.82);
        const fy = rand(0, sh);
        const sz = rand(34, 68);
        fCtx.save();
        fCtx.translate(fx, fy);
        fCtx.rotate(rand(0, TAU));
        fCtx.globalAlpha = edge ? rand(0.18, 0.3) : rand(0.08, 0.16);
        fCtx.drawImage(getSnowCrystalSprite(i % 3), -sz / 2, -sz / 2, sz, sz);
        fCtx.restore();
      }
      fCtx.restore();

      grid.fill(0);
      clearedCount = 0;
      lastPctInt = -1;
      pendingPts.length = 0;
      lastX = lastY = null;
    }
    paintFrost();

    hudTitle.textContent = NIGHT_META[1].title;
    hudHint.textContent = "0%";

    function stampPoint(x, y, rad, t) {
      fCtx.drawImage(brushStamp, x - rad, y - rad, rad * 2, rad * 2);

      const cMin = Math.max(0, Math.floor(((x - rad) / sw) * cols));
      const cMax = Math.min(cols - 1, Math.floor(((x + rad) / sw) * cols));
      const rMin = Math.max(0, Math.floor(((y - rad) / sh) * rows));
      const rMax = Math.min(rows - 1, Math.floor(((y + rad) / sh) * rows));
      const rSq = (rad * 0.92) * (rad * 0.92);
      for (let rr = rMin; rr <= rMax; rr++) {
        const cy = ((rr + 0.5) / rows) * sh;
        const dy = cy - y;
        for (let cc = cMin; cc <= cMax; cc++) {
          const idx = rr * cols + cc;
          if (!grid[idx]) {
            const cx = ((cc + 0.5) / cols) * sw;
            const dx = cx - x;
            if (dx * dx + dy * dy <= rSq) {
              grid[idx] = 1;
              clearedCount++;
            }
          }
        }
      }
      if (Math.random() < 0.28) sparks.burst(x, y, 2, "#ffe5b0");
      if (t - lastSoundAt > 0.24) {
        lastSoundAt = t;
        const pct = Math.min(1, clearedCount / (cols * rows * targetPct));
        playChime(587.33 + pct * 260, 0.045, 0.45);
      }
    }

    function flushWipes(t) {
      if (!pendingPts.length || finishing) return;
      touched = true;
      const rad = mobile ? 58 : 70;
      const stepDist = rad * 0.34;
      fCtx.save();
      fCtx.globalCompositeOperation = "destination-out";

      for (let i = 0; i < pendingPts.length; i++) {
        const pt = pendingPts[i];
        if (pt.fresh || lastX === null) {
          stampPoint(pt.x, pt.y, rad, t);
          lastX = pt.x;
          lastY = pt.y;
          continue;
        }
        const dx = pt.x - lastX;
        const dy = pt.y - lastY;
        const dist = Math.hypot(dx, dy);
        if (dist < 4) continue;
        const steps = Math.min(18, Math.ceil(dist / stepDist));
        for (let s = 1; s <= steps; s++) {
          const u = s / steps;
          stampPoint(lastX + dx * u, lastY + dy * u, rad, t);
        }
        lastX = pt.x;
        lastY = pt.y;
      }
      fCtx.restore();
      pendingPts.length = 0;

      const pct = Math.min(1, clearedCount / (cols * rows * targetPct));
      const pctInt = Math.round(pct * 100);
      if (pctInt !== lastPctInt) {
        lastPctInt = pctInt;
        hudHint.textContent = `${pctInt}%`;
      }
      if (pct >= 1) {
        finishing = true;
        playShimmerChord([523.25, 659.25, 783.99, 987.77]);
      }
    }

    return {
      night: 1,
      onComplete,
      onResize: paintFrost,
      onDown(x, y) {
        if (!finishing) pendingPts.push({ x, y, fresh: true });
      },
      onMove(x, y, down) {
        if (down && !finishing) pendingPts.push({ x, y, fresh: false });
      },
      onUp() {
        lastX = lastY = null;
      },
      step(dt, t) {
        flushWipes(t);
        rCtx.clearRect(0, 0, sw, sh);
        if (finishing) {
          fade = Math.max(0, fade - dt * 2.1);
          if (fade <= 0.01) {
            closeRitual(true);
            return;
          }
        }
        rCtx.save();
        rCtx.globalAlpha = fade;
        rCtx.drawImage(frost, 0, 0, sw, sh);
        if (!touched && !finishing) {
          const gx = sw * 0.5 + Math.cos(t * 2.2) * (mobile ? 52 : 76);
          const gy = sh * 0.52 + Math.sin(t * 4.4) * 20;
          rCtx.strokeStyle = "rgba(255, 240, 200, 0.72)";
          rCtx.lineWidth = 2;
          rCtx.beginPath();
          rCtx.arc(gx, gy, 18, 0, TAU);
          rCtx.stroke();
        }
        rCtx.restore();
        sparks.stepAndDraw(rCtx, dt);
      },
    };
  }

  // Night 2: Illuminate real Virgo (处女座) constellation across 7 anchor stars ending on Spica (角宿一)
  function buildNight2(onComplete) {
    let stepIdx = 0;
    let finishing = false;
    let finishAt = 0;
    const litStars = new Set();
    const litEdges = new Set();
    const notes = [523.25, 587.33, 659.25, 783.99, 880.0, 987.77, 1046.5];
    const sparks = makeSparks();
    hudTitle.textContent = NIGHT_META[2].title;
    hudHint.textContent = `0 / ${VIRGO_STEPS.length}`;

    function checkStar(px, py) {
      if (finishing) return;
      const step = VIRGO_STEPS[stepIdx];
      if (!step) return;
      const pts = virgoPoints();
      const [sx, sy] = pts[step.tap];
      const hitR = mobile ? 42 : 36;
      if (Math.hypot(px - sx, py - sy) <= hitR) {
        playChime(notes[stepIdx % notes.length], 0.14, 1.3);
        const isSpica = step.tap === 5;
        sparks.burst(sx, sy, isSpica ? 24 : 15, isSpica ? "#dff0ff" : "#ffe9b8");
        step.stars.forEach((s) => litStars.add(s));
        step.edges.forEach((e) => litEdges.add(e));
        stepIdx++;
        hudHint.textContent = `${stepIdx} / ${VIRGO_STEPS.length}`;
        if (stepIdx >= VIRGO_STEPS.length) {
          finishing = true;
          finishAt = skyTime;
          playShimmerChord([523.25, 659.25, 783.99, 1046.5]);
          launchCometToDeer();
          setTimeout(() => closeRitual(true), 880);
        }
      }
    }

    return {
      night: 2,
      onComplete,
      onDown: checkStar,
      onMove: (x, y, down) => {
        if (down) checkStar(x, y);
      },
      step(dt, t) {
        rCtx.clearRect(0, 0, sw, sh);
        const pts = virgoPoints();
        const targetStarIdx = finishing ? -1 : VIRGO_STEPS[stepIdx]?.tap;

        // 1. Whisper-faint celestial blueprint lines for unlit Virgo edges
        rCtx.save();
        rCtx.lineWidth = 0.9;
        rCtx.setLineDash([3, 6]);
        for (let ei = 0; ei < VIRGO_EDGES.length; ei++) {
          if (litEdges.has(ei)) continue;
          const [a, b] = VIRGO_EDGES[ei];
          const [x1, y1] = pts[a];
          const [x2, y2] = pts[b];
          drawGappedStarLine(rCtx, x1, y1, x2, y2, 9, 9, 0.16, "silver");
        }
        rCtx.setLineDash([]);

        // 2. Luminous silver-gold silk threads for illuminated Virgo edges
        rCtx.lineWidth = 1.45;
        for (const ei of litEdges) {
          const [a, b] = VIRGO_EDGES[ei];
          const [x1, y1] = pts[a];
          const [x2, y2] = pts[b];
          const g1 = VIRGO_STARS[a].mag < 1.5 ? 13 : 8;
          const g2 = VIRGO_STARS[b].mag < 1.5 ? 13 : 8;
          drawGappedStarLine(rCtx, x1, y1, x2, y2, g1, g2, finishing ? 0.62 : 0.48, "silver");
        }
        rCtx.restore();

        // 3. All 11 authentic Virgo stars
        for (let i = 0; i < pts.length; i++) {
          const [x, y] = pts[i];
          const star = VIRGO_STARS[i];
          const isLit = litStars.has(i);
          const isTarget = i === targetStarIdx;

          if (isTarget) {
            const pulse = 15 + Math.sin(t * 4.2) * 5;
            rCtx.save();
            rCtx.strokeStyle =
              star.tint === "spica"
                ? "rgba(186, 224, 255, 0.88)"
                : "rgba(255, 232, 174, 0.85)";
            rCtx.lineWidth = 1.5;
            rCtx.beginPath();
            rCtx.arc(x, y, pulse, 0, TAU);
            rCtx.stroke();
            rCtx.restore();
          }

          drawCelestialStar(
            rCtx,
            x,
            y,
            star,
            t,
            i,
            isLit ? 1.15 : isTarget ? 1.05 : 0.42,
          );
        }
        sparks.stepAndDraw(rCtx, dt);
      },
    };
  }

  // Night 3: Hold to warm & release 3 sky lanterns (no redundant canvas microcopy)
  function buildNight3(onComplete) {
    const target = 3;
    let released = 0;
    let holding = false;
    let charge = 0;
    let finishing = false;
    const rising = [];
    const sparks = makeSparks();
    const notes = [523.25, 659.25, 783.99];
    hudTitle.textContent = NIGHT_META[3].title;
    hudHint.textContent = `长按 · 0 / ${target}`;

    function lanternPos() {
      return [sw * 0.5, sh * (mobile ? 0.56 : 0.60)];
    }

    function launchLantern() {
      const [lx, ly] = lanternPos();
      rising.push({
        x: lx,
        y: ly - charge * 18,
        vx: rand(-14, 14),
        vy: 96,
        scale: (mobile ? 2.6 : 3.2) + charge * 0.35,
        alpha: 1,
        phase: rand(0, TAU),
      });
      playChime(notes[released % notes.length], 0.15, 1.35);
      sparks.burst(lx, ly + 18, 22, "#ffd98c");
      released++;
      holding = false;
      charge = 0;
      hudHint.textContent = `长按 · ${released} / ${target}`;
      if (released >= target) {
        finishing = true;
        playShimmerChord([523.25, 659.25, 783.99, 1046.5]);
        setTimeout(() => closeRitual(true), 760);
      }
    }

    return {
      night: 3,
      onComplete,
      onDown() {
        if (finishing) return;
        holding = true;
        playChime(392.0, 0.06, 0.55);
      },
      onUp() {
        if (finishing) return;
        if (holding && charge >= 0.68) {
          launchLantern();
        } else {
          holding = false;
        }
      },
      step(dt, t) {
        rCtx.clearRect(0, 0, sw, sh);
        if (holding && !finishing) {
          charge = Math.min(1, charge + dt * 1.45);
          if (Math.random() < 0.45) {
            const [lx, ly] = lanternPos();
            sparks.burst(lx + rand(-16, 16), ly + 22 - charge * 18, 1, "#ffd484");
          }
          if (charge >= 1) launchLantern();
        } else {
          charge = Math.max(0, charge - dt * 2.2);
        }

        // Released lanterns drifting gently upward
        for (const rl of rising) {
          rl.y -= rl.vy * dt;
          rl.x += (rl.vx + Math.sin(t * 1.6 + rl.phase) * 12) * dt;
          rl.vy += 18 * dt;
          rl.scale = Math.max(0.85, rl.scale - dt * 0.72);
          rl.alpha = Math.max(0, rl.alpha - dt * 0.34);
          drawSkyLantern(rCtx, rl.x, rl.y, rl.scale, rl.alpha, 0.55, t);
        }

        // Active showcase lantern waiting in center (visual affordance only — zero floating microcopy)
        if (!finishing) {
          const [lx, ly] = lanternPos();
          const bob = Math.sin(t * 2.1) * 5.5 - charge * 18;
          const baseScale = mobile ? 2.6 : 3.2;
          const sc = baseScale + charge * 0.38;
          const ringR = mobile ? 58 : 68;

          // Subtle breathing invitation ring when idle; luminous charge arc while holding
          rCtx.save();
          if (!holding && charge < 0.02) {
            const breathe = (t * 0.55) % 1;
            rCtx.strokeStyle = `rgba(255, 224, 158, ${(1 - breathe) * 0.38})`;
            rCtx.lineWidth = 1.4;
            rCtx.beginPath();
            rCtx.arc(lx, ly + bob, ringR * (0.85 + breathe * 0.38), 0, TAU);
            rCtx.stroke();
          }
          rCtx.strokeStyle = "rgba(255, 224, 158, 0.22)";
          rCtx.lineWidth = 1.8;
          rCtx.beginPath();
          rCtx.arc(lx, ly + bob, ringR, 0, TAU);
          rCtx.stroke();
          if (charge > 0.01) {
            rCtx.strokeStyle = "#ffe09a";
            rCtx.lineWidth = 2.8;
            rCtx.lineCap = "round";
            rCtx.beginPath();
            rCtx.arc(lx, ly + bob, ringR, -Math.PI / 2, -Math.PI / 2 + TAU * charge);
            rCtx.stroke();
          }
          rCtx.restore();

          drawSkyLantern(rCtx, lx, ly + bob, sc, 0.98, charge, t);
        }
        sparks.stepAndDraw(rCtx, dt);
      },
    };
  }

  // Night 4: Brush snow off 3 gleaming spots on the Christmas tree
  function buildNight4(onComplete) {
    const spots = [
      { u: -0.27, v: 0.61, snow: 1, done: false },
      { u: 0.31, v: 0.44, snow: 1, done: false },
      { u: -0.34, v: 0.31, snow: 1, done: false },
    ];
    const notes = [659.25, 783.99, 1046.5];
    let found = 0;
    let finishing = false;
    let lastX = 0, lastY = 0;
    const sparks = makeSparks();
    hudTitle.textContent = NIGHT_META[4].title;
    hudHint.textContent = "0 / 3";

    function scrub(x, y, vx, vy, tapBoost = 0) {
      if (finishing) return;
      const hitR = mobile ? 46 : 44;
      for (const s of spots) {
        if (s.done) continue;
        const [sx, sy] = treeToWorld(s.u, s.v);
        if (Math.hypot(x - sx, y - sy) <= hitR) {
          const delta = tapBoost || clamp(Math.hypot(vx, vy) / 140, 0.08, 0.28);
          s.snow = Math.max(0, s.snow - delta);
          const tr = worldToTree(x, y);
          if (tr) window.beaconTree?.brushAt?.(tr.lx, tr.ly, vx, vy);
          sparks.burst(sx + rand(-10, 10), sy + rand(-8, 8), 3, "#e4f2ff");
          if (s.snow <= 0.02) {
            s.done = true;
            playChime(notes[found], 0.15, 1.3);
            sparks.burst(sx, sy, 18, "#ffe7a8");
            found++;
            hudHint.textContent = `${found} / 3`;
            if (found >= spots.length) {
              finishing = true;
              window.beaconTree?.setBonusCharms?.(true);
              playShimmerChord([523.25, 659.25, 783.99, 1046.5]);
              setTimeout(() => closeRitual(true), 580);
            }
          }
        }
      }
    }

    return {
      night: 4,
      onComplete,
      onDown(x, y) {
        lastX = x;
        lastY = y;
        scrub(x, y, 12, 8, 0.42);
      },
      onMove(x, y, down) {
        if (!down) return;
        scrub(x, y, x - lastX, y - lastY, 0);
        lastX = x;
        lastY = y;
      },
      step(dt, t) {
        rCtx.clearRect(0, 0, sw, sh);
        for (let i = 0; i < spots.length; i++) {
          const s = spots[i];
          const [sx, sy] = treeToWorld(s.u, s.v);
          rCtx.save();
          if (s.done) {
            // Uncovered golden sparkle halo
            const g = rCtx.createRadialGradient(sx, sy, 0, sx, sy, 22);
            g.addColorStop(0, "rgba(255, 248, 214, 0.85)");
            g.addColorStop(1, "rgba(255, 212, 126, 0)");
            rCtx.globalCompositeOperation = "screen";
            rCtx.fillStyle = g;
            rCtx.beginPath();
            rCtx.arc(sx, sy, 22, 0, TAU);
            rCtx.fill();
          } else {
            // Faint golden beacon peeking beneath a plush snow mound
            const pulse = 0.65 + 0.35 * Math.sin(t * 3.8 + i * 2);
            const ring = 22 + Math.sin(t * 3.2 + i) * 5;
            rCtx.strokeStyle = `rgba(255, 232, 174, ${0.72 * pulse})`;
            rCtx.lineWidth = 1.6;
            rCtx.beginPath();
            rCtx.arc(sx, sy, ring, 0, TAU);
            rCtx.stroke();

            // Plush snow mound covering the charm
            const mr = (15 + 10 * s.snow);
            const sg = rCtx.createRadialGradient(sx - 4, sy - 4, 2, sx, sy, mr);
            sg.addColorStop(0, `rgba(248, 252, 255, ${0.9 * s.snow})`);
            sg.addColorStop(0.65, `rgba(202, 224, 248, ${0.72 * s.snow})`);
            sg.addColorStop(1, "rgba(180, 210, 245, 0)");
            rCtx.fillStyle = sg;
            rCtx.beginPath();
            rCtx.ellipse(sx, sy, mr * 1.15, mr * 0.82, 0, 0, TAU);
            rCtx.fill();

            // Twinkling peek-through star glint
            rCtx.fillStyle = `rgba(255, 242, 188, ${pulse})`;
            rCtx.beginPath();
            rCtx.arc(sx, sy, 3.2, 0, TAU);
            rCtx.fill();
          }
          rCtx.restore();
        }
        sparks.stepAndDraw(rCtx, dt);
      },
    };
  }

  // Night 5: Festive Sticker Decorating on the Tree (tap-to-hang, drag from tray, & drag/tap placed stickers to move or remove)
  function buildNight5(onComplete) {
    let selectedId = STICKER_DEFS[0].id;
    const sparks = makeSparks();
    const minNeeded = 3;
    const notes = [523.25, 587.33, 659.25, 783.99, 880.0];
    let drag = null; // { id, x, y, startX, startY, active, fromIndex, original }

    hudTitle.textContent = NIGHT_META[5].title;
    function syncHud() {
      const n = placedStickers.length;
      hudHint.textContent = n < minNeeded ? `${n} / ${minNeeded}` : `${n}`;
      stickerDoneBtn.disabled = n < minNeeded;
      stickerUndoBtn.disabled = n === 0;
    }

    function isInsideTree(tr) {
      if (!tr) return false;
      return tr.onTree || (tr.v >= 0.14 && tr.v <= 0.88 && Math.abs(tr.u) <= (1 - tr.v) * 0.96 + 0.16);
    }

    function selectSticker(id) {
      selectedId = id;
      for (const b of stickerTrayList.children) {
        const isSel = b.dataset.sticker === selectedId;
        b.classList.toggle("active", isSel);
        b.setAttribute("aria-selected", String(isSel));
      }
    }

    function placeNewSticker(id, x, y) {
      const tr = worldToTree(x, y);
      if (!isInsideTree(tr) || placedStickers.length >= 12) return false;
      placedStickers.push({
        id,
        u: clamp(tr.u, -0.82, 0.82),
        v: clamp(tr.v, 0.16, 0.86),
        rot: rand(-0.16, 0.16),
      });
      saveStickers();
      renderPlacedStickers();
      playChime(notes[placedStickers.length % notes.length], 0.13, 0.85);
      sparks.burst(x, y, 14, "#ffe7a8");
      syncHud();
      return true;
    }

    function findPlacedSticker(x, y) {
      const hitR = mobile ? 24 : 22;
      for (let i = placedStickers.length - 1; i >= 0; i--) {
        const st = placedStickers[i];
        const [sx, sy] = treeToWorld(st.u, st.v);
        if (Math.hypot(x - sx, y - sy) <= hitR) return i;
      }
      return -1;
    }

    // Window-level drag tracking when dragging directly from the bottom tray
    const onTrayMove = (e) => {
      if (!drag || drag.fromIndex !== -1) return;
      const x = e.clientX - rRectLeft;
      const y = e.clientY - rRectTop;
      if (!drag.active && Math.hypot(x - drag.startX, y - drag.startY) > 10) {
        drag.active = true;
      }
      drag.x = x;
      drag.y = y;
    };
    const onTrayEnd = (e) => {
      if (!drag || drag.fromIndex !== -1) return;
      const d = drag;
      drag = null;
      if (d.active) {
        const x = e.clientX - rRectLeft;
        const y = e.clientY - rRectTop;
        placeNewSticker(d.id, x, y);
      }
    };
    window.addEventListener("pointermove", onTrayMove);
    window.addEventListener("pointerup", onTrayEnd);
    window.addEventListener("pointercancel", onTrayEnd);

    // Build icon-only sticker picker buttons (tap to select OR drag straight onto tree)
    stickerTrayList.replaceChildren();
    for (const def of STICKER_DEFS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sticker-pick" + (def.id === selectedId ? " active" : "");
      btn.dataset.sticker = def.id;
      btn.setAttribute("role", "option");
      btn.setAttribute("aria-label", def.label);
      btn.setAttribute("aria-selected", String(def.id === selectedId));
      btn.title = def.label;
      const ic = document.createElement("canvas");
      ic.width = ic.height = 96;
      ic.getContext("2d").drawImage(getStickerSprite(def.id), 0, 0);
      btn.append(ic);
      btn.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        const b = rCanvas.getBoundingClientRect();
        rRectLeft = b.left;
        rRectTop = b.top;
        selectSticker(def.id);
        playChime(659.25, 0.08, 0.45);
        const x = e.clientX - rRectLeft;
        const y = e.clientY - rRectTop;
        drag = { id: def.id, x, y, startX: x, startY: y, active: false, fromIndex: -1, original: null };
      });
      stickerTrayList.append(btn);
    }

    stickerUndoBtn.onclick = (e) => {
      e.stopPropagation();
      if (!placedStickers.length) return;
      placedStickers.pop();
      saveStickers();
      renderPlacedStickers();
      syncHud();
    };
    stickerDoneBtn.onclick = (e) => {
      e.stopPropagation();
      if (placedStickers.length < minNeeded) return;
      playShimmerChord([523.25, 659.25, 783.99, 1046.5]);
      closeRitual(true);
    };

    stickerTray.hidden = false;
    renderPlacedStickers();
    syncHud();

    return {
      night: 5,
      onComplete,
      onCleanup() {
        drag = null;
        window.removeEventListener("pointermove", onTrayMove);
        window.removeEventListener("pointerup", onTrayEnd);
        window.removeEventListener("pointercancel", onTrayEnd);
      },
      onDown(x, y) {
        const hitIdx = findPlacedSticker(x, y);
        if (hitIdx >= 0) {
          // Pick up existing placed sticker: drag to reposition, or tap / drag off-tree to remove
          const [removed] = placedStickers.splice(hitIdx, 1);
          renderPlacedStickers();
          drag = {
            id: removed.id,
            x,
            y,
            startX: x,
            startY: y,
            active: true,
            moved: false,
            fromIndex: hitIdx,
            original: removed,
          };
          return;
        }
        placeNewSticker(selectedId, x, y);
      },
      onMove(x, y, down) {
        if (!down || !drag || drag.fromIndex < 0) return;
        drag.x = x;
        drag.y = y;
        if (Math.hypot(x - drag.startX, y - drag.startY) > 10) drag.moved = true;
      },
      onUp(x, y) {
        if (!drag || drag.fromIndex < 0) return;
        const d = drag;
        drag = null;
        if (!d.moved) {
          // Clean single tap on placed sticker -> remove that specific sticker
          saveStickers();
          renderPlacedStickers();
          sparks.burst(x, y, 8, "#d4e6ff");
          syncHud();
          return;
        }
        const tr = worldToTree(x, y);
        if (isInsideTree(tr)) {
          placedStickers.push({
            id: d.id,
            u: clamp(tr.u, -0.82, 0.82),
            v: clamp(tr.v, 0.16, 0.86),
            rot: d.original?.rot ?? rand(-0.14, 0.14),
          });
          playChime(notes[placedStickers.length % notes.length], 0.11, 0.7);
          sparks.burst(x, y, 10, "#ffe7a8");
        } else {
          // Dragged off tree -> cleanly remove
          sparks.burst(x, y, 8, "#d4e6ff");
        }
        saveStickers();
        renderPlacedStickers();
        syncHud();
      },
      step(dt, t) {
        rCtx.clearRect(0, 0, sw, sh);
        // Subtle dashed glow cue around tree center before first sticker
        if (placedStickers.length === 0 && !drag?.active) {
          const [tx, ty] = treeToWorld(0, 0.5);
          const pulse = 0.45 + 0.3 * Math.sin(t * 3.2);
          rCtx.save();
          rCtx.strokeStyle = `rgba(255, 228, 168, ${pulse})`;
          rCtx.setLineDash([6, 6]);
          rCtx.lineWidth = 1.6;
          rCtx.beginPath();
          rCtx.arc(tx, ty, mobile ? 52 : 68, 0, TAU);
          rCtx.stroke();
          rCtx.setLineDash([]);
          rCtx.restore();
        }
        // Floating preview while dragging a sticker from tray or moving one on the tree
        if (drag?.active) {
          const m = window.beaconTree?.metrics?.();
          const sz = Math.round(clamp((m?.height || 420) * 0.095, 38, 60));
          const overTree = isInsideTree(worldToTree(drag.x, drag.y));
          rCtx.save();
          rCtx.translate(drag.x, drag.y);
          rCtx.globalAlpha = overTree ? 0.96 : 0.62;
          if (overTree) {
            rCtx.shadowColor = "rgba(255, 224, 148, 0.68)";
            rCtx.shadowBlur = 16;
          }
          rCtx.drawImage(getStickerSprite(drag.id), -sz / 2, -sz / 2, sz, sz);
          rCtx.restore();
        }
        sparks.stepAndDraw(rCtx, dt);
      },
    };
  }

  // Night 6 (12/24): Acoustic Grand Piano in original Db Major (1=Db, EveryonePiano #0001528 m.42-43)
  // Exact chorus opening ("Merry, Merry Christmas"): 3 - 5 - 3 - 5 - 2' - 3' => F4, Ab4, F4, Ab4, Eb5, F5
  // Zero letters/labels on keys — only the next key glows warmly!
  // On pressing the 6th key (F5), SYNCHRONOUSLY triggers onComplete() inside pointerdown for zero autoplay block.
  function buildNight6(onComplete) {
    // Original Db Major chorus melody MIDI sequence + warm left-hand harmonic support on key beats
    const sequence = [
      { midi: 65, bass: [49, 56] },         // F4  (Mer-)  + soft Db3/Ab3
      { midi: 68, bass: null },             // Ab4 (-ry)
      { midi: 65, bass: null },             // F4  (Mer-)
      { midi: 68, bass: null },             // Ab4 (-ry)
      { midi: 75, bass: [56, 61] },         // Eb5 (Christ-) + soft Ab3/Db4
      { midi: 77, bass: [49, 56, 61] },     // F5  (-mas)  + lush Db major bloom
    ];
    let stepIdx = 0;
    const sparks = makeSparks();
    const trails = [];
    const pressedUntil = new Map(); // midi -> timestamp for smooth key-depress animation
    const BLACK_SET = new Set([1, 3, 6, 8, 10]);

    hudTitle.textContent = NIGHT_META[6].title;
    hudHint.textContent = `0 / ${sequence.length}`;

    function computeKeyboard() {
      // Desktop: C4 (60) .. G5 (79) [12 white keys]; Mobile: E4 (64) .. G5 (79) [10 white keys]
      const startMidi = sw <= 520 ? 64 : 60;
      const endMidi = 79;
      const whiteMidis = [];
      for (let m = startMidi; m <= endMidi; m++) {
        if (!BLACK_SET.has(m % 12)) whiteMidis.push(m);
      }
      const nW = whiteMidis.length;
      const padX = sw <= 520 ? 12 : 24;
      const maxCaseW = sw <= 520 ? sw - padX * 2 : Math.min(620, sw - 64);
      const keyW = (maxCaseW - 20) / nW;
      const keyH = sw <= 520 ? 138 : 158;
      const blackW = keyW * 0.62;
      const blackH = keyH * 0.61;
      const caseW = keyW * nW + 20;
      const caseH = keyH + 26;
      const caseX = (sw - caseW) * 0.5;
      const caseY = sh - caseH - (sw <= 520 ? 22 : 34);
      const keysX = caseX + 10;
      const keysY = caseY + 16;

      const whites = whiteMidis.map((midi, idx) => ({
        midi,
        black: false,
        x: keysX + idx * keyW,
        y: keysY,
        w: keyW,
        h: keyH,
      }));
      const blacks = [];
      for (let i = 0; i < whiteMidis.length - 1; i++) {
        const nextMidi = whiteMidis[i] + 1;
        if (BLACK_SET.has(nextMidi % 12)) {
          blacks.push({
            midi: nextMidi,
            black: true,
            x: keysX + (i + 1) * keyW - blackW * 0.5,
            y: keysY,
            w: blackW,
            h: blackH,
          });
        }
      }
      return { caseX, caseY, caseW, caseH, keysX, keysY, keyW, keyH, whites, blacks };
    }

    function hitTestKey(px, py) {
      const kb = computeKeyboard();
      const targetMidi = sequence[stepIdx]?.midi;

      // 1. Generous magnetic assist for the currently highlighted key (prevents thumb misses on mobile black/white borders)
      const targetBlack = kb.blacks.find((k) => k.midi === targetMidi);
      if (targetBlack) {
        const padX = mobile ? 11 : 8;
        const padBottom = mobile ? 16 : 12;
        if (
          px >= targetBlack.x - padX &&
          px <= targetBlack.x + targetBlack.w + padX &&
          py >= targetBlack.y - 8 &&
          py <= targetBlack.y + targetBlack.h + padBottom
        ) {
          return targetBlack;
        }
      }
      const targetWhite = kb.whites.find((k) => k.midi === targetMidi);
      if (targetWhite) {
        const padX = mobile ? 8 : 6;
        if (
          px >= targetWhite.x - padX &&
          px <= targetWhite.x + targetWhite.w + padX &&
          py >= targetWhite.y - 4 &&
          py <= targetWhite.y + targetWhite.h + 8
        ) {
          // Only override if pointer is NOT clearly inside the center of a neighboring non-target black key
          const deadCenterOtherBlack = kb.blacks.some(
            (b) => px >= b.x + 4 && px <= b.x + b.w - 4 && py >= b.y && py <= b.y + b.h - 6,
          );
          if (!deadCenterOtherBlack) return targetWhite;
        }
      }

      // 2. Standard free-play hit test for all other keys
      for (const k of kb.blacks) {
        if (px >= k.x - 2 && px <= k.x + k.w + 2 && py >= k.y - 4 && py <= k.y + k.h + 2) {
          return k;
        }
      }
      for (const k of kb.whites) {
        if (px >= k.x && px <= k.x + k.w && py >= k.y && py <= k.y + k.h + 4) {
          return k;
        }
      }
      return null;
    }

    return {
      night: 6,
      onComplete,
      onDown(px, py) {
        const hit = hitTestKey(px, py);
        if (!hit) return;
        pressedUntil.set(hit.midi, performance.now() / 1000 + 0.22);

        const cur = sequence[stepIdx];
        const kx = hit.x + hit.w * 0.5;
        const ky = hit.y + (hit.black ? hit.h * 0.65 : hit.h * 0.72);

        if (!cur || hit.midi !== cur.midi) {
          // Every piano key is genuinely playable even if exploring!
          playPianoNote(hit.midi, 0.16, 1.5);
          sparks.burst(kx, hit.y + 8, 6, "#d8e9ff");
          return;
        }

        // Exact melody key struck!
        playPianoNote(cur.midi, 0.27, 2.3);
        if (cur.bass) {
          cur.bass.forEach((bm, idx) => playPianoNote(bm, 0.085, 2.4, idx * 0.02));
        }
        sparks.burst(kx, ky, 18, "#ffe7a8");
        const [tipX, tipY] = treeToWorld(0, 0.98);
        trails.push({ sx: kx, sy: hit.y + 6, tx: tipX, ty: tipY, age: 0, life: 0.72 });

        stepIdx++;
        hudHint.textContent = `${stepIdx} / ${sequence.length}`;

        if (stepIdx >= sequence.length) {
          // Final F5 ("mas") struck -> SYNCHRONOUSLY trigger original Db-major chorus & finale!
          closeRitual(true);
        }
      },
      step(dt, t) {
        rCtx.clearRect(0, 0, sw, sh);
        const kb = computeKeyboard();
        const now = performance.now() / 1000;
        const targetMidi = sequence[stepIdx]?.midi ?? -1;
        const pulse = 0.5 + 0.5 * Math.sin(t * 4.4);

        // 1. Rising golden stardust trails streaming from struck piano keys to tree-top star
        rCtx.save();
        rCtx.globalCompositeOperation = "screen";
        for (let i = trails.length - 1; i >= 0; i--) {
          const tr = trails[i];
          tr.age += dt;
          if (tr.age >= tr.life) {
            trails.splice(i, 1);
            continue;
          }
          const p = tr.age / tr.life;
          const ease = 1 - Math.pow(1 - p, 2);
          const x = lerp(tr.sx, tr.tx, ease) + Math.sin(p * Math.PI) * 24;
          const y = lerp(tr.sy, tr.ty, ease) - Math.sin(p * Math.PI) * 32;
          rCtx.globalAlpha = (1 - p) * 0.92;
          const g = rCtx.createRadialGradient(x, y, 0, x, y, 12);
          g.addColorStop(0, "#fffdf2");
          g.addColorStop(0.45, "rgba(255, 214, 128, 0.65)");
          g.addColorStop(1, "rgba(255, 196, 98, 0)");
          rCtx.fillStyle = g;
          rCtx.beginPath();
          rCtx.arc(x, y, 12, 0, TAU);
          rCtx.fill();
        }
        rCtx.restore();

        // 2. Soft upward light beam above the highlighted target key
        const targetKey =
          kb.blacks.find((k) => k.midi === targetMidi) ||
          kb.whites.find((k) => k.midi === targetMidi);
        if (targetKey) {
          const cx = targetKey.x + targetKey.w * 0.5;
          rCtx.save();
          rCtx.globalCompositeOperation = "screen";
          const beam = rCtx.createLinearGradient(cx, kb.caseY - 64, cx, kb.keysY + 14);
          beam.addColorStop(0, "rgba(255, 224, 148, 0)");
          beam.addColorStop(1, `rgba(255, 224, 148, ${0.22 + 0.16 * pulse})`);
          rCtx.fillStyle = beam;
          rCtx.fillRect(targetKey.x - 2, kb.caseY - 64, targetKey.w + 4, 78 + (kb.keysY - kb.caseY));
          rCtx.restore();
        }

        // 3. Sleek midnight-ebony lacquered grand piano cabinet
        rCtx.save();
        rCtx.shadowColor = "rgba(3, 8, 22, 0.78)";
        rCtx.shadowBlur = 28;
        rCtx.shadowOffsetY = 10;
        const caseGrad = rCtx.createLinearGradient(0, kb.caseY, 0, kb.caseY + kb.caseH);
        caseGrad.addColorStop(0, "#19263e");
        caseGrad.addColorStop(0.14, "#0d1628");
        caseGrad.addColorStop(1, "#080f1d");
        rCtx.fillStyle = caseGrad;
        rCtx.beginPath();
        rCtx.roundRect(kb.caseX, kb.caseY, kb.caseW, kb.caseH, 14);
        rCtx.fill();
        rCtx.shadowColor = "transparent";

        // Fine champagne-gold piano trim & crimson keybed felt strip
        rCtx.strokeStyle = "rgba(242, 206, 138, 0.44)";
        rCtx.lineWidth = 1.2;
        rCtx.beginPath();
        rCtx.roundRect(kb.caseX, kb.caseY, kb.caseW, kb.caseH, 14);
        rCtx.stroke();

        rCtx.fillStyle = "#6c1f2c";
        rCtx.fillRect(kb.keysX, kb.keysY - 3, kb.caseW - 20, 4);

        // 4. Sculpted Ivory White Keys
        for (const k of kb.whites) {
          const isTarget = k.midi === targetMidi;
          const isPressed = (pressedUntil.get(k.midi) || 0) > now;
          const inset = 1.2;
          const x = k.x + inset;
          const y = k.y + (isPressed ? 2 : 0);
          const w = k.w - inset * 2;
          const h = k.h - (isPressed ? 2 : 0);

          const wg = rCtx.createLinearGradient(0, y, 0, y + h);
          if (isTarget) {
            wg.addColorStop(0, "#fff8e0");
            wg.addColorStop(0.55, "#ffe6a6");
            wg.addColorStop(1, "#f2c46c");
          } else if (isPressed) {
            wg.addColorStop(0, "#ded5c3");
            wg.addColorStop(1, "#cfc3ac");
          } else {
            wg.addColorStop(0, "#fcf9f2");
            wg.addColorStop(0.84, "#eee7d8");
            wg.addColorStop(1, "#d8cebb");
          }
          rCtx.fillStyle = wg;
          rCtx.beginPath();
          rCtx.roundRect(x, y, w, h, [0, 0, 6, 6]);
          rCtx.fill();

          if (isTarget) {
            rCtx.save();
            rCtx.strokeStyle = `rgba(255, 240, 192, ${0.7 + 0.3 * pulse})`;
            rCtx.lineWidth = 1.8;
            rCtx.beginPath();
            rCtx.roundRect(x + 0.8, y + 0.8, w - 1.6, h - 1.6, [0, 0, 5, 5]);
            rCtx.stroke();
            // Soft luminous pearl cue on lower key face (zero text!)
            const cx = x + w * 0.5;
            const cy = y + h - 22;
            const dotR = 4.2 + pulse * 1.6;
            rCtx.fillStyle = "#fffef4";
            rCtx.shadowColor = "rgba(255, 200, 96, 0.9)";
            rCtx.shadowBlur = 10;
            rCtx.beginPath();
            rCtx.arc(cx, cy, dotR, 0, TAU);
            rCtx.fill();
            rCtx.restore();
          }
        }

        // 5. Sculpted Glossy Ebony Black Keys
        for (const k of kb.blacks) {
          const isTarget = k.midi === targetMidi;
          const isPressed = (pressedUntil.get(k.midi) || 0) > now;
          const x = k.x;
          const y = k.y;
          const w = k.w;
          const h = k.h - (isPressed ? 2 : 0);

          // Cast shadow onto white keys beneath
          rCtx.fillStyle = "rgba(5, 10, 22, 0.45)";
          rCtx.beginPath();
          rCtx.roundRect(x + 2, y + 2, w + 1, h + 3, [0, 0, 5, 5]);
          rCtx.fill();

          const bg = rCtx.createLinearGradient(0, y, 0, y + h);
          if (isTarget) {
            bg.addColorStop(0, "#ffe8aa");
            bg.addColorStop(0.55, "#dfa64c");
            bg.addColorStop(1, "#b27426");
          } else if (isPressed) {
            bg.addColorStop(0, "#1c2434");
            bg.addColorStop(1, "#0c111d");
          } else {
            bg.addColorStop(0, "#313c52");
            bg.addColorStop(0.75, "#151d2e");
            bg.addColorStop(1, "#0b101c");
          }
          rCtx.fillStyle = bg;
          rCtx.beginPath();
          rCtx.roundRect(x, y, w, h, [0, 0, 5, 5]);
          rCtx.fill();

          // Subtle top specular ridge
          rCtx.fillStyle = isTarget
            ? "rgba(255, 252, 232, 0.42)"
            : "rgba(255, 255, 255, 0.12)";
          rCtx.beginPath();
          rCtx.roundRect(x + 2.5, y + 2, w - 5, h - 10, [0, 0, 3, 3]);
          rCtx.fill();

          if (isTarget) {
            rCtx.save();
            rCtx.strokeStyle = `rgba(255, 245, 210, ${0.75 + 0.25 * pulse})`;
            rCtx.lineWidth = 1.6;
            rCtx.beginPath();
            rCtx.roundRect(x + 0.8, y + 0.8, w - 1.6, h - 1.6, [0, 0, 4.5, 4.5]);
            rCtx.stroke();
            const cx = x + w * 0.5;
            const cy = y + h - 16;
            const dotR = 3.6 + pulse * 1.4;
            rCtx.fillStyle = "#fffef4";
            rCtx.shadowColor = "rgba(255, 224, 148, 0.95)";
            rCtx.shadowBlur = 10;
            rCtx.beginPath();
            rCtx.arc(cx, cy, dotR, 0, TAU);
            rCtx.fill();
            rCtx.restore();
          }
        }
        rCtx.restore();

        sparks.stepAndDraw(rCtx, dt);
      },
    };
  }

  function start(night, onComplete, options = {}) {
    if (active) closeRitual(false);
    const builders = [
      buildNight0,
      buildNight1,
      buildNight2,
      buildNight3,
      buildNight4,
      buildNight5,
      buildNight6,
    ];
    const build = builders[night];
    if (!build) {
      onComplete?.();
      return;
    }
    stage.hidden = false;
    stickerTray.hidden = true;
    layoutSky();

    const wrappedComplete = () => {
      if (night === 5 && placedStickers.length === 0) {
        ensureStarterStickers();
      }
      onComplete?.();
    };
    active = build(wrappedComplete, options);
  }

  // ---- Keepsake Reveal Card, Collection Box & Christmas Eve Envelope ----
  let revealTimer = null;
  let starWaveTimer = null;
  let envelopeTimer = null;
  let pendingEnvelopePrompt = false;

  function showKeepsakeReveal(night) {
    const card = get("keepsake-reveal");
    if (!card || night < 0 || night > 5) return;
    clearTimeout(revealTimer);
    const meta = NIGHT_META[night];
    get("keepsake-reveal-date").textContent = meta.date;
    get("keepsake-reveal-text").textContent = resolveNote(night);
    card.hidden = false;
    card.classList.remove("show");
    void card.offsetWidth;
    card.classList.add("show");
  }

  function hideKeepsakeReveal() {
    const card = get("keepsake-reveal");
    if (!card) return;
    card.classList.remove("show");
    card.hidden = true;
  }

  function openEnvelope() {
    const dlg = get("envelope-dialog");
    if (!dlg) return;
    const prompt = get("envelope-prompt");
    if (prompt) prompt.hidden = true;
    pendingEnvelopePrompt = false;
    const wrap = get("envelope-card");
    const letter = get("envelope-letter-body");
    if (letter) letter.textContent = resolveNote(6);
    if (wrap) wrap.classList.remove("unsealed");
    if (!dlg.open) {
      dlg.showModal();
      dlg.focus({ preventScroll: true });
    }
  }

  function openKeepsakes(litSet, onReplay) {
    if (litSet) currentLit = new Set(litSet);
    if (onReplay) onReplayCallback = onReplay;
    const dlg = get("keepsake-dialog");
    const list = get("keepsake-list");
    if (!dlg || !list) return;
    list.replaceChildren();

    for (let i = 0; i < 7; i++) {
      const unlocked = currentLit.has(i);
      const meta = NIGHT_META[i];
      const item = document.createElement("article");
      item.className =
        "keepsake-item" +
        (unlocked ? " unlocked" : " locked") +
        (i === 6 ? " finale-item" : "");

      const head = document.createElement("div");
      head.className = "keepsake-item-head";
      const label = document.createElement("span");
      label.className = "keepsake-item-date";
      label.textContent = meta.date + " · " + meta.title;
      head.append(label);
      if (!unlocked) {
        const mark = document.createElement("span");
        mark.className = "keepsake-lock-mark";
        mark.setAttribute("aria-label", "未点亮");
        mark.textContent = "✧";
        head.append(mark);
      }
      item.append(head);

      if (unlocked && i < 6) {
        const body = document.createElement("p");
        body.className = "keepsake-item-body";
        body.textContent = resolveNote(i);
        item.append(body);
      }

      if (unlocked) {
        const actions = document.createElement("div");
        actions.className = "keepsake-item-actions";
        if (i === 6) {
          const openBtn = document.createElement("button");
          openBtn.type = "button";
          openBtn.className = "primary keepsake-open-env";
          openBtn.textContent = "拆开平安夜信封";
          openBtn.onclick = () => {
            dlg.close();
            openEnvelope();
          };
          actions.append(openBtn);
        }
        const replayBtn = document.createElement("button");
        replayBtn.type = "button";
        replayBtn.className = "subtle keepsake-replay";
        replayBtn.textContent = i === 5 ? "贴纸" : i === 6 ? "重弹" : "重玩";
        replayBtn.setAttribute(
          "aria-label",
          i === 5 ? "装扮第六夜贴纸" : i === 6 ? "重弹第七夜钢琴" : `重玩${meta.title}`,
        );
        replayBtn.onclick = () => {
          dlg.close();
          if (onReplayCallback) onReplayCallback(i);
          else start(i, () => {});
        };
        actions.append(replayBtn);
        item.append(actions);
      }
      list.append(item);
    }
    dlg.showModal();
  }

  function updateCountUI() {
    const badge = get("keepsake-count");
    if (badge) badge.textContent = `${currentLit.size}/7`;
    const prompt = get("envelope-prompt");
    if (prompt && !currentLit.has(6)) {
      prompt.hidden = true;
      pendingEnvelopePrompt = false;
    }
  }

  function setContext(storageKey, litSet, onReplay) {
    const keyChanged = storageKey !== currentStorageKey;
    currentStorageKey = storageKey || currentStorageKey;
    currentLit = new Set(litSet || []);
    if (onReplay) onReplayCallback = onReplay;
    if (keyChanged || !placedStickers.length) {
      placedStickers = loadStickers(currentStorageKey);
    }
    if (currentLit.has(5) && placedStickers.length === 0) {
      ensureStarterStickers();
    }
    renderPlacedStickers();
    updateCountUI();
  }

  function onNightLit(night, litSet, fresh = false) {
    currentLit = new Set(litSet || []);
    if (night === 5 && placedStickers.length === 0) {
      ensureStarterStickers();
    }
    renderPlacedStickers();
    updateCountUI();
    if (!fresh) return;
    if (night === 6) {
      triggerMeteorShower();
      window.beaconWildlife?.celebrate?.();
      clearTimeout(starWaveTimer);
      clearTimeout(envelopeTimer);
      pendingEnvelopePrompt = true;
      // Second golden meteor wave synced with 8-point Beacon Star ignition (5.36s in tree.js)
      starWaveTimer = setTimeout(() => {
        if (!currentLit.has(6)) return;
        for (let i = 0; i < 4; i++) {
          setTimeout(() => spawnShootingStar(true), i * 240);
        }
      }, 5360);
      // Let tree sweep (0-3s), Beacon Star ignition (5.36-5.92s), and twin ripple rings (~7.5s) shine unobstructed
      envelopeTimer = setTimeout(() => {
        if (!currentLit.has(6) || !pendingEnvelopePrompt) return;
        openEnvelope();
      }, 7400);
    } else {
      clearTimeout(revealTimer);
      revealTimer = setTimeout(() => showKeepsakeReveal(night), 850);
    }
  }

  function clearStickers(storageKey) {
    placedStickers = [];
    saveLS(stickerStorageKey(storageKey || currentStorageKey), "[]");
    hideKeepsakeReveal();
    clearTimeout(starWaveTimer);
    clearTimeout(envelopeTimer);
    pendingEnvelopePrompt = false;
    const prompt = get("envelope-prompt");
    if (prompt) prompt.hidden = true;
    renderPlacedStickers();
  }

  function init() {
    if (skyCanvas) return;
    world = document.querySelector("main.world");
    skyCanvas = get("sky-magic");
    treeCanvas = get("tree-canvas");
    stickerLayer = get("tree-stickers");
    stage = get("ritual-stage");
    rCanvas = get("ritual-canvas");
    hudTitle = get("ritual-title");
    hudHint = get("ritual-hint");
    hudSkip = get("ritual-skip");
    hudClose = get("ritual-close");
    stickerTray = get("sticker-tray");
    stickerTrayList = get("sticker-tray-list");
    stickerDoneBtn = get("sticker-done");
    stickerUndoBtn = get("sticker-undo");
    if (!world || !skyCanvas || !stage || !rCanvas) return;

    skyCtx = skyCanvas.getContext("2d");
    rCtx = rCanvas.getContext("2d");
    seedSkyLanterns();
    layoutSky();

    const ro = new ResizeObserver(layoutSky);
    ro.observe(world);
    if (treeCanvas) ro.observe(treeCanvas);

    // Sync stickers gently when tree scatters into particles
    window.addEventListener("beacon-frame", () => {
      if (!stickerLayer) return;
      const m = window.beaconTree?.metrics?.();
      if (!m) return;
      const op = clamp(1 - (m.spread || 0) * 1.9);
      stickerLayer.style.opacity = op.toFixed(3);
    });

    // Pointer events for active mini-game canvas (zero getBoundingClientRect reflow on pointermove)
    let pointerDown = false;
    const toLocal = (e) => [e.clientX - rRectLeft, e.clientY - rRectTop];
    rCanvas.addEventListener("pointerdown", (e) => {
      if (!active) return;
      const b = rCanvas.getBoundingClientRect();
      rRectLeft = b.left;
      rRectTop = b.top;
      pointerDown = true;
      rCanvas.setPointerCapture?.(e.pointerId);
      const [x, y] = toLocal(e);
      active.onDown?.(x, y);
    });
    rCanvas.addEventListener("pointermove", (e) => {
      if (!active) return;
      const [x, y] = toLocal(e);
      active.onMove?.(x, y, pointerDown);
    });
    const endPtr = (e) => {
      if (!pointerDown) return;
      pointerDown = false;
      if (active) {
        const [x, y] = toLocal(e);
        active.onUp?.(x, y);
      }
    };
    rCanvas.addEventListener("pointerup", endPtr);
    rCanvas.addEventListener("pointercancel", endPtr);

    hudSkip.onclick = () => {
      // Skip synchronously triggers completion (still preserves user gesture for Night 7 audio!)
      closeRitual(true);
    };
    hudClose.onclick = () => closeRitual(false);

    const revealDismiss = get("keepsake-reveal-close");
    if (revealDismiss) revealDismiss.onclick = hideKeepsakeReveal;
    const revealBox = get("keepsake-reveal-open-box");
    if (revealBox) {
      revealBox.onclick = () => {
        hideKeepsakeReveal();
        openKeepsakes(currentLit, onReplayCallback);
      };
    }

    const envSeal = get("envelope-seal");
    if (envSeal) {
      envSeal.onclick = () => {
        const card = get("envelope-card");
        if (card) card.classList.add("unsealed");
        playShimmerChord([523.25, 659.25, 783.99, 1046.5]);
      };
    }
    const envDlg = get("envelope-dialog");
    if (envDlg) {
      envDlg.addEventListener("click", (e) => {
        if (e.target === envDlg) envDlg.close();
      });
    }
    const envPrompt = get("envelope-prompt");
    if (envPrompt) envPrompt.onclick = openEnvelope;

    requestAnimationFrame(animateSky);
  }

  window.beaconRituals = {
    init,
    start,
    setContext,
    onNightLit,
    openKeepsakes,
    openEnvelope,
    clearStickers,
    triggerMeteorShower,
    drawSkyOnCard,
    drawStickersOnCanvas,
    setMuted(m) {
      muted = Boolean(m);
    },
    getMeta() {
      return NIGHT_META;
    },
    getSavedCustomNotes,
    getSavedCustomFinale,
    saveCustomKeepsakes,
    resolveNote,
  };
})();
