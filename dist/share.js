(() => {
  const el = (id) => document.getElementById(id);
  const homepage = document.querySelector('link[rel="canonical"]').href;
  const incoming = (
    new URLSearchParams(location.hash.slice(1)).get("wish") ||
    window.beaconGift?.wish ||
    ""
  )
    .trim()
    .slice(0, 80);
  const greeting = el("greeting");
  const status = el("share-status");
  if (incoming) {
    el("received-wish").textContent = incoming;
    el("received-wish").hidden = false;
  }
  greeting.value = incoming;
  const exportWeb = el("save-web");
  exportWeb.hidden = location.protocol === "file:";
  exportWeb.onclick = async () => {
    exportWeb.disabled = true;
    try {
      const [response, photos] = await Promise.all([
        fetch("seven-nights.html"),
        window.beaconGiftPhotos(),
      ]);
      if (!response.ok) throw Error("template");
      const template = await response.text();
      if (!template.includes("<!--gift-payload-->")) throw Error("template");
      const lights = Array.from(el("days").children).flatMap((btn, i) =>
        btn.classList.contains("lit") ? [i] : [],
      );
      const payload = JSON.stringify({
        id: crypto.randomUUID(),
        photos,
        lights,
        wish: greeting.value.trim(),
      }).replace(/</g, "\\u003c");
      const html = template.replace(
        "<!--gift-payload-->",
        () =>
          '<script id="gift-data" type="application/json">' +
          payload +
          "<\/script>",
      );
      const url = URL.createObjectURL(
        new Blob([html], { type: "text/html;charset=utf-8" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = "七夜灯塔.html";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      status.textContent =
        "可把下载的 HTML 发给朋友，用浏览器打开。内含 " +
        photos.length +
        " 张照片和当前灯光。";
    } catch {
      status.textContent = "网页导出失败，请重试或改为保存图片贺卡。";
    } finally {
      exportWeb.disabled = false;
    }
  };
  const dialog = el("share-dialog");
  el("open-share").onclick = () => {
    status.textContent = "";
    el("manual-link").hidden = true;
    dialog.showModal();
  };
  const shareButton = el("share-link");
  const manualLink = el("manual-link");
  let preparedUrl;
  function resetLink() {
    preparedUrl = "";
    manualLink.hidden = true;
    shareButton.textContent = "生成分享链接";
  }
  greeting.addEventListener("input", resetLink);
  dialog.addEventListener("close", resetLink);
  if (location.protocol === "file:") {
    shareButton.hidden = true;
    dialog.querySelector(".share-actions").previousElementSibling.textContent =
      "把收到的 HTML 文件转发给朋友，即可分享其中的照片。也可以保存一张图片贺卡。";
  }
  shareButton.onclick = async () => {
    if (preparedUrl) {
      if (navigator.share) {
        try {
          await navigator.share({ title: "七夜灯塔", url: preparedUrl });
          return;
        } catch (error) {
          if (error.name === "AbortError") return;
        }
      }
      try {
        await navigator.clipboard.writeText(preparedUrl);
        status.textContent = "已复制，可以发给朋友了。";
      } catch {
        manualLink.select();
        status.textContent = "请长按或复制上方链接。";
      }
      return;
    }
    shareButton.disabled = greeting.disabled = true;
    status.textContent = "正在为朋友保存这棵树…";
    try {
      const photos = await window.beaconGiftPhotos(true);
      const lights = Array.from(el("days").children).flatMap((btn, i) =>
        btn.classList.contains("lit") ? [i] : []);
      const response = await fetch("/api/gifts", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ photos, lights, wish: greeting.value.trim() }),
      });
      if (response.status === 413) throw new RangeError();
      if (!response.ok) throw Error("save");
      const { id } = await response.json();
      if (!dialog.open) return;
      const url = new URL(homepage);
      url.searchParams.set("gift", id);
      preparedUrl = manualLink.value = url.href;
      manualLink.hidden = false;
      shareButton.textContent = navigator.share ? "转发给朋友" : "复制链接";
      status.textContent = "链接已生成，内含 " + photos.length + " 张照片。之后修改树上的照片，可以生成新链接。";
    } catch (error) {
      status.textContent = error instanceof RangeError
        ? "照片总量超过单个链接上限（12 MB）。可以减少照片，或按组导出互动网页。"
        : "链接生成失败，照片仍在此浏览器。请重试，或导出互动网页。";
    } finally {
      shareButton.disabled = greeting.disabled = false;
    }
  };
  async function imageAt(src) {
    const img = new Image();
    img.src = src;
    await img.decode();
    return img;
  }
  function lines(ctx, text, limit) {
    const result = [];
    let line = "";
    for (const ch of text) {
      if (ch === "\n" || (line && ctx.measureText(line + ch).width > limit)) {
        result.push(line);
        line = "";
      }
      if (ch !== "\n") line += ch;
    }
    result.push(line);
    return result;
  }
  function cover(ctx, img, x, y, w, h) {
    const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    const width = img.naturalWidth * scale,
      height = img.naturalHeight * scale;
    ctx.drawImage(
      img,
      x + (w - width) / 2,
      y + (h - height) / 2,
      width,
      height,
    );
    ctx.restore();
  }
  async function postcard() {
    const [background, qr] = await Promise.all([
      imageAt("valley.webp"),
      imageAt("invitation-qr.png"),
    ]);
    const canvas = document.createElement("canvas");
    canvas.width = 960;
    canvas.height = 1280;
    const ctx = canvas.getContext("2d");
    cover(ctx, background, 0, 0, 960, 1010);
    await window.beaconAurora.drawCard(ctx, 960, 1010);
    const tree = el("tree-canvas"),
      bounds = tree.getBoundingClientRect();
    const scale = Math.min(940 / bounds.width, 760 / bounds.height);
    const x = (960 - bounds.width * scale) / 2,
      y = 985 - bounds.height * scale;
    ctx.drawImage(tree, x, y, bounds.width * scale, bounds.height * scale);
    for (const frame of document.querySelectorAll("#frames .frame")) {
      const img = frame.querySelector("img");
      if (!img.complete || !img.naturalWidth) continue;
      const rect = frame.getBoundingClientRect(),
        inner = img.getBoundingClientRect();
      const fx = x + (rect.x - bounds.x) * scale,
        fy = y + (rect.y - bounds.y) * scale;
      ctx.fillStyle = "#e4bc78";
      ctx.fillRect(
        fx + (rect.width * scale) / 2,
        fy - 12 * scale,
        1.5 * scale,
        12 * scale,
      );
      ctx.fillStyle = "#fff1ca";
      ctx.fillRect(fx, fy, rect.width * scale, rect.height * scale);
      const iw = inner.width * scale,
        ih = inner.height * scale;
      const fit = Math.min(iw / img.naturalWidth, ih / img.naturalHeight);
      const w = img.naturalWidth * fit,
        h = img.naturalHeight * fit;
      ctx.drawImage(
        img,
        x + (inner.x - bounds.x) * scale + (iw - w) / 2,
        y + (inner.y - bounds.y) * scale + (ih - h) / 2,
        w,
        h,
      );
    }
    ctx.fillStyle = "#f6dbad";
    ctx.font = "26px Georgia, serif";
    ctx.fillText("DECEMBER  18 — 24", 58, 69);
    ctx.fillStyle = "#fff3d9";
    ctx.font = "72px SimSun, serif";
    ctx.fillText("七夜灯塔", 55, 159);
    ctx.fillStyle = "#fff4dc";
    ctx.fillRect(0, 1010, 960, 270);
    ctx.fillStyle = "#283449";
    ctx.font = "30px SimSun, serif";
    const message = (
      greeting.value.trim() || "愿这七盏灯，陪你走到平安夜。"
    ).replace(/\s+/g, " ");
    lines(ctx, message, 630).forEach((line, i) =>
      ctx.fillText(line, 54, 1080 + i * 40),
    );
    ctx.drawImage(qr, 730, 1032, 184, 184);
    ctx.fillStyle = "#324154";
    ctx.font = "22px SimSun, serif";
    ctx.textAlign = "center";
    ctx.fillText("扫码点灯", 822, 1242);
    return new Promise((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(Error("export"))),
        "image/jpeg",
        0.92,
      ),
    );
  }
  let lastImage;
  el("save-card").onclick = async () => {
    const btn = el("save-card");
    btn.disabled = true;
    try {
      const blob = await postcard();
      if (lastImage) URL.revokeObjectURL(lastImage);
      lastImage = URL.createObjectURL(blob);
      const preview = el("card-preview");
      preview.src = lastImage;
      preview.hidden = false;
      const link = document.createElement("a");
      link.href = lastImage;
      link.download = "七夜灯塔-圣诞贺卡.jpg";
      link.click();
      status.textContent = "贺卡已生成。手机也可以长按下图保存或转发。";
    } catch {
      status.textContent = "图片生成失败，请稍后重试。";
    } finally {
      btn.disabled = false;
    }
  };
  dialog.addEventListener("close", () => {
    if (lastImage) {
      el("card-preview").hidden = true;
      el("card-preview").removeAttribute("src");
      URL.revokeObjectURL(lastImage);
      lastImage = null;
    }
  });
})();
