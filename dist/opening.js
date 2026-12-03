(() => {
  const dialog = document.getElementById("opening");
  if (typeof dialog.showModal !== "function") return;
  const canvas = document.getElementById("opening-canvas");
  const ctx = canvas.getContext("2d");
  const enter = document.getElementById("opening-enter");
  const wish = document.getElementById("opening-wish");
  // share.js resolves both invitation payloads and older #wish links as plain text.
  const greeting = document.getElementById("received-wish").textContent.trim();
  wish.textContent = greeting || "圣诞快乐";
  wish.classList.toggle("latin", /^[\x20-\x7e\s]+$/.test(wish.textContent));
  wish.classList.toggle("long", Array.from(wish.textContent).length > 25);
  const quiet = matchMedia("(prefers-reduced-motion: reduce)");
  const tau = Math.PI * 2;
  const clamp = n => Math.max(0, Math.min(1, n));
  function ease(n) { n = clamp(n); return n * n * (3 - 2 * n); }
  let seed = 241218;
  function rand() {
    seed = Math.imul(1664525, seed) + 1013904223 | 0;
    return (seed >>> 0) / 4294967296;
  }
  const points = [], sky = [], hills = [];
  const palette = ["#a1b9ce","#8499b8","#ceddeb","#edf3fa","#ffe7bc","#d99ca1","#626f90"];
  const compact = matchMedia("(max-width: 700px)").matches;
  const tiers = 15;
  function particle(x, y, z, color, size, lamp = false) {
    points.push({ x, y, z, color, size, lamp, phase: rand() * tau, depth: rand(), scatter: rand() });
  }
  // Build whorls of drooping boughs, then place needles on each side of their spines.
  for (let level = 0; level < tiers; level++) {
    const base = .065 + level / tiers * .925;
    const span = .30 * (1 - base) ** .87 + .006;
    const arms = 7 + Math.round((1 - base) * 8);
    for (let j = 0; j < arms; j++) {
      const az = (j / arms + level * .386) * tau;
      const length = span * (.83 + .22 * rand());
      const count = Math.round((compact ? 15 : 23) + (1 - base) * (compact ? 31 : 52));
      for (let k = 0; k < count; k++) {
        const t = Math.sqrt(rand());
        const lateral = (rand() - .5) * .73 * Math.sin(Math.PI * t);
        const a = az + lateral + t * t * .16;
        const radius = length * t;
        const y = base + .065 * (1 - t) - .045 * Math.sin(t * Math.PI) - .026 * t + .023 * rand();
        const color = rand() < .11 ? 4 : rand() < .49 + t * .22 ? (rand() < .48 ? 2 : 3) : (rand() < .42 ? 0 : 1);
        particle(Math.cos(a)*radius, y, Math.sin(a)*radius, color, .4 + rand() ** 2 * 1.15);
      }
      // Frost collects on the upper ridge of each individual bough.
      const crystals = Math.ceil(length * (compact ? 90 : 135));
      for (let k = 0; k < crystals; k++) {
        const t = (k + rand()) / crystals, angle = az + t*t*.16;
        const y = base + .072*(1-t) - .045*Math.sin(t*Math.PI) - .021*t + .006*rand();
        particle(Math.cos(angle)*length*t, y, Math.sin(angle)*length*t, rand()<.74?3:0, .92+rand()*.82);
      }
    }
  }
  // Irregular champagne and rose bulbs spiral through the silver branches.
  for (let i = 0; i < 130; i++) {
    const t = i / 130, a = t * tau * 6.3 + .9, r = .28 * (1 - t) + .007;
    particle(Math.cos(a)*r, .071 + .88*t, Math.sin(a)*r, i % 5 === 0 ? 5 : 4, 1 + rand()*.9, true);
  }
  for (let i=0; i<100; i++) particle((rand()-.5)*.022, rand()*.12, rand()*.012, 4, rand()*.75+.25);
  for (let i=0; i<(compact ? 125 : 260); i++)
    sky.push({x:rand(), y:rand(), r:.3+rand()**4*1.05, a:.12+rand()*.55, phase:rand()*tau});
  for (let j=0;j<2;j++) {
    const ridge=[];
    for(let i=0;i<=100;i++) ridge.push(.71+j*.085+.034*Math.sin(i*.14+j)+.016*Math.cos(i*.41-j)+.01*rand());
    hills.push(ridge);
  }
  function spark(x,y,r,alpha) {
    ctx.globalAlpha=alpha;
    ctx.beginPath();ctx.moveTo(x,y-r);ctx.quadraticCurveTo(x+r*.1,y-r*.1,x+r*.7,y);
    ctx.quadraticCurveTo(x+r*.1,y+r*.1,x,y+r);ctx.quadraticCurveTo(x-r*.1,y+r*.1,x-r*.7,y);
    ctx.quadraticCurveTo(x-r*.1,y-r*.1,x,y-r);ctx.fill();
  }

  let width, height, frame, previous=-100, elapsed=0, since;
  function paint(t) {
    const portrait = width < height && width <= 650;
    const h = Math.min(height * (portrait ? .56 : .71), width * (portrait ? 1.2 : .74));
    const breadth = portrait ? .80 : 1;
    const cx=width*(portrait ? .315 : .427), foot=height*(portrait ? .50 : .51)+h*.51;
    const unit=Math.max(.62,Math.min(1.35,h/500));
    const spin=.26*Math.sin(t*.31) + .1, cs=Math.cos(spin), sn=Math.sin(spin);
    ctx.clearRect(0,0,width,height);
    for (let j=0;j<hills.length;j++) {
      ctx.fillStyle=j ? "#050914" : "#0a101e";ctx.globalAlpha=.76;ctx.beginPath();
      ctx.moveTo(0,height);hills[j].forEach((v,i)=>ctx.lineTo(width*i/100,height*v));
      ctx.lineTo(width,height);ctx.fill();
    }
    ctx.fillStyle="#d3e0ed";
    for(const p of sky) {
      ctx.globalAlpha=p.a*(.75+.25*Math.sin(t*.8+p.phase));
      ctx.fillRect(p.x*width,p.y*height,p.r,p.r);
    }
    const halo=ctx.createRadialGradient(cx,foot-h*.43,0,cx,foot-h*.43,h*.51);
    halo.addColorStop(0,"#7494bb13");halo.addColorStop(1,"#7494bb00");
    ctx.globalAlpha=1;ctx.fillStyle=halo;ctx.fillRect(cx-h*.51,foot-h,h*1.02,h*1.1);
    const ink=clamp(t/.45);
    for (const p of points) {
      const depth=p.x*sn+p.z*cs;
      const goalX=(p.x*cs-p.z*sn)*h*breadth;
      const goalY=(-p.y+depth*.16)*h;
      const progress=ease((t-.22-p.depth*.42-(1-p.y)*1.25)/2.75);
      let x=cx+goalX, y=foot+goalY;
      if(progress<1) {
        const a=p.phase+t*(.6+.3*p.depth)+progress*2.6;
        const offset=p.scatter-.5, curl=(p.depth*1.2+t*.12)*tau;
        const streamX=Math.sin(curl)*.39+Math.cos(a)*offset*.59;
        const streamY=-.48+(p.depth-.5)*.68+Math.sin(a)*offset*.36;
        x+=(streamX*h-goalX)*(1-progress);
        y+=(streamY*h-goalY)*(1-progress);
      }
      const light=clamp((.64+.42*p.scatter)*(.94+depth*.78))*ink*(.53+.47*progress);
      const r=p.size*unit*(1.02+depth*.68);
      ctx.fillStyle=palette[p.color];ctx.globalAlpha=light;
      ctx.fillRect(x-r*.5,y-r*.5,r,r);
      if(p.lamp && progress>.85 && depth>-.02) {
        ctx.globalAlpha=light*.16;ctx.beginPath();ctx.arc(x,y,r*2.7,0,tau);ctx.fill();
        if(p.scatter>.66) spark(x,y,r*2.8,light*.9);
      }
    }
    const lit=ease((t-3.9)/1.0), starY=foot-h*1.015;
    if(lit>0) {
      const radius=Math.max(6,h*.032);
      const bloom=ctx.createRadialGradient(cx,starY,0,cx,starY,radius*3);
      bloom.addColorStop(0,"#ffe4ad90");bloom.addColorStop(.28,"#ffdb9319");bloom.addColorStop(1,"#ffdb9300");
      ctx.globalAlpha=lit;ctx.fillStyle=bloom;ctx.fillRect(cx-radius*3,starY-radius*3,radius*6,radius*6);
      ctx.beginPath();
      for(let i=0;i<10;i++) {
        const a=-Math.PI/2+i*Math.PI/5,r=radius*(i%2?.44:1);
        const x=cx+Math.cos(a)*r,y=starY+Math.sin(a)*r;
        if(!i)ctx.moveTo(x,y);else ctx.lineTo(x,y);
      }
      ctx.closePath();ctx.strokeStyle="#ffe8b8";ctx.lineWidth=Math.max(1,unit*1.3);ctx.stroke();
      ctx.fillStyle="#fff3cf";spark(cx,starY,radius*.57,lit);
    }
    ctx.globalAlpha=1;
    dialog.toggleAttribute("data-lit",t>=3.4);
    dialog.toggleAttribute("data-wish",t>=4.5);
  }
  function resize() {
    width=dialog.clientWidth;height=dialog.clientHeight;
    const dpr=Math.min(window.devicePixelRatio||1,compact?1.6:2);
    canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);paint(quiet.matches?7:elapsed);
  }
  function tick(now) {
    elapsed=Math.min(7, (now-since)/1000);
    if(now-previous>=32 || elapsed===7){paint(elapsed);previous=now;}
    if(elapsed<7) frame=requestAnimationFrame(tick);
  }
  function resume() {
    cancelAnimationFrame(frame);
    if (!dialog.open || document.hidden) return;
    if(quiet.matches){elapsed=7;paint(7);return;}
    if(elapsed>=7)return;
    since=performance.now()-elapsed*1000;frame=requestAnimationFrame(tick);
  }
  dialog.showModal();
  function close() {
    if (dialog.hasAttribute("data-leaving")) return;
    dialog.setAttribute("data-leaving", "");
    if (quiet.matches) { dialog.close(); return; }
    dialog.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 340, easing: "ease-in" })
      .finished.then(() => dialog.close(), () => dialog.close());
  }
  enter.addEventListener("click",close);
  dialog.addEventListener("close",()=>{
    cancelAnimationFrame(frame);
    observer.disconnect();
    quiet.removeEventListener("change",resume);
    document.removeEventListener("visibilitychange",resume);
    const action=document.getElementById("ignite");
    (action.disabled?document.getElementById("add-photo"):action).focus({preventScroll:true});
  },{once:true});
  const observer=new ResizeObserver(resize);
  observer.observe(dialog);
  quiet.addEventListener("change",resume);
  document.addEventListener("visibilitychange",resume);
  resize();resume();
})();
