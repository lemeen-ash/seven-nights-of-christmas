// build_worker.py prepends the same public assets used by the local preview.
const limit = 12 * 1024 * 1024;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
// The shorter spelling retains every bit of the original private invitation ID.
function invitationPath(id) {
  const bytes = id.replaceAll("-", "").match(/../g).map(pair => parseInt(pair, 16));
  return "/" + btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}
function invitationId(path) {
  if (!/^\/[A-Za-z0-9_-]{22}$/.test(path)) return null;
  const bytes = atob(path.slice(1).replaceAll("-", "+").replaceAll("_", "/") + "==");
  const hex = Array.from(bytes, c => c.charCodeAt(0).toString(16).padStart(2, "0")).join("");
  const id = hex.replace(/^(\w{8})(\w{4})(\w{4})(\w{4})(\w{12})$/, "$1-$2-$3-$4-$5");
  return uuid.test(id) && invitationPath(id) === path ? id : null;
}
const privateHeaders = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "X-Content-Type-Options": "nosniff",
};

function asset(path, head = false) {
  const [type, zipped, encoded] = assets[path];
  let body = null;
  if (!head) {
    const raw = Uint8Array.from(atob(encoded), char => char.charCodeAt(0));
    body = zipped ? new Blob([raw]).stream().pipeThrough(new DecompressionStream("gzip")) : raw;
  }
  return new Response(body, { headers: { "Content-Type": type, "Cache-Control": "no-cache" } });
}

async function parseBody(request) {
  if (!request.body || Number(request.headers.get("Content-Length")) > limit) throw new RangeError();
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0, text = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new RangeError();
    }
    text += decoder.decode(value, { stream: true });
  }
  return JSON.parse(text + decoder.decode());
}

function validPhoto(photo) {
  if (typeof photo?.image !== "string" || !Number.isFinite(photo.ratio) || photo.ratio <= 0) return false;
  return photo.image.startsWith("data:image/jpeg;base64,/9j/") &&
    /^[A-Za-z0-9+/]+={0,2}$/.test(photo.image.slice(23));
}

async function saveGift(request, env) {
  if (request.headers.get("Origin") !== new URL(request.url).origin) return new Response(null, { status: 403 });
  if (request.headers.get("Content-Type")?.split(";")[0] !== "application/json") return new Response(null, { status: 415 });
  let data;
  try {
    data = await parseBody(request);
  } catch (error) {
    return new Response(null, { status: error instanceof RangeError ? 413 : 400 });
  }
  if (!Array.isArray(data?.photos) || !data.photos.every(validPhoto) ||
      data.photos.some(p => p.night !== undefined && (!Number.isInteger(p.night) || p.night < 0 || p.night > 6)) ||
      new Set(data.photos.map((p, i) => p.night ?? i)).size !== data.photos.length ||
      (data.letters !== undefined && (typeof data.letters !== "string" || !/^[A-Za-z ]{0,12}$/.test(data.letters))) ||
      (data.notes !== undefined && (!Array.isArray(data.notes) || data.notes.length > 6 || !data.notes.every(s => typeof s === "string" && s.length <= 80))) ||
      (data.finaleLetter !== undefined && (typeof data.finaleLetter !== "string" || data.finaleLetter.length > 240)) ||
      typeof data.wish !== "string" || data.wish.length > 80 || !Array.isArray(data.lights) ||
      data.lights.length > 7 || !data.lights.every(n => Number.isInteger(n) && n >= 0 && n <= 6))
    return new Response(null, { status: 400 });
  const id = crypto.randomUUID();
  const notes = Array.isArray(data.notes) ? data.notes.map(s => s.trim().slice(0, 80)) : [];
  const finaleLetter = typeof data.finaleLetter === "string" ? data.finaleLetter.trim().slice(0, 240) : "";
  const payload = JSON.stringify({
    id, wish: data.wish, lights: [...new Set(data.lights)],
    letters: (data.letters || "").trim(),
    ...(notes.some(Boolean) && { notes }),
    ...(finaleLetter && { finaleLetter }),
    ...(data.edition === "calendar" && { edition: "calendar" }),
    photos: data.photos.map(({ image, ratio, night }) => ({ image, ratio, night })),
  }).replace(/</g, "\\u003c");
  await env.BUCKET.put("gifts/" + id, payload);
  return Response.json({ id, path: invitationPath(id) }, { status: 201, headers: privateHeaders });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/gifts" && request.method === "POST") {
      try { return await saveGift(request, env); }
      catch { return new Response(null, { status: 503, headers: privateHeaders }); }
    }
    if (!["GET", "HEAD"].includes(request.method)) return new Response(null, { status: 405 });
    const head = request.method === "HEAD";
    const compactId = invitationId(url.pathname);
    const path = compactId || url.pathname === "/" ? "/index.html" : url.pathname === "/tree" ? "/calendar.html" : url.pathname;
    if (!Object.hasOwn(assets, path)) return new Response(null, { status: 404 });
    if (!compactId && (!["/index.html", "/calendar.html"].includes(path) || !url.searchParams.has("gift"))) return asset(path, head);
    const id = compactId || url.searchParams.get("gift");
    let object;
    try { if (uuid.test(id)) object = await env.BUCKET.get("gifts/" + id); }
    catch { return new Response("照片暂时未能加载，请稍后刷新。", { status: 503, headers: privateHeaders }); }
    const headers = { ...privateHeaders, "Content-Type": "text/html; charset=utf-8" };
    if (!object) return new Response(head ? null : '<meta charset="utf-8"><meta name="viewport" content="width=device-width"><p>找不到这棵分享的树，请朋友重新发送完整链接。</p><a href="/">打开七夜灯塔</a>', { status: 404, headers });
    if (head) return new Response(null, { headers });
    const payload = await object.text();
    const calendarGift = compactId && JSON.parse(payload).edition === "calendar";
    const page = await asset(calendarGift ? "/calendar.html" : path).text();
    return new Response(page.replace("</head>", () => '<script id="gift-data" type="application/json">' + payload + '</script></head>'), { headers });
  }
};
