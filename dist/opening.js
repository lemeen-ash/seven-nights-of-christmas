(() => {
  const dialog = document.getElementById("opening");
  if (typeof dialog.showModal !== "function") return;
  const scene = document.getElementById("scene");
  const stage = document.getElementById("tree-stage");
  const world = document.querySelector("main.world");
  const message = dialog.querySelector(".opening-message");
  const wish = document.getElementById("opening-wish");
  const enter = document.getElementById("opening-enter");
  const title = document.getElementById("opening-title");
  if (title) title.textContent = String(new Date().getFullYear());
  wish.textContent = document.getElementById("received-wish").textContent.trim() || "圣诞快乐";
  wish.classList.toggle("latin", /^[\x20-\x7e\s]+$/.test(wish.textContent));
  wish.classList.toggle("long", Array.from(wish.textContent).length > 25);
  const quiet = matchMedia("(prefers-reduced-motion: reduce)");
  const portrait = matchMedia("(max-width: 650px) and (orientation: portrait)");
  const observer = new ResizeObserver(center);
  let leaving = false, holdUntil = 0, timer, animation, keyboardExit = false, reading = false;
  const motes = [...dialog.querySelectorAll(".wish-flight i")];
  const rule = dialog.querySelector(".wish-rule");
  const flightMs = 620;
  const inkMs = Math.min(1850, 680 + Array.from(wish.textContent).length * 18);
  let started = 0, frame, pausedAt = 0, layout;

  // The parent stays in the normal layout; only its live canvas and ornaments travel.
  function center() {
    if (leaving || !dialog.open) return;
    const box = scene.getBoundingClientRect();
    const view = dialog.getBoundingClientRect();
    const tree = window.beaconTree.center();
    const isPortrait = portrait.matches;
    const targetX = view.left + view.width * (isPortrait ? 0.5 : 0.475);
    const targetY = view.top + view.height * (isPortrait ? 0.595 : 0.505);
    stage.style.transform = "translate3d(" + (targetX - box.left - tree.x) +
      "px," + (targetY - box.top - tree.y) + "px,0)";
    const branch = window.beaconTree.anchor(5);
    const treeBox = stage.getBoundingClientRect();
    const mark = rule.getBoundingClientRect();
    const style = getComputedStyle(wish);
    const row = parseFloat(style.lineHeight);
    const pad = parseFloat(style.paddingTop);
    layout = {
      x: treeBox.left + branch.x - view.left, y: treeBox.top + branch.y - view.top,
      endX: (isPortrait ? mark.left + mark.width / 2 : mark.left + 2.5) - view.left,
      endY: mark.top + mark.height / 2 - view.top,
      row, pad, rows: Math.max(1, Math.round((wish.clientHeight - pad - parseFloat(style.paddingBottom)) / row)),
    };
  }
  function stopWriting(revealAll = true) {
    cancelAnimationFrame(frame);
    motes.forEach(dot => dot.style.opacity = "0");
    if (revealAll) dialog.removeAttribute("data-writing");
  }
  function writeWish(now) {
    if (leaving || document.hidden) return;
    const elapsed = now - started;
    const { x, y, endX, endY, row, rows, pad } = layout;
    const arc = Math.min(64, Math.hypot(endX - x, endY - y) * .18);
    for (const [i, dot] of motes.entries()) {
      const t = Math.min(1, Math.max(0, (elapsed - i * 26) / flightMs));
      const k = t*t*(3 - 2*t);
      const px = x + (endX - x)*k;
      const py = y + (endY - y)*k - Math.sin(Math.PI*k)*arc;
      dot.style.transform = "translate(" + px + "px," + py + "px) scale(" + (1 - i*.15) + ")";
      dot.style.opacity = Math.min(1, t*8, (1-t)*12) * (1 - i*.23);
    }
    if (elapsed >= flightMs) {
      const progress = Math.min(1, (elapsed - flightMs) / inkMs);
      dialog.setAttribute("data-wish","");
      if (progress === 1) { stopWriting(); return; }
      const line = Math.floor(progress*rows);
      wish.style.setProperty("--written", (line ? pad + line*row : 0) + "px");
      wish.style.setProperty("--row", (line ? row : row + pad) + "px");
      wish.style.setProperty("--front", ((progress*rows - line)*110) + "%");
      dialog.setAttribute("data-writing","");
    }
    frame = requestAnimationFrame(writeWish);
  }
  function leave(viaKeyboard = false) {
    if (leaving || !dialog.open) return;
    leaving = true;
    keyboardExit = Boolean(viaKeyboard);
    clearTimeout(timer);
    stopWriting(false);
    document.documentElement.dataset.intro = "landing";
    const from = getComputedStyle(stage).transform;
    stage.style.removeProperty("transform");
    if (quiet.matches || from === "none") { dialog.close(); return; }
    animation = stage.animate([{transform:from}, {transform:"translate3d(0,0,0)"}],
      {duration:1650, easing:"cubic-bezier(.45,0,.18,1)"});
    animation.finished.then(() => dialog.close(), () => { if (dialog.open) dialog.close(); });
  }
  function schedule() {
    clearTimeout(timer);
    if (leaving || !holdUntil || document.hidden || reading) return;
    timer = setTimeout(() => leave(false), Math.max(0, holdUntil - performance.now()));
  }
  function holdReading(active) {
    if (leaving || reading === active) return;
    reading = active;
    if (active) {
      clearTimeout(timer);
    } else if (holdUntil) {
      holdUntil = Math.max(holdUntil, performance.now() + 1800);
      schedule();
    }
  }
  function visibility() {
    if (!started || leaving) return;
    if (document.hidden) {
      pausedAt = performance.now();
      cancelAnimationFrame(frame);
    } else if (pausedAt) {
      const pause = performance.now() - pausedAt;
      started += pause;
      holdUntil += pause;
      pausedAt = 0;
      if (!quiet.matches && performance.now() - started < flightMs + inkMs)
        frame = requestAnimationFrame(writeWish);
      else { stopWriting(); dialog.setAttribute("data-wish",""); }
    }
    schedule();
  }
  function formed() {
    if (leaving || holdUntil) return;
    document.documentElement.dataset.intro = "formed";
    center();
    started = performance.now();
    if (quiet.matches) dialog.setAttribute("data-wish","");
    else frame = requestAnimationFrame(writeWish);
    // The full greeting remains in the main scene after the handoff.
    holdUntil = started + (quiet.matches ? 0 : flightMs + inkMs) +
      Math.min(6500, 2200 + Array.from(wish.textContent).length*48);
    schedule();
  }
  dialog.showModal();
  dialog.focus({preventScroll:true});
  document.documentElement.dataset.intro = "forming";
  center();
  observer.observe(scene);
  observer.observe(dialog);
  observer.observe(wish);
  document.fonts?.ready.then(center);
  portrait.addEventListener("change", center);
  window.addEventListener("beacon-tree-formed",formed,{once:true});
  document.addEventListener("visibilitychange",visibility);
  message.addEventListener("pointerenter", () => holdReading(true));
  message.addEventListener("pointerleave", () => holdReading(false));
  message.addEventListener("touchstart", () => holdReading(true), {passive:true});
  message.addEventListener("touchend", () => holdReading(false), {passive:true});
  message.addEventListener("touchcancel", () => holdReading(false), {passive:true});
  message.addEventListener("scroll", () => {
    if (holdUntil) {
      holdUntil = Math.max(holdUntil, performance.now() + 2600);
      schedule();
    }
  }, {passive:true});
  enter.onclick = (event) => leave(event.detail === 0);
  dialog.addEventListener("cancel",event => { event.preventDefault(); leave(true); });
  dialog.addEventListener("close",()=>{
    clearTimeout(timer);
    stopWriting();
    observer.disconnect();
    portrait.removeEventListener("change", center);
    window.removeEventListener("beacon-tree-formed",formed);
    document.removeEventListener("visibilitychange",visibility);
    stage.style.removeProperty("transform");
    delete document.documentElement.dataset.intro;
    if (keyboardExit) {
      const action = document.getElementById("ignite");
      const fallback = document.documentElement.dataset.recipient
        ? document.getElementById("open-keepsakes")
        : document.getElementById("add-photo");
      (action.disabled ? fallback : action)?.focus({ preventScroll: true });
    } else if (world) {
      world.focus({preventScroll:true});
    }
  },{once:true});
  if (window.beaconTree.formed) formed();
})();
