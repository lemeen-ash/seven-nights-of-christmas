(() => {
  const dialog = document.getElementById("opening");
  if (typeof dialog.showModal !== "function") return;
  const scene = document.getElementById("scene");
  const stage = document.getElementById("tree-stage");
  const wish = document.getElementById("opening-wish");
  wish.textContent = document.getElementById("received-wish").textContent.trim() || "圣诞快乐";
  wish.classList.toggle("latin", /^[\x20-\x7e\s]+$/.test(wish.textContent));
  wish.classList.toggle("long", Array.from(wish.textContent).length > 25);
  const quiet = matchMedia("(prefers-reduced-motion: reduce)");
  const observer = new ResizeObserver(center);
  let leaving = false, holdUntil = 0, timer, animation;

  // The parent stays in the normal layout; only its live canvas and ornaments travel.
  function center() {
    if (leaving || !dialog.open) return;
    const box = scene.getBoundingClientRect();
    const view = dialog.getBoundingClientRect();
    const tree = window.beaconTree.center();
    stage.style.transform = "translate3d(" + (view.left + view.width/2 - box.left - tree.x) +
      "px," + (view.top + view.height/2 - box.top - tree.y) + "px,0)";
  }
  function leave() {
    if (leaving || !dialog.open) return;
    leaving = true;
    clearTimeout(timer);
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
    if (leaving || !holdUntil || document.hidden) return;
    timer = setTimeout(leave, Math.max(0,holdUntil-performance.now()));
  }
  function formed() {
    if (leaving || holdUntil) return;
    dialog.setAttribute("data-wish","");
    document.documentElement.dataset.intro = "formed";
    center();
    // The full greeting remains in the main scene after the handoff.
    holdUntil = performance.now() + Math.min(6500, 2200 + Array.from(wish.textContent).length*48);
    schedule();
  }
  dialog.showModal();
  document.documentElement.dataset.intro = "forming";
  center();
  observer.observe(scene);
  observer.observe(dialog);
  window.addEventListener("beacon-tree-formed",formed,{once:true});
  document.addEventListener("visibilitychange",schedule);
  document.getElementById("opening-enter").onclick = leave;
  dialog.addEventListener("cancel",event => { event.preventDefault(); leave(); });
  dialog.addEventListener("close",()=>{
    clearTimeout(timer);
    observer.disconnect();
    window.removeEventListener("beacon-tree-formed",formed);
    document.removeEventListener("visibilitychange",schedule);
    stage.style.removeProperty("transform");
    delete document.documentElement.dataset.intro;
    const action=document.getElementById("ignite");
    (action.disabled?document.getElementById("add-photo"):action).focus({preventScroll:true});
  },{once:true});
  if (window.beaconTree.formed) formed();
})();
