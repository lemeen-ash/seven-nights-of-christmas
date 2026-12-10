(() => {
  const el = (id) => document.getElementById(id);
  const calendarOnly = window.beaconCalendarOnly;
  const publishedOrigin =
    /^https:$/.test(location.protocol) &&
    !["localhost", "127.0.0.1"].includes(location.hostname)
      ? location.origin
      : document.querySelector('link[rel="canonical"]').href;
  const homepage = new URL(calendarOnly ? "/tree" : "/", publishedOrigin).href;
  const incoming = (
    new URLSearchParams(location.hash.slice(1)).get("wish") ||
    window.beaconGift?.wish ||
    ""
  )
    .trim()
    .slice(0, 80);
  const isRecipient = Boolean(window.beaconRecipient || window.beaconGift);
  const greeting = el("greeting");
  const initials = el("particle-letters");
  const preview = el("preview-letters");
  const noteInputs = Array.from({ length: 6 }, (_, i) => el("custom-note-" + i));
  const finaleInput = el("custom-finale");
  if (isRecipient) {
    // Keep secret gift letters, notes, and finale letter hidden from edit inputs (zero spoilers)
    window.beaconTree.setLetters((window.beaconGift?.letters || "").trim());
  } else {
    initials.value = window.beaconGift?.letters || "";
    const savedNotes = window.beaconRituals?.getSavedCustomNotes?.() || [];
    noteInputs.forEach((inp, i) => {
      if (!inp) return;
      inp.value = (savedNotes[i] || "").slice(0, 80);
    });
    if (finaleInput) {
      finaleInput.value = (window.beaconRituals?.getSavedCustomFinale?.() || "").slice(0, 240);
    }
  }
  function collectCustomKeepsakes() {
    const notes = noteInputs.map((inp) => (inp ? inp.value.trim().slice(0, 80) : ""));
    const finaleLetter = finaleInput ? finaleInput.value.trim().slice(0, 240) : "";
    return { notes, finaleLetter };
  }
  function syncCustomKeepsakes() {
    const { notes, finaleLetter } = collectCustomKeepsakes();
    window.beaconRituals?.saveCustomKeepsakes?.(notes, finaleLetter);
  }
  function applyLetters() {
    const valid = initials.validity.patternMismatch === false;
    initials.setCustomValidity(
      valid ? "" : "请输入英文字母或空格，最多 12 个字符。",
    );
    preview.disabled = !valid || !initials.value.trim();
    if (valid) window.beaconTree.setLetters(initials.value.trim());
  }
  if (!isRecipient) applyLetters();
  const status = el("share-status");
  if (incoming) {
    el("received-wish").textContent = incoming;
    el("received-wish").hidden = false;
  }
  greeting.value = incoming;
  async function resolveEmbeddedAudio() {
    const src = document.documentElement.dataset.soundtrack || "";
    if (!src) return "";
    if (src.startsWith("data:audio/")) return src;
    try {
      const resp = await fetch(src);
      if (!resp.ok) return "";
      const blob = await resp.blob();
      return await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
        reader.onerror = () => resolve("");
        reader.readAsDataURL(blob);
      });
    } catch {
      return "";
    }
  }
  const exportWeb = el("save-web");
  exportWeb.hidden = location.protocol === "file:";
  exportWeb.onclick = async () => {
    if (!initials.reportValidity()) return;
    const letters = initials.value.trim();
    exportWeb.disabled = true;
    status.textContent = "正在打包互动网页…";
    try {
      const [response, photos, embeddedAudio] = await Promise.all([
        fetch("seven-nights.html"),
        window.beaconGiftPhotos(),
        resolveEmbeddedAudio(),
      ]);
      if (!response.ok) throw Error("template");
      const template = await response.text();
      if (!template.includes("<!--gift-payload-->")) throw Error("template");
      const lights = Array.from(el("days").children).flatMap((btn, i) =>
        btn.classList.contains("lit") ? [i] : [],
      );
      const giftCalendar = calendarOnly || photos.length > 0;
      const { notes, finaleLetter } = collectCustomKeepsakes();
      const hasNotes = notes.some(Boolean);
      const payload = JSON.stringify({
        id: crypto.randomUUID(),
        ...(giftCalendar && { edition: "calendar" }),
        photos,
        letters,
        lights: photos.length ? [] : lights,
        wish: greeting.value.trim(),
        ...(hasNotes && { notes }),
        ...(finaleLetter && { finaleLetter }),
      }).replace(/</g, "\\u003c");
      let html = template
        .replace(
          /(<link\s+rel="canonical"\s+href=")[^"]+/,
          (_, prefix) => prefix + new URL(giftCalendar ? "/tree" : "/", publishedOrigin).href,
        )
        .replace(
          "<!--gift-payload-->",
          () =>
            '<script id="gift-data" type="application/json">' +
            payload +
            "<\/script>",
        );
      if (embeddedAudio) {
        html = html.replace(
          '<html lang="zh-CN">',
          () => '<html lang="zh-CN" data-soundtrack="' + embeddedAudio + '">',
        );
      }
      const url = URL.createObjectURL(
        new Blob([html], { type: "text/html;charset=utf-8" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = giftCalendar ? "七夜灯塔-正式日历.html" : "七夜灯塔.html";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      status.textContent =
        "网页已导出，含 " + photos.length + " 张照片" + (embeddedAudio ? "与内置原曲。" : "。");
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
    shareButton.textContent = "生成链接";
  }
  greeting.addEventListener("input", resetLink);
  initials.addEventListener("input", () => {
    if (!isRecipient) applyLetters();
    resetLink();
  });
  noteInputs.forEach((inp) =>
    inp?.addEventListener("input", () => {
      syncCustomKeepsakes();
      resetLink();
    }),
  );
  finaleInput?.addEventListener("input", () => {
    syncCustomKeepsakes();
    resetLink();
  });
  preview.onclick = () => {
    if (!initials.reportValidity()) return;
    dialog.close();
    window.beaconTree.scatter(true);
  };
  dialog.addEventListener("close", resetLink);
  if (location.protocol === "file:") {
    shareButton.hidden = true;
    el("share-scope").textContent = "转发此网页文件会一并分享内含的照片。";
  }
  shareButton.onclick = async () => {
    if (!initials.reportValidity()) return;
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
    shareButton.disabled = greeting.disabled = initials.disabled = true;
    preview.disabled = true;
    status.textContent = "正在为朋友保存这棵树…";
    try {
      const photos = await window.beaconGiftPhotos(true);
      const lights = Array.from(el("days").children).flatMap((btn, i) =>
        btn.classList.contains("lit") ? [i] : [],
      );
      const { notes, finaleLetter } = collectCustomKeepsakes();
      const hasNotes = notes.some(Boolean);
      const response = await fetch("/api/gifts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          photos,
          lights: photos.length ? [] : lights,
          wish: greeting.value.trim(),
          letters: initials.value.trim(),
          ...(hasNotes && { notes }),
          ...(finaleLetter && { finaleLetter }),
          ...((calendarOnly || photos.length > 0) && { edition: "calendar" }),
        }),
      });
      if (response.status === 413) throw new RangeError();
      if (!response.ok) throw Error("save");
      const { id, path } = await response.json();
      if (!dialog.open) return;
      const url = new URL(path || homepage, homepage);
      if (!path) url.searchParams.set("gift", id);
      preparedUrl = manualLink.value = url.href;
      manualLink.hidden = false;
      shareButton.textContent = navigator.share ? "转发给朋友" : "复制链接";
      status.textContent = "链接已生成，内含 " + photos.length + " 张照片。";
    } catch (error) {
      status.textContent =
        error instanceof RangeError
          ? "照片总量超过单个链接上限（12 MB）。可以减少照片，或导出互动网页。"
          : "链接生成失败，照片仍在此浏览器。请重试，或导出互动网页。";
    } finally {
      shareButton.disabled = greeting.disabled = initials.disabled = false;
      if (!isRecipient) applyLetters();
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
  function drawSnow(ctx, layer, x, y, width, height) {
    if (!layer.childElementCount) return;
    const area = layer.getBoundingClientRect();
    if (!area.width || !area.height) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, width, height);
    ctx.clip();
    for (const flake of layer.children) {
      const box = flake.getBoundingClientRect();
      const px = x + ((box.x - area.x + box.width / 2) * width) / area.width;
      const py = y + ((box.y - area.y + box.height / 2) * height) / area.height;
      const radius = Math.max(
        0.65,
        (box.width * Math.min(width / area.width, height / area.height)) / 2,
      );
      const glow = ctx.createRadialGradient(px, py, 0, px, py, radius);
      glow.addColorStop(0, "#f8fbff");
      glow.addColorStop(1, "#e0f2ff00");
      ctx.globalAlpha = Number(flake.style.opacity);
      ctx.fillStyle = glow;
      ctx.fillRect(px - radius, py - radius, radius * 2, radius * 2);
    }
    ctx.restore();
  }
  async function postcard() {
    const background = await imageAt("valley.webp");
    const canvas = document.createElement("canvas");
    canvas.width = 960;
    canvas.height = 1280;
    const ctx = canvas.getContext("2d");
    cover(ctx, background, 0, 0, 960, 1010);
    await window.beaconAurora.drawCard(ctx, 960, 1010);
    window.beaconRituals?.drawSkyOnCard?.(ctx, 960, 1010);
    drawSnow(ctx, el("snowfall"), 0, 0, 960, 1010);
    const tree = el("tree-canvas"),
      bounds = tree.getBoundingClientRect();
    const scale = Math.min(940 / bounds.width, 760 / bounds.height);
    const x = (960 - bounds.width * scale) / 2,
      y = 985 - bounds.height * scale;
    ctx.drawImage(tree, x, y, bounds.width * scale, bounds.height * scale);
    drawSnow(
      ctx,
      document.querySelector(".near-snow"),
      x,
      y,
      bounds.width * scale,
      bounds.height * scale,
    );
    await window.beaconDrawPhotos(ctx, x, y, scale);
    window.beaconRituals?.drawStickersOnCanvas?.(ctx, x, y, scale);
    window.beaconWildlife?.drawCard?.(ctx, 960, 1010);
    ctx.fillStyle = "#f6dbad";
    ctx.font = "26px Georgia, serif";
    ctx.fillText("DECEMBER  18 — 24", 58, 69);
    ctx.fillStyle = "#fff3d9";
    ctx.font = '400 102px "Beacon Italic", Georgia, serif';
    ctx.fillText(el("hero-title")?.textContent || "Merry Christmas", 54, 166);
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
    const qr = qrcode(0, "M");
    qr.addData(preparedUrl || homepage);
    qr.make();
    const modules = qr.getModuleCount(),
      cell = Math.floor(184 / (modules + 8));
    const inset = Math.floor((184 - modules * cell) / 2);
    ctx.fillStyle = "#fff";
    ctx.fillRect(730, 1032, 184, 184);
    ctx.fillStyle = "#172439";
    for (let row = 0; row < modules; row++) {
      for (let col = 0; col < modules; col++) {
        if (qr.isDark(row, col))
          ctx.fillRect(
            730 + inset + col * cell,
            1032 + inset + row * cell,
            cell,
            cell,
          );
      }
    }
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
  let lastRecipientImage;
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
      status.textContent = "图片贺卡已生成。";
    } catch {
      status.textContent = "图片生成失败，请稍后重试。";
    } finally {
      btn.disabled = false;
    }
  };
  const recipientCardBtn = el("save-keepsake-card");
  const cardDialog = el("card-dialog");
  const recipientPreview = el("recipient-card-preview");
  if (recipientCardBtn && cardDialog && recipientPreview) {
    recipientCardBtn.onclick = async () => {
      recipientCardBtn.disabled = true;
      try {
        const blob = await postcard();
        if (lastRecipientImage) URL.revokeObjectURL(lastRecipientImage);
        lastRecipientImage = URL.createObjectURL(blob);
        recipientPreview.src = lastRecipientImage;
        cardDialog.showModal();
        const link = document.createElement("a");
        link.href = lastRecipientImage;
        link.download = "七夜灯塔-圣诞贺卡.jpg";
        link.click();
      } catch {
        window.beaconNotice?.("贺卡生成失败，请稍后重试。");
      } finally {
        recipientCardBtn.disabled = false;
      }
    };
    cardDialog.addEventListener("close", () => {
      if (lastRecipientImage) {
        recipientPreview.removeAttribute("src");
        URL.revokeObjectURL(lastRecipientImage);
        lastRecipientImage = null;
      }
    });
  }
  dialog.addEventListener("close", () => {
    if (lastImage) {
      el("card-preview").hidden = true;
      el("card-preview").removeAttribute("src");
      URL.revokeObjectURL(lastImage);
      lastImage = null;
    }
  });
})();
