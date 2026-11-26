const el = id => document.getElementById(id);
const wishes = [
  '第一夜，雪落在松针上，第一颗星有了光。',
  '第二夜，小铃铛亮了。愿你回家时，总有一扇窗亮着。',
  '第三夜，把一枚松果留给路过的小松鼠。',
  '第四夜，系好红丝带，把惦记送给远方的人。',
  '第五夜，一封冬日来信，落在发光的枝头。',
  '第六夜，让这盏小灯陪你走过长夜。',
  '第七夜，最后一颗星亮起。平安夜快乐。'
];
const ornaments = ['✦','🔔','🌲','🎀','✉','🏮','★'];
let seasonKey, demo, limit, selected, lit;
function syncSeason() {
  const now = new Date();
  demo = now.getMonth() !== 11 || now.getDate() < 18;
  const key = 'seven-nights-' + now.getFullYear() + (demo ? '-preview' : '-advent');
  limit = demo ? 6 : Math.min(6, now.getDate() - 18);
  if (key !== seasonKey) {
    seasonKey = key;
    let saved;
    try { saved = JSON.parse(localStorage.getItem(key)); } catch {}
    lit = new Set(Array.isArray(saved) ? saved.filter(n => Number.isInteger(n) && n >= 0 && n <= limit) : []);
    selected = demo ? nextNight() : limit;
  }
}
function nextNight() {
  for (let n = 0; n <= limit; n++) if (!lit.has(n)) return n;
  return limit;
}
const ctx = el('lights').getContext('2d');
function drawTree() {
  ctx.clearRect(0, 0, 1672, 941);
  for (let night = 0; night < 7; night++) {
    const active = lit.has(night), width = 269 - 35 * night, base = 736 - night * 89;
    const points = [];
    for (let i = 0; i <= 48; i++) {
      const t = i / 48;
      points.push([1255 + (2*t-1)*width, base + 50*(1-t) + (22-night*2)*Math.sin(Math.PI*t)]);
    }
    ctx.save();
    ctx.beginPath();
    points.forEach(([x,y],i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
    ctx.strokeStyle = active ? '#e5aa60' : '#c3d9e045';
    ctx.lineWidth = active ? 2 : 1.2;
    ctx.stroke();
    const step = night > 4 ? 5 : 3;
    for (let i = 1; i < 48; i += step) {
      const [x,y] = points[i];
      ctx.beginPath();
      ctx.shadowBlur = active ? 14 : 0;
      ctx.shadowColor = '#ff9b2c';
      ctx.fillStyle = active ? '#fff1bc' : '#afc4d68c';
      ctx.arc(x,y,active ? 3.4 : 1.8,0,Math.PI*2);
      ctx.fill();
    }
    if (active) {
      const [x,y] = points[night % 2 ? 33 : 16];
      ctx.font = '24px Georgia, serif'; ctx.textAlign = 'center';
      ctx.fillText(ornaments[night],x,y+22);
    }
    ctx.restore();
  }
  if (lit.size === 7) {
    ctx.save(); ctx.font='52px Georgia';ctx.fillStyle='#ffe5a3';ctx.shadowColor='#ffb343';ctx.shadowBlur=25;ctx.textAlign='center';ctx.fillText('★',1256,137);ctx.restore();
  }
}
function render() {
  const done = lit.has(selected);
  el('date').textContent = '12 月 ' + (18 + selected) + ' 日  /  ' + (demo ? '提前试灯' : '第' + '一二三四五六七'[selected] + '夜');
  el('note').textContent = done ? wishes[selected] : (demo && !lit.size ? '12 月 18 日开灯。先试着点亮第一夜吧。' : '点亮枝头的挂饰，拆开这一夜的祝福。');
  el('action').textContent = !done ? '点亮' + (demo ? '这一夜' : '灯带') : lit.size === limit + 1 ? (demo ? '重新试灯' : '重读祝福') : '前往下一盏灯';
  el('count').textContent = (demo ? '试灯进度' : '已点亮') + ' · ' + lit.size + ' / 7';
  [...el('days').children].forEach((btn,n) => {
    btn.disabled = n > limit;
    btn.classList.toggle('lit',lit.has(n));
    if (selected === n) btn.setAttribute('aria-current','date'); else btn.removeAttribute('aria-current');
    btn.setAttribute('aria-label','12月' + (18+n) + '日，' + (btn.disabled ? '尚未开放' : lit.has(n) ? '已点亮' : '待点亮'));
  });
  drawTree();
}
for (let n = 0; n < 7; n++) {
  const btn = document.createElement('button');
  btn.textContent = String(18+n);
  btn.onclick = () => { selected=n;render(); };
  el('days').append(btn);
}
function persist() { try {localStorage.setItem(seasonKey,JSON.stringify([...lit]));} catch {} }
el('ignite').onclick = () => {
  syncSeason();
  if (!lit.has(selected)) {
    lit.add(selected);persist();
  } else if (lit.size < limit + 1) selected = nextNight();
  else if (demo) {lit.clear();selected=0;persist();}
  else {
    el('note').animate?.([{opacity:.35},{opacity:1}],{duration:240});
  }
  render();
};
let source = 'mv';
function loadPlayer() {
  const mv = source === 'mv';
  const frame = document.createElement('iframe');
  frame.title = '陈奕迅 Lonely Christmas · ' + (mv ? '英皇娱乐官方 MV' : 'Apple Music');
  frame.allow = 'autoplay; encrypted-media; fullscreen; clipboard-write';
  frame.referrerPolicy = 'strict-origin-when-cross-origin';
  frame.height = mv ? '200' : '175';
  frame.src = mv ? 'https://www.youtube-nocookie.com/embed/RJbmHG4pXuA?autoplay=1&playsinline=1' : 'https://embed.music.apple.com/us/album/lonely-christmas/950162622?i=950162638';
  el('media').replaceChildren(frame);
  el('switchSource').textContent = mv ? '切换 Apple Music' : '切换官方 MV';
}
function toggleMusic(open) {
  el('player').hidden=!open;
  el('music').setAttribute('aria-expanded',String(open));
  if (open) loadPlayer(); else {el('media').replaceChildren();el('music').focus();}
}
el('music').onclick = () => toggleMusic(el('player').hidden);
el('close').onclick = () => toggleMusic(false);
el('switchSource').onclick = () => {source = source === 'mv' ? 'apple' : 'mv';loadPlayer();};
document.addEventListener('keydown',e => {if(e.key==='Escape'&&!el('player').hidden)toggleMusic(false);});
function refresh(){syncSeason();render();}
refresh();
setInterval(refresh,60000);
window.addEventListener('storage', e => {if (e.key === seasonKey) {seasonKey=null;refresh();}});
document.addEventListener('visibilitychange', () => {if (!document.hidden) refresh();});
