(() => {
  const get = (id) => document.getElementById(id);
  const nights = Array.from({ length: 7 }, (_, i) => i);
  let lit = new Set();
  const gift = JSON.parse(
    document.getElementById("gift-data")?.textContent || "null",
  );
  window.beaconGift = gift;
  const albumName =
    "seven-night-photo-ornaments" + (gift?.id ? "-" + gift.id : "");
  let photos = [],
    frames = [],
    opened,
    editing = false,
    largeUrl,
    database;
  function db() {
    if (!database)
      database = new Promise((resolve, reject) => {
        const req = indexedDB.open(albumName, 1);
        req.onupgradeneeded = () =>
          req.result.createObjectStore("photos", {
            keyPath: "id",
            autoIncrement: true,
          });
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    return database;
  }
  const rim = 3,
    margin = 6;
  // Paint each miniature once. The live ornament and its postcard use the same artwork.
  function paintOrnament(ornament, longest, i) {
    const { node, img, art, ratio } = ornament;
    const photoWidth = Math.max(1, Math.round(longest * Math.min(1, ratio)));
    const photoHeight = Math.max(
      1,
      Math.round(longest * Math.min(1, 1 / ratio)),
    );
    const width = photoWidth + rim * 2,
      height = photoHeight + rim * 2;
    const cord = Math.round(9 + longest * 0.07 + (i % 3) * 2);
    const spriteWidth = width + 2 * margin,
      spriteHeight = height + cord + 2 * margin;
    const hitWidth = Math.max(44, width),
      hitHeight = Math.max(44, height);
    Object.assign(ornament, {
      width,
      height,
      cord,
      spriteWidth,
      spriteHeight,
      longest,
      hitWidth,
      hitHeight,
    });
    Object.assign(node.style, {
      width: hitWidth + "px",
      height: hitHeight + "px",
    });
    Object.assign(art.style, {
      width: spriteWidth + "px",
      height: spriteHeight + "px",
      left: (hitWidth - spriteWidth) / 2 + "px",
      top: (hitHeight - height) / 2 - cord - margin + "px",
      transformOrigin: "50% " + margin + "px",
    });
    art.width = spriteWidth * 3;
    art.height = spriteHeight * 3;
    const c = art.getContext("2d");
    c.scale(3, 3);
    c.translate(spriteWidth / 2, margin);
    // The two sides of the fine gold loop meet at a little brass cap.
    c.lineWidth = 0.8;
    c.strokeStyle = "#e3ba79";
    c.beginPath();
    c.moveTo(-2.3, cord);
    c.quadraticCurveTo(-2.8, cord * 0.6, 0, 0);
    c.quadraticCurveTo(3.8, cord * 0.58, 2.3, cord);
    c.stroke();
    c.fillStyle = "#ffda92";
    c.beginPath();
    c.arc(0, 0, 1.15, 0, Math.PI * 2);
    c.fill();
    c.translate(-width / 2, cord);
    const metal = c.createLinearGradient(0, 0, width * 0.8, height);
    metal.addColorStop(0, "#fff0bd");
    metal.addColorStop(0.26, "#a97743");
    metal.addColorStop(0.54, "#f4daa2");
    metal.addColorStop(1, "#866342");
    c.shadowColor = "rgba(1,10,18,.68)";
    c.shadowBlur = 5;
    c.shadowOffsetY = 3;
    c.fillStyle = metal;
    c.beginPath();
    c.roundRect(0, 0, width, height, 2.3);
    c.fill();
    c.shadowColor = "transparent";
    c.fillStyle = "#f6ead0";
    c.fillRect(1.5, 1.5, width - 3, height - 3);
    if (img.complete && img.naturalWidth)
      c.drawImage(img, rim, rim, photoWidth, photoHeight);
    c.fillStyle = metal;
    c.fillRect(width / 2 - 3.4, -1.7, 6.8, 2.5);
  }
  function positions() {
    if (!frames.length) return;
    const { clientWidth, clientHeight } = get("scene");
    const longest = Math.round(
      Math.min(
        frames.length <= 2 ? 80 : 62,
        clientWidth * (frames.length <= 2 ? 0.145 : 0.12),
        clientHeight * 0.125,
      ),
    );
    frames.forEach((ornament, i) => {
      if (ornament.longest !== longest) paintOrnament(ornament, longest, i);
      const { x, y, angle } = window.beaconTree.anchor(ornament.item.night);
      Object.assign(ornament, { x, y, angle });
      const left = x - ornament.hitWidth / 2;
      const top =
        y + ornament.cord + (ornament.height - ornament.hitHeight) / 2;
      ornament.node.style.transform =
        "translate3d(" + left + "px," + top + "px,0)";
      ornament.art.style.transform = "rotate(" + angle + "rad)";
    });
  }
  window.beaconDrawPhotos = async (ctx, x, y, scale) => {
    await Promise.all(frames.map((ornament) => ornament.img.decode()));
    positions();
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    for (const ornament of frames) {
      ctx.save();
      ctx.translate(ornament.x, ornament.y);
      ctx.rotate(ornament.angle);
      ctx.drawImage(
        ornament.art,
        -ornament.spriteWidth / 2,
        -margin,
        ornament.spriteWidth,
        ornament.spriteHeight,
      );
      ctx.restore();
    }
    ctx.restore();
  };
  function createFrame(item, reveal) {
    const node = document.createElement("button"), img = new Image();
    const url = URL.createObjectURL(item.thumb);
    node.className = "frame";
    node.setAttribute("aria-label", "查看 12 月 " + (18 + item.night) + " 日的照片");
    const art = document.createElement("canvas");
    art.setAttribute("aria-hidden", "true");
    node.append(art);
    const frame = { node, img, art, url, item, ratio: item.ratio };
    img.onload = () => {
      frame.longest = undefined;
      positions();
    };
    img.src = url;
    node.onclick = (event) => {
      event.stopPropagation();
      showPhoto(frame.item, false);
    };
    get("frames").append(node);
    if (reveal && !matchMedia("(prefers-reduced-motion: reduce)").matches)
      node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 900, easing: "ease-out" });
    return frame;
  }
  const byNight = (a, b) => a.night - b.night;
  const scheduled = () => photos.filter(p => nights.includes(p.night)).sort(byNight);
  function render(newNight) {
    const visible = scheduled().filter(p => lit.has(p.night));
    const previous = frames;
    frames = visible.map(item => {
      const existing = previous.find(f => f.item.id === item.id && f.item.gift === item.gift);
      if (!existing) return createFrame(item, item.night === newNight);
      existing.item = item;
      return existing;
    });
    for (const old of previous) {
      if (frames.includes(old)) continue;
      URL.revokeObjectURL(old.url);
      old.node.remove();
    }
    positions();
    if (get("viewer").open && !editing && !visible.includes(opened))
      get("viewer").close();
  }
  window.beaconPhotoLights = (lights, newNight) => {
    if (lights.size === lit.size && [...lights].every(n => lit.has(n))) return;
    lit = new Set(lights);
    render(newNight);
  };
  async function thumbnail(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const ratio = img.naturalWidth / img.naturalHeight;
      const scale = Math.min(
        1,
        180 / Math.max(img.naturalWidth, img.naturalHeight),
      );
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      const thumb = await new Promise((resolve) =>
        canvas.toBlob(resolve, "image/webp", 0.84),
      );
      if (!thumb) throw Error("thumbnail");
      return { thumb, ratio };
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  const owned = () => photos.filter(p => !p.gift).sort((a, b) => (a.night ?? 7) - (b.night ?? 7));
  function gallery() {
    return editing ? owned() : scheduled().filter(p => lit.has(p.night));
  }
  function showPhoto(item, edit = editing) {
    if (!item) return;
    editing = edit;
    opened = item;
    if (largeUrl) URL.revokeObjectURL(largeUrl);
    largeUrl = URL.createObjectURL(item.file);
    get("large-photo").src = largeUrl;
    get("large-photo").alt = item.name;
    get("photo-count").textContent = item.night == null ? "未排期" : "12 月 " + (18 + item.night) + " 日";
    get("remove-photo").hidden = Boolean(item.gift);
    get("prev").disabled = get("next").disabled = gallery().length <= 1;
    if (!get("viewer").open) get("viewer").showModal();
  }
  function movePhoto(step) {
    const items = gallery();
    showPhoto(items[(items.indexOf(opened) + step + items.length) % items.length]);
  }
  const enclosed = (gift?.photos || []).map((data, i) => {
    const bytes = Uint8Array.from(atob(data.image.split(",")[1]), (c) =>
      c.charCodeAt(0),
    );
    const blob = new Blob([bytes], { type: "image/jpeg" });
    return {
      file: blob,
      thumb: blob,
      ratio: data.ratio,
      name: "贺卡照片 " + (i + 1),
      id: "gift-" + i,
      night: data.night === undefined ? nights[i] : data.night,
      gift: true,
    };
  });
  function updateEditor() {
    const list = get("photo-schedule");
    list.replaceChildren();
    for (const item of owned()) {
      const button = document.createElement("button");
      const date = item.night == null ? "未排期" : "12/" + (18 + item.night);
      button.textContent = date + "　" + item.name;
      button.onclick = () => showPhoto(item, true);
      list.append(button);
    }
    get("photo-capacity").textContent = scheduled().length + " / 7";
  }
  // Assign slots inside the write transaction so concurrent tabs cannot claim the same night.
  async function updateAlbum(add = [], removeId) {
    const database = await db();
    return new Promise((resolve, reject) => {
      const tx = database.transaction("photos", "readwrite");
      const store = tx.objectStore("photos");
      const read = store.getAll();
      let items, added = 0;
      read.onsuccess = () => {
        items = read.result.filter(p => p.id !== removeId);
        if (removeId !== undefined) store.delete(removeId);
        const used = new Set(enclosed.map(p => p.night));
        for (const p of items) if (nights.includes(p.night)) used.add(p.night);
        const available = () => nights.find(n => !used.has(n));
        // Older albums have no night field. Keep excess originals in the editor.
        for (const p of items) {
          if (nights.includes(p.night)) continue;
          const night = available() ?? null;
          if (night === p.night) continue;
          p.night = night;
          used.add(night);
          store.put(p);
        }
        for (const p of add) {
          const night = available();
          if (night === undefined) break;
          p.night = night;
          used.add(night);
          const req = store.add(p);
          req.onsuccess = () => { p.id = req.result; };
          items.push(p);
          added++;
        }
      };
      tx.oncomplete = () => {
        photos = [...enclosed, ...items];
        render();
        updateEditor();
        resolve(added);
      };
      tx.onabort = tx.onerror = () => reject(tx.error);
    });
  }
  const galleryReady = updateAlbum().catch(() => {
    photos = enclosed;
    render();
    updateEditor();
    get("photo-status").textContent = "浏览器未开放本地存储。";
  });
  get("photo-input").onchange = async (e) => {
    const input = e.target, files = Array.from(input.files);
    input.value = "";
    input.disabled = true;
    await galleryReady;
    const ready = [];
    let unreadable = 0;
    try {
      for (const file of files) {
        if (ready.length >= nights.length) break;
        try { ready.push({ file, name: file.name, ...(await thumbnail(file)) }); }
        catch { unreadable++; }
      }
      const count = await updateAlbum(ready);
      get("photo-status").textContent = [
        count ? count + " 张已排期。" : "",
        files.length > count + unreadable ? "每晚一张，七晚已排满。" : "",
        unreadable ? unreadable + " 张无法读取。" : "",
      ].join("");
    } catch {
      get("photo-status").textContent = "保存失败，请检查浏览器存储空间。";
    } finally {
      input.disabled = false;
    }
  };
  get("add-photo").onclick = () => get("photos-dialog").showModal();
  get("prev").onclick = () => movePhoto(-1);
  get("next").onclick = () => movePhoto(1);
  get("viewer").addEventListener("close", () => {
    get("large-photo").removeAttribute("src");
    if (largeUrl) URL.revokeObjectURL(largeUrl);
    largeUrl = null;
    if (document.activeElement === document.body) {
      (frames.find(f => f.item === opened)?.node || get("add-photo")).focus();
    }
  });
  get("viewer").addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") movePhoto(-1);
    if (e.key === "ArrowRight") movePhoto(1);
  });
  get("remove-photo").onclick = async () => {
    const item = opened;
    if (!item || item.gift) return;
    if (
      !(await window.beaconConfirm(
        "移除这张照片？",
        "将从此浏览器的树上移除，设备原图和已分享的副本会保留。",
        "移除照片",
      ))
    )
      return;
    get("remove-photo").disabled = true;
    try {
      await updateAlbum([], item.id);
      get("viewer").close();
    } catch {
      window.beaconNotice("移除失败，请重试。");
    } finally {
      get("remove-photo").disabled = false;
    }
  };
  window.addEventListener("beacon-frame", positions);
  window.beaconGiftPhotos = async (all = false) => {
    await galleryReady;
    const items = scheduled();
    const result = [];
    let size = 0;
    for (const item of items) {
      const url = URL.createObjectURL(item.file);
      try {
        const img = new Image();
        img.src = url;
        await img.decode();
        const factor = Math.min(
          1,
          1000 / Math.max(img.naturalWidth, img.naturalHeight),
        );
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.naturalWidth * factor));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * factor));
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#fff4dc";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const image = canvas.toDataURL("image/jpeg", 0.84);
        size += image.length + 100;
        if (all && size > 12 * 1024 * 1024 - 1024) throw new RangeError();
        result.push({
          image,
          night: item.night,
          ratio: item.ratio,
        });
      } finally {
        URL.revokeObjectURL(url);
      }
    }
    return result;
  };
})();
