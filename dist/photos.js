(() => {
  const get = (id) => document.getElementById(id);
  const pageSize = 6;
  const gift = JSON.parse(
    document.getElementById("gift-data")?.textContent || "null",
  );
  window.beaconGift = gift;
  const albumName =
    "seven-night-photo-ornaments" + (gift?.id ? "-" + gift.id : "");
  let photos = [],
    frames = [],
    page = 0,
    opened = 0,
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
  async function transact(mode, operation) {
    const database = await db();
    return new Promise((resolve, reject) => {
      const tx = database.transaction("photos", mode);
      const req = operation(tx.objectStore("photos"));
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = tx.onerror = () => reject(tx.error || req.error);
    });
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
      const { x, y, angle } = window.beaconTree.anchor(i);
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
  function render() {
    for (const f of frames) URL.revokeObjectURL(f.url);
    frames = [];
    page = Math.max(0, Math.min(page, Math.ceil(photos.length / pageSize) - 1));
    get("frames").replaceChildren();
    photos.slice(page * pageSize, (page + 1) * pageSize).forEach((item, i) => {
      const node = document.createElement("button"),
        img = document.createElement("img");
      const url = URL.createObjectURL(item.thumb);
      node.className = "frame";
      node.setAttribute("aria-label", "查看照片 " + item.name);
      img.src = url;
      img.alt = "";
      const art = document.createElement("canvas");
      art.setAttribute("aria-hidden", "true");
      node.append(art);
      const frame = { node, img, art, url, ratio: item.ratio };
      img.onload = () => {
        frame.longest = undefined;
        positions();
      };
      node.onclick = (e) => {
        e.stopPropagation();
        showPhoto(page * pageSize + i);
      };
      get("frames").append(node);
      frames.push(frame);
    });
    positions();
    get("photo-group").hidden = photos.length <= pageSize;
    get("photo-group").textContent =
      "切换挂件 · " + (page + 1) + " / " + Math.ceil(photos.length / pageSize);
  }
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
  function showPhoto(index) {
    opened = (index + photos.length) % photos.length;
    const item = photos[opened];
    if (largeUrl) URL.revokeObjectURL(largeUrl);
    largeUrl = URL.createObjectURL(item.file);
    get("large-photo").src = largeUrl;
    get("large-photo").alt = item.name;
    get("photo-count").textContent = opened + 1 + " / " + photos.length;
    get("remove-photo").hidden = Boolean(item.gift);
    get("prev").disabled = get("next").disabled = photos.length <= 1;
    if (!get("viewer").open) get("viewer").showModal();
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
      gift: true,
    };
  });
  const galleryReady = transact("readonly", (s) => s.getAll())
    .then((list) => {
      photos = [...enclosed, ...list];
      render();
    })
    .catch(() => {
      photos = enclosed;
      render();
      get("photo-status").textContent =
        "浏览器未开放本地存储，请在普通浏览窗口添加照片。";
    });
  get("photo-input").onchange = async (e) => {
    const input = e.target,
      files = Array.from(input.files);
    input.value = "";
    input.disabled = true;
    await galleryReady;
    let ok = 0;
    for (const file of files) {
      get("photo-status").textContent = "正在挂上照片…";
      try {
        const item = { file, name: file.name, ...(await thumbnail(file)) };
        item.id = await transact("readwrite", (s) => s.add(item));
        photos.push(item);
        ok++;
      } catch {}
    }
    input.disabled = false;
    page = Math.floor(Math.max(0, photos.length - 1) / pageSize);
    render();
    get("photo-status").textContent =
      ok +
      " 张已保存。" +
      (files.length > ok ? "其余照片无法读取或存储空间不足。" : "");
    if (ok === files.length && ok) {
      get("photos-dialog").close();
      window.beaconNotice(ok + " 张照片已挂上树枝");
    }
  };
  get("add-photo").onclick = () => get("photos-dialog").showModal();
  get("photo-group").onclick = () => {
    page = (page + 1) % Math.ceil(photos.length / pageSize);
    render();
  };
  get("prev").onclick = () => showPhoto(opened - 1);
  get("next").onclick = () => showPhoto(opened + 1);
  get("viewer").addEventListener("close", () => {
    get("large-photo").removeAttribute("src");
    if (largeUrl) URL.revokeObjectURL(largeUrl);
    largeUrl = null;
    if (document.activeElement === document.body) {
      (frames[opened % pageSize]?.node || get("add-photo")).focus();
    }
  });
  get("viewer").addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") showPhoto(opened - 1);
    if (e.key === "ArrowRight") showPhoto(opened + 1);
  });
  get("remove-photo").onclick = async () => {
    const item = photos[opened];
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
      await transact("readwrite", (s) => s.delete(item.id));
      photos = photos.filter((p) => p.id !== item.id);
      render();
      if (photos.length) showPhoto(Math.min(opened, photos.length - 1));
      else get("viewer").close();
    } catch {
      window.beaconNotice("移除失败，请重试。");
    } finally {
      get("remove-photo").disabled = false;
    }
  };
  window.addEventListener("beacon-frame", positions);
  window.beaconGiftPhotos = async (all = false) => {
    await galleryReady;
    const items = all
      ? photos.slice()
      : photos.slice(page * pageSize, (page + 1) * pageSize);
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
          ratio: item.ratio,
        });
      } finally {
        URL.revokeObjectURL(url);
      }
    }
    return result;
  };
})();
