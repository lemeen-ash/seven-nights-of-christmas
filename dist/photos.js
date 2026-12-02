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
  function positions() {
    frames.forEach(({ node, ratio }, i) => {
      const { x, y } = window.beaconTree.anchor(i, frames.length);
      const box = Math.min(
        55,
        Math.max(23, get("scene").clientWidth * 0.078),
        get("scene").clientHeight * 0.1,
      );
      node.style.left = x + "px";
      node.style.top = y + "px";
      node.style.width = (ratio >= 1 ? box : box * ratio) + 5 + "px";
      node.style.height = (ratio >= 1 ? box / ratio : box) + 6 + "px";
    });
  }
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
      node.append(img);
      node.onclick = (e) => {
        e.stopPropagation();
        showPhoto(page * pageSize + i);
      };
      get("frames").append(node);
      frames.push({ node, url, ratio: item.ratio });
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
  });
  get("viewer").addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") showPhoto(opened - 1);
    if (e.key === "ArrowRight") showPhoto(opened + 1);
  });
  get("remove-photo").onclick = async () => {
    const item = photos[opened];
    if (!item) return;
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
    const items = all ? photos.slice() : photos.slice(page * pageSize, (page + 1) * pageSize);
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
