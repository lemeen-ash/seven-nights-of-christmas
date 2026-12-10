(() => {
  const get = (id) => document.getElementById(id);
  const reducedSnow = matchMedia("(prefers-reduced-motion: reduce)");
  const narrowSnow = matchMedia("(max-width: 720px)");
  const nearSnow = document.createElement("div");
  nearSnow.className = "snowfall near-snow";
  nearSnow.setAttribute("aria-hidden", "true");
  get("frames").before(nearSnow);

  function scatterSnow() {
    const sky = get("snowfall");
    sky.replaceChildren();
    nearSnow.replaceChildren();
    if (reducedSnow.matches) return;
    const compact = narrowSnow.matches;
    // Smaller flakes pass behind the fir. The closest ones cross its lit branches.
    const layers = [
      {
        host: sky,
        count: compact ? 38 : 88,
        size: 1.5,
        fall: 22,
        opacity: 0.48,
      },
      {
        host: sky,
        count: compact ? 24 : 49,
        size: 3.1,
        fall: 12,
        opacity: 0.69,
      },
      {
        host: nearSnow,
        count: compact ? 6 : 13,
        size: 6.7,
        fall: 7.2,
        opacity: 0.7,
      },
    ];
    for (const { host, count, size, fall, opacity } of layers) {
      const field = document.createDocumentFragment();
      for (let i = 0; i < count; i++) {
        const flake = document.createElement("i");
        const duration = fall * (0.8 + Math.random() * 0.55);
        const drift = size * (4 + Math.random() * 13);
        const sway = size * (Math.random() - 0.5) * 10;
        flake.style.left = ((i + Math.random()) / count) * 104 - 3 + "%";
        flake.style.setProperty(
          "--size",
          size * (0.68 + Math.random() * 0.66) + "px",
        );
        flake.style.setProperty("--drift", drift + "px");
        flake.style.setProperty("--sway", sway + "px");
        flake.style.animationDuration = duration + "s";
        flake.style.animationDelay = -Math.random() * duration + "s";
        flake.style.opacity = opacity * (0.65 + Math.random() * 0.35);
        field.append(flake);
      }
      host.append(field);
    }
  }
  reducedSnow.addEventListener("change", scatterSnow);
  narrowSnow.addEventListener("change", scatterSnow);
  scatterSnow();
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
      limit:
        d.getMonth() === 11 ? Math.max(-1, Math.min(6, d.getDate() - 18)) : -1,
    };
  };
  const calendarOnly =
    document.documentElement.dataset.edition === "calendar" ||
    window.beaconGift?.edition === "calendar" ||
    Boolean(window.beaconGift?.photos?.length);
  window.beaconCalendarOnly = calendarOnly;
  const isRecipient =
    Boolean(window.beaconGift) ||
    new URLSearchParams(location.search).get("preview") === "recipient";
  window.beaconRecipient = isRecipient;
  if (isRecipient) {
    document.documentElement.dataset.recipient = "true";
    const cardBtn = get("save-keepsake-card");
    if (cardBtn) cardBtn.hidden = false;
  }
  let forcedDemo = !calendarOnly && Array.isArray(window.beaconGift?.lights),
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
    const oldLimit = limit;
    demo = !calendarOnly && forcedDemo;
    limit = demo ? 6 : date.limit;
    const nextKey =
      "seven-nights-" +
      date.year +
      (calendarOnly ? "-manual" : demo ? "-preview" : "-advent") +
      (window.beaconGift?.id ? "-" + window.beaconGift.id : "");
    if (force || key !== nextKey || oldLimit !== limit) {
      if ((key && key !== nextKey) || (!demo && sounded > limit)) {
        pendingFinal = false;
        window.beaconSound.stop();
        sounded = -1;
      }
      key = nextKey;
      if (calendarOnly) {
        lit = new Set();
        for (let n = 0; n <= limit; n++) {
          if (read(key + "-night-" + n) === "1") lit.add(n);
        }
        selected = Math.max(0, limit);
      } else if (demo) {
        let stored;
        try {
          stored = JSON.parse(read(key));
        } catch {}
        const manual = Array.isArray(stored)
          ? stored
          : window.beaconGift?.lights || [];
        lit = new Set(
          manual.filter((n) => Number.isInteger(n) && n >= 0 && n <= 6),
        );
        selected = firstUnlit() ?? 6;
      } else {
        lit = new Set(Array.from({ length: limit + 1 }, (_, n) => n));
        selected = Math.max(0, limit);
      }
      window.beaconTree.setLit([...lit]);
    }
  }
  function targetNight() {
    return lit.has(selected) ? (firstUnlit() ?? selected) : selected;
  }
  const nightTitles = [
    "First Light",
    "Winter Glow",
    "Starry Eve",
    "Solstice Night",
    "Warm Snow",
    "Candlelight",
    "Merry Christmas",
  ];
  function render(newPhotoNight) {
    window.beaconPhotoLights(lit, newPhotoNight);
    window.beaconAurora.setLevel(lit.size);
    window.beaconWildlife?.setLightLevel(lit.size);
    window.beaconWildlife?.setUnlocked(lit, newPhotoNight !== undefined);
    window.beaconRituals?.setContext(key, lit, replayRitual);
    const upcoming = !demo && limit < 0;
    const dateEl = get("date");
    dateEl.hidden = upcoming;
    dateEl.textContent = upcoming
      ? ""
      : "12 月 " +
        (18 + selected) +
        " 日　/　第" +
        "一二三四五六七"[selected] +
        "夜";
    const heroTitle = get("hero-title");
    if (heroTitle) {
      heroTitle.textContent = upcoming
        ? "Silent Night"
        : selected === 6 && !lit.has(6)
          ? "Silent Night"
          : nightTitles[selected] || "Silent Night";
    }
    const target = targetNight();
    get("ignite").disabled = calendarOnly && upcoming;
    get("action").textContent = calendarOnly
      ? upcoming
        ? "12 月 18 日开启"
        : lit.has(target)
          ? "重听当晚音乐"
          : new Date().getDate() > 18 + target
            ? "补点 12 月 " + (18 + target) + " 日"
            : "点亮今夜"
      : upcoming
        ? "提前点亮第一夜"
        : !demo
          ? "播放当晚音乐"
          : !lit.has(selected)
            ? "点亮这一夜"
            : firstUnlit() !== undefined
              ? "点亮下一夜"
              : "重听当晚音乐";
    get("calendar-title").textContent = demo ? "十二月 · 试灯" : "十二月";
    const count = "已点亮 " + lit.size + " / 7";
    if (get("count").textContent !== count) get("count").textContent = count;
    get("mode").textContent = demo
      ? "返回正式日历"
      : upcoming
        ? ""
        : "提前试灯";
    get("reset-demo").hidden = !(demo && lit.size === 7);
    get("mode").hidden = calendarOnly || !get("mode").textContent;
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
      if (!upcoming && selected === n) btn.setAttribute("aria-current", "date");
      else btn.removeAttribute("aria-current");
    });
  }
  let formalFinaleKey;
  function finale() {
    if (!pendingFinal) return;
    pendingFinal = false;
    if (!demo) {
      formalFinaleKey = key;
      save(key + "-finale", "1");
    }
    window.beaconTree.ignite(6, true);
  }
  function play(n) {
    if (calendarOnly) {
      sync();
      if (n > limit || !lit.has(n)) return;
    }
    if (
      !demo &&
      n === 6 &&
      formalFinaleKey !== key &&
      read(key + "-finale") !== "1"
    )
      pendingFinal = true;
    sounded = n;
    get("enable-sound").hidden = true;
    window.beaconSound.play(n);
  }
  function completeLight(n) {
    if (calendarOnly && (n < 0 || n > limit)) return;
    if (pendingFinal && n !== 6) finale();
    selected = n;
    const fresh = !lit.has(n);
    if (fresh) {
      lit.add(n);
      if (calendarOnly) save(key + "-night-" + n, "1");
      else save(key, JSON.stringify([...lit]));
      if (n === 6) {
        pendingFinal = false;
        if (!demo) {
          formalFinaleKey = key;
          save(key + "-finale", "1");
        }
        window.beaconTree.ignite(6, true);
      } else {
        window.beaconTree.ignite(n, false);
      }
      window.beaconWildlife?.setUnlocked(lit, true);
      window.beaconWildlife?.onIgnite();
    }
    play(n);
    render(fresh ? n : undefined);
    if (fresh) {
      window.beaconRituals?.onNightLit(n, lit, true);
    }
  }
  function light(n) {
    if (calendarOnly && (n < 0 || n > limit)) return;
    selected = n;
    const fresh = !lit.has(n);
    if (fresh && window.beaconRituals) {
      render();
      window.beaconRituals.start(n, () => completeLight(n));
      return;
    }
    completeLight(n);
  }
  function replayRitual(n) {
    if (!window.beaconRituals) return;
    window.beaconRituals.start(
      n,
      () => {
        if (n === 6) {
          window.beaconTree.ignite(6, true);
          window.beaconRituals.triggerMeteorShower();
          window.beaconWildlife?.celebrate?.();
          play(6);
        } else {
          window.beaconNotice("已重温第" + "一二三四五六七"[n] + "夜小互动 ✦");
        }
        render();
      },
      { replay: true },
    );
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
    if (calendarOnly && limit < 0) return render();
    if (!demo && limit < 0) {
      forcedDemo = true;
      sync();
    }
    light(targetNight());
  };
  get("mode").onclick = () => {
    if (calendarOnly) return;
    forcedDemo = !forcedDemo;
    sync();
    render();
  };
  get("scatter-tree").onclick = () => window.beaconTree.scatter();
  get("reset-demo").onclick = async () => {
    if (demo && lit.size === 7) {
      if (
        !(await window.beaconConfirm(
          "重新试灯？",
          "本轮七盏灯将熄灭，正式日历和照片会保留。",
          "重新试灯",
        ))
      )
        return;
      window.beaconSound.stop();
      pendingFinal = false;
      lit.clear();
      selected = 0;
      save(key, "[]");
      window.beaconTree.setLit([]);
      window.beaconWildlife?.setUnlocked(lit, false);
      window.beaconRituals?.clearStickers(key);
    }
    render();
  };
  function mute() {
    window.beaconSound.setMuted(muted);
    window.beaconRituals?.setMuted(muted);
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
    if (calendarOnly) {
      if (sounded >= 0) play(sounded);
    } else window.beaconSound.retry();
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
        (d.night === 6 ? "正在播放" : "循环播放") + " · 第" + "一二三四五六七"[d.night] + "夜";
    }
    if (d.state === "blocked") {
      get("enable-sound").hidden = false;
      get("sound-info").textContent = d.reason;
    }
    if (d.state === "unavailable") {
      if (!isRecipient) {
        get("choose-sound").hidden = false;
        window.beaconNotice(d.reason);
      }
      get("sound-info").textContent = d.reason;
    }
    if (d.state === "ended") get("sound-info").textContent = "当晚片段已结束。";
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
    if (
      !(await window.beaconConfirm(
        "恢复默认音源？",
        "将移除此浏览器保存的录音副本，设备中的原文件会保留。",
        "恢复音源",
      ))
    )
      return;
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
    get("audio-file").focus();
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
  window.beaconConfirm = (title, consequence, action) => {
    const dialog = get("confirm-dialog");
    get("confirm-title").textContent = title;
    get("confirm-effect").textContent = consequence;
    get("confirm-action").textContent = action;
    dialog.returnValue = "cancel";
    return new Promise((resolve) => {
      dialog.addEventListener(
        "close",
        () => resolve(dialog.returnValue === "confirm"),
        { once: true },
      );
      dialog.showModal();
    });
  };
  function bindInfoTooltip(btnId, tipId, dialogId) {
    const infoBtn = get(btnId);
    const tip = get(tipId);
    const dlg = get(dialogId);
    if (!infoBtn || !tip || !dlg) return;
    const wrap = infoBtn.parentElement;
    let pinned = false;
    function showTip(open) {
      tip.hidden = !open;
      infoBtn.setAttribute("aria-expanded", String(open));
    }
    function dismissTip() {
      pinned = false;
      showTip(false);
    }
    infoBtn.onfocus = () => showTip(true);
    infoBtn.onblur = dismissTip;
    wrap.onpointerenter = (e) => {
      if (e.pointerType === "mouse") showTip(true);
    };
    wrap.onpointerleave = () => {
      if (!pinned && document.activeElement !== infoBtn) showTip(false);
    };
    infoBtn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      pinned = !pinned;
      showTip(pinned);
    };
    dlg.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !tip.hidden) {
        e.preventDefault();
        dismissTip();
      }
    });
    dlg.addEventListener("close", dismissTip);
  }
  bindInfoTooltip("photo-info", "storage-tip", "photos-dialog");
  bindInfoTooltip("notes-info", "notes-tip", "share-dialog");
  for (const btn of document.querySelectorAll("[data-close]"))
    btn.onclick = () => btn.closest("dialog").close();
  const keepsakesBtn = get("open-keepsakes");
  if (keepsakesBtn) {
    keepsakesBtn.onclick = () => window.beaconRituals?.openKeepsakes(lit, replayRitual);
  }
  window.beaconTree.init();
  window.beaconWildlife?.init();
  window.beaconRituals?.init();
  window.beaconSound.init();
  mute();
  let dateTimer;
  function refresh() {
    clearTimeout(dateTimer);
    sync();
    render();
    const now = new Date();
    const midnight = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1,
    );
    dateTimer = setTimeout(
      refresh,
      Math.min(30000, Math.max(1, midnight - now)),
    );
  }
  refresh();
  window.addEventListener("focus", refresh);
  window.addEventListener("pageshow", refresh);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refresh();
  });
  window.addEventListener("storage", (e) => {
    if (
      e.key === key ||
      (calendarOnly && (e.key === null || e.key.startsWith(key + "-night-")))
    ) {
      sync(true);
      render();
    }
    if (e.key === "seven-nights-muted") {
      muted = e.newValue === "true";
      mute();
    }
  });
})();
