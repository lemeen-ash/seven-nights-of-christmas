(() => {
  const get = (id) => document.getElementById(id);
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const snow = document.createDocumentFragment();
    const count = matchMedia("(max-width:720px)").matches ? 12 : 26;
    for (let i = 0; i < count; i++) {
      const flake = document.createElement("i");
      const depth = (i % 5) / 4;
      flake.style.left = ((i * 61.8) % 103) + "%";
      flake.style.setProperty("--size", 1.1 + depth * 2.6 + "px");
      flake.style.setProperty("--duration", 24 - 11 * depth + (i % 4) + "s");
      flake.style.animationDelay = -(i * 7.39) + "s";
      flake.style.opacity = 0.16 + depth * 0.26;
      snow.append(flake);
    }
    get("snowfall").append(snow);
  }
  const wishes = [
    "雪落在松针上，第一盏灯为你而亮。",
    "小铃铛亮了。愿你回家时，总有一扇窗亮着。",
    "把一枚松果，留给路过的小松鼠。",
    "把惦记系在红丝带上，送给远方的人。",
    "一封冬日来信，落在发光的枝头。",
    "让这盏小灯陪你走过长夜。",
    "星光亮到树梢。平安夜快乐。",
  ];
  const read = (key) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  };
  const save = (key, value) => {
    try {
      localStorage.setItem(key, value);
    } catch {}
  };
  const dateState = () => {
    const d = new Date();
    return {
      year: d.getFullYear(),
      limit: d.getMonth() === 11 ? Math.min(6, d.getDate() - 18) : -1,
    };
  };
  let forcedDemo = false,
    demo,
    limit,
    key,
    lit,
    selected,
    pendingFinal = false,
    sounded = -1;
  let muted = read("seven-nights-muted") === "true",
    timer;
  window.beaconNotice = (msg) => {
    clearTimeout(timer);
    get("feedback").textContent = msg;
    get("feedback").hidden = false;
    timer = setTimeout(() => (get("feedback").hidden = true), 4000);
  };
  const firstUnlit = () =>
    Array.from({ length: limit + 1 }, (_, n) => n).find((n) => !lit.has(n));
  function sync(force = false) {
    const date = dateState();
    demo = date.limit < 0 || forcedDemo;
    limit = demo ? 6 : date.limit;
    const nextKey =
      "seven-nights-" +
      date.year +
      (demo ? "-preview" : "-advent") +
      (window.beaconGift?.id ? "-" + window.beaconGift.id : "");
    if (force || key !== nextKey) {
      if (key && key !== nextKey) {
        pendingFinal = false;
        window.beaconSound.stop();
        sounded = -1;
      }
      key = nextKey;
      let stored;
      try {
        stored = JSON.parse(read(key));
      } catch {}
      lit = new Set(
        (Array.isArray(stored)
          ? stored
          : window.beaconGift?.lights || []
        ).filter((n) => Number.isInteger(n) && n >= 0 && n <= limit),
      );
      selected = demo ? (firstUnlit() ?? 6) : limit;
      window.beaconTree.setLit([...lit]);
    }
  }
  function render() {
    get("date").textContent =
      "12 月 " +
      (18 + selected) +
      " 日　/　第" +
      "一二三四五六七"[selected] +
      "夜";
    get("note").textContent = lit.has(selected)
      ? wishes[selected]
      : demo
        ? "12 月 18 日正式开灯。现在可以提前点亮七夜。"
        : "点亮枝头的挂饰，听这一夜的音乐。";
    get("action").textContent = lit.has(selected)
      ? firstUnlit() !== undefined
        ? "点亮下一夜"
        : "重听这一夜"
      : demo
        ? "提前点灯"
        : "点亮今夜";
    get("calendar-title").textContent = demo ? "提前试灯" : "平安夜倒数";
    get("count").textContent = "已点亮　" + lit.size + " / 7";
    get("mode").textContent =
      dateState().limit >= 0
        ? demo
          ? "返回正式日历"
          : "提前试灯"
        : lit.size === 7
          ? "重新试灯"
          : "";
    get("mode").hidden = !get("mode").textContent;
    [...get("days").children].forEach((btn, n) => {
      btn.disabled = n > limit;
      btn.classList.toggle("lit", lit.has(n));
      btn.setAttribute(
        "aria-label",
        "12月" +
          (18 + n) +
          "日，" +
          (btn.disabled ? "尚未开放" : lit.has(n) ? "已点亮" : "待点亮"),
      );
      if (selected === n) btn.setAttribute("aria-current", "date");
      else btn.removeAttribute("aria-current");
    });
  }
  function finale() {
    if (!pendingFinal) return;
    pendingFinal = false;
    window.beaconTree.ignite(6, true);
  }
  function play(n) {
    sounded = n;
    get("enable-sound").hidden = true;
    window.beaconSound.play(n);
  }
  function light(n) {
    if (pendingFinal && n !== 6) finale();
    selected = n;
    const fresh = !lit.has(n);
    if (fresh) {
      lit.add(n);
      save(key, JSON.stringify([...lit]));
      if (n === 6) pendingFinal = true;
      else window.beaconTree.ignite(n, false);
    }
    play(n);
    render();
  }
  for (let n = 0; n < 7; n++) {
    const btn = document.createElement("button");
    btn.textContent = 18 + n;
    btn.onclick = () => {
      sync();
      if (n > limit) return;
      selected = n;
      if (lit.has(n)) play(n);
      render();
    };
    get("days").append(btn);
  }
  get("ignite").onclick = () => {
    sync();
    light(lit.has(selected) ? (firstUnlit() ?? selected) : selected);
  };
  get("mode").onclick = () => {
    if (dateState().limit >= 0) {
      forcedDemo = !forcedDemo;
      sync();
    } else if (demo && lit.size === 7) {
      window.beaconSound.stop();
      pendingFinal = false;
      lit.clear();
      selected = 0;
      save(key, "[]");
      window.beaconTree.setLit([]);
    }
    render();
  };
  function mute() {
    window.beaconSound.setMuted(muted);
    get("mute").setAttribute("aria-pressed", String(muted));
    get("mute").textContent = muted ? "取消静音" : "静音";
  }
  get("mute").onclick = () => {
    muted = !muted;
    save("seven-nights-muted", String(muted));
    mute();
  };
  get("enable-sound").onclick = () => {
    get("enable-sound").hidden = true;
    window.beaconSound.retry();
  };
  window.addEventListener("beacon-audio", ({ detail: d }) => {
    if (
      d.night === 6 &&
      ["playing", "unavailable", "blocked"].includes(d.state)
    )
      finale();
    if (d.state === "playing") {
      get("choose-sound").hidden = true;
      get("enable-sound").hidden = true;
      get("sound-info").textContent =
        "正在播放 · 第" + "一二三四五六七"[d.night] + "夜";
    }
    if (d.state === "blocked") {
      get("enable-sound").hidden = false;
      get("sound-info").textContent = d.reason;
    }
    if (d.state === "unavailable") {
      get("choose-sound").hidden = false;
      window.beaconNotice(d.reason);
      get("sound-info").textContent = d.reason;
    }
    if (d.state === "ended")
      get("sound-info").textContent = "当晚片段已结束。点亮过的日期可以重听。";
  });
  get("audio-settings").onclick = () => get("audio-dialog").showModal();
  get("choose-sound").onclick = get("audio-settings").onclick;
  const audioStore = new Promise((resolve, reject) => {
    const req = indexedDB.open("seven-night-soundtrack", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("tracks");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  async function storedTrack(operation, mode) {
    const db = await audioStore;
    return new Promise((resolve, reject) => {
      const tx = db.transaction("tracks", mode);
      const req = operation(tx.objectStore("tracks"));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  }
  let fileChosen = false;
  const defaultSource = document.documentElement.dataset.soundtrack
    ? "本机预览音轨 · Lonely Christmas"
    : "英皇娱乐官方播放器";
  get("file-info").textContent = defaultSource;
  storedTrack((s) => s.get("recording"), "readonly")
    .then((file) => {
      if (file && !fileChosen && sounded === -1) {
        window.beaconSound.useFile(file);
        get("file-info").textContent = "本机音源 · " + file.name;
        get("clear-audio").hidden = false;
      }
    })
    .catch(() => {});
  get("clear-audio").onclick = async () => {
    try {
      await storedTrack((s) => s.delete("recording"), "readwrite");
    } catch {
      window.beaconNotice("浏览器存储暂时不可用。");
      return;
    }
    fileChosen = true;
    window.beaconSound.useFile(null);
    get("file-info").textContent = defaultSource;
    get("clear-audio").hidden = true;
    get("audio-file").value = "";
  };
  get("audio-file").onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    fileChosen = true;
    window.beaconSound.useFile(file);
    get("choose-sound").hidden = true;
    get("file-info").textContent = "本机音源 · " + file.name;
    get("clear-audio").hidden = false;
    get("audio-dialog").close();
    if (sounded >= 0) play(sounded);
    else window.beaconNotice("本机音源已就绪，点灯即可播放");
    try {
      await storedTrack((s) => s.put(file, "recording"), "readwrite");
    } catch {
      window.beaconNotice("本次可播放，浏览器空间不足，未保存音源。");
    }
  };
  for (const btn of document.querySelectorAll("[data-close]"))
    btn.onclick = () => btn.closest("dialog").close();
  window.beaconTree.init();
  window.beaconSound.init();
  mute();
  sync();
  render();
  function refresh() {
    sync();
    render();
  }
  setInterval(refresh, 30000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refresh();
  });
  window.addEventListener("storage", (e) => {
    if (e.key === key) {
      sync(true);
      render();
    }
    if (e.key === "seven-nights-muted") {
      muted = e.newValue === "true";
      mute();
    }
  });
})();
