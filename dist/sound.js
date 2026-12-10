/* Seven Nights · original Cantonese recording, one shared transport per page. */
(() => {
  "use strict";

  // Set audioUrl to a same-origin, licensed copy of this recording when available.
  // Eason 4 A Change & Hits, 280.211 s MP3: separated vocals rise at 86.62 s;
  // offline speech alignment puts the first /m/ at 86.68 s. Allow 140 ms of pre-roll.
  // Recheck the cue if the recording or mastering changes.
  const score = {
    videoId: "RJbmHG4pXuA",
    audioUrl: document.documentElement.dataset.soundtrack || "",
    fadeSeconds: 1.15,
    nights: [
      { start: 0, end: 13.4 },
      { start: 13.4, end: 25.5 },
      { start: 25.5, end: 37.5 },
      { start: 37.5, end: 50 },
      { start: 50, end: 62.35 },
      { start: 62.35, end: 86.48 },
      { start: 86.48, end: null },
    ],
  };

  let night = -1,
    generation = 0,
    active = false,
    announced = false,
    awaitingStart = false,
    muted = false;
  let interval,
    watchdog,
    player,
    playerReady = false,
    apiPending = false;
  let audio,
    fileUrl,
    context,
    gain,
    previousVolume = -1,
    observedSource;
  const panel = () => document.getElementById("mv-panel");
  const source = () => fileUrl || score.audioUrl;
  const local = () => Boolean(source());
  const emit = (state, reason = "") =>
    window.dispatchEvent(
      new CustomEvent("beacon-audio", {
        detail: { state, reason, night, source: local() ? "file" : "mv" },
      }),
    );

  function clearTimers() {
    clearInterval(interval);
    clearTimeout(watchdog);
  }

  function stop() {
    active = false;
    generation++;
    clearTimers();
    if (audio) audio.pause();
    if (playerReady) player.pauseVideo();
    if (panel()) panel().hidden = true;
  }

  function fail(reason, blocked = false) {
    if (!active) return;
    stop();
    emit(blocked ? "blocked" : "unavailable", reason);
  }

  function finish() {
    if (!active) return;
    stop();
    emit("ended");
  }

  function completePass() {
    if (!active || awaitingStart) return;
    if (score.nights[night].end === null) {
      finish();
      return;
    }
    // Keep the same listening session so another pass cannot relight the tree.
    awaitCueStart();
    if (local()) startLocal();
    else loadNight();
  }

  function volume(value) {
    const scaled = muted ? 0 : Math.max(0, Math.min(1, value));
    if (scaled === previousVolume) return;
    previousVolume = scaled;
    if (local() && audio) {
      audio.muted = muted;
      if (gain) gain.gain.value = scaled;
      else audio.volume = scaled;
    } else if (playerReady) {
      if (muted) player.mute();
      else player.unMute();
      player.setVolume(Math.round(scaled * 100));
    }
  }

  function tick() {
    if (!active || (!local() && !playerReady)) return;
    const cue = score.nights[night];
    const playing = local()
      ? !audio.paused && !audio.seeking && audio.readyState >= 3
      : player.getPlayerState() === 1;
    if (!playing) return;
    const time = local() ? audio.currentTime : player.getCurrentTime();
    if (!Number.isFinite(time) || time < cue.start - 0.12) return;
    if (awaitingStart) {
      // Ignore a stale YouTube clock from the previous selection until the new seek lands.
      if (time > cue.start + 2.5) return;
      awaitingStart = false;
      clearTimeout(watchdog);
      if (!announced) {
        announced = true;
        emit("playing");
      }
    }
    if (cue.end !== null && time >= cue.end) {
      completePass();
      return;
    }
    volume(cue.end === null ? 1 : (cue.end - time) / score.fadeSeconds);
  }

  function awaitCueStart() {
    awaitingStart = true;
    clearTimeout(watchdog);
    watchdog = setTimeout(
      () => fail("音源尚未响应，请检查网络或选择本机录音。"),
      15000,
    );
  }

  function startLocal() {
    if (!audio) {
      audio = new Audio();
      audio.preload = "auto";
      audio.addEventListener("timeupdate", tick);
      audio.addEventListener("playing", tick);
      audio.addEventListener("ended", () => {
        if (active && local() && audio.ended) completePass();
      });
      audio.addEventListener("error", () => {
        if (active && local())
          fail("浏览器无法解码这份音频，请选择 MP3、AAC 或 WAV 录音。");
      });
    }
    if (observedSource !== source()) {
      observedSource = source();
      audio.src = observedSource;
      audio.load();
    }
    // Web Audio gives Safari the same short fade as desktop volume automation.
    if (!context && window.AudioContext) {
      try {
        context = new AudioContext();
        gain = context.createGain();
        const input = context.createMediaElementSource(audio);
        input.connect(gain);
        gain.connect(context.destination);
      } catch {
        gain = null;
      }
    }
    if (context?.state === "suspended") context.resume().catch(() => {});
    const token = generation;
    const seek = () => {
      if (token !== generation) return;
      const cue = score.nights[night];
      if (
        Number.isFinite(audio.duration) &&
        audio.duration <= (cue.end ?? cue.start)
      ) {
        fail("录音长度不足，请选择完整的粤语录音室版本。");
        return;
      }
      audio.currentTime = cue.start;
    };
    if (audio.readyState >= 1) seek();
    else audio.addEventListener("loadedmetadata", seek, { once: true });
    if (!active) return;
    // Play synchronously inside the click, even while metadata is loading.
    volume(0);
    audio.play().catch((err) => {
      if (token !== generation || err.name === "AbortError") return;
      fail(
        err.name === "NotAllowedError"
          ? "浏览器需要一次点击来开启声音。"
          : "音频播放失败，请重新选择音源。",
        err.name === "NotAllowedError",
      );
    });
  }

  function loadNight() {
    if (!active || local() || !playerReady) return;
    const cue = score.nights[night];
    const request = { videoId: score.videoId, startSeconds: cue.start };
    if (cue.end !== null) request.endSeconds = cue.end;
    // Muting the amplitude during the seek prevents a previous cue leaking through.
    volume(0);
    player.loadVideoById(request);
  }

  function createPlayer() {
    if (player || !active || local()) return;
    // Supply an existing iframe: SDK-generated embed URLs can include the full gift URL.
    const embed = new URL("https://www.youtube-nocookie.com/embed/" + score.videoId);
    embed.search = new URLSearchParams({ enablejsapi: "1", playsinline: "1", rel: "0" });
    if (location.origin !== "null") embed.searchParams.set("origin", location.origin);
    const frame = document.createElement("iframe");
    frame.id = "yt-player";
    frame.title = "陈奕迅《Lonely Christmas》官方播放器";
    frame.width = "100%";
    frame.height = "200";
    frame.allow = "autoplay; encrypted-media; fullscreen; picture-in-picture";
    frame.referrerPolicy = "strict-origin";
    frame.src = embed.href;
    document.getElementById("yt-player").replaceWith(frame);
    player = new window.YT.Player(frame, {
      host: embed.origin,
      events: {
        onReady() {
          playerReady = true;
          if (active && !local()) panel().hidden = false;
          loadNight();
        },
        onStateChange(event) {
          if (!active || local()) return;
          if (event.data === 0 && player.getPlayerState() === 0) completePass();
          else if (event.data === 1) tick();
        },
        onAutoplayBlocked() {
          if (!local()) fail("浏览器需要一次点击来开启声音。", true);
        },
        onError(event) {
          if (local()) return;
          const denied = event.data === 101 || event.data === 150;
          fail(
            denied
              ? "平台限制了此处的嵌入播放，请选择本机粤语原版录音。"
              : "官方播放器暂不可用（" + event.data + "），可改用本机录音。",
          );
        },
      },
    });
  }

  function startVideo() {
    const box = panel();
    if (!box || !document.getElementById("yt-player")) {
      fail("缺少官方播放器容器。");
      return;
    }
    box.hidden = !playerReady;
    if (playerReady) {
      loadNight();
      return;
    }
    if (window.YT?.Player) {
      createPlayer();
      return;
    }
    if (apiPending) return;
    apiPending = true;
    window.onYouTubeIframeAPIReady = () => {
      apiPending = false;
      createPlayer();
    };
    const script = document.createElement("script");
    script.referrerPolicy = "strict-origin";
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = () => {
      apiPending = false;
      script.remove();
      if (!local()) fail("无法连接官方播放器，可选择本机录音。");
    };
    document.head.append(script);
  }

  function play(n) {
    if (!Number.isInteger(n) || !score.nights[n]) return;
    stop();
    night = n;
    active = true;
    announced = false;
    previousVolume = -1;
    awaitCueStart();
    interval = setInterval(tick, 70);
    if (local()) startLocal();
    else startVideo();
  }

  function useFile(file) {
    stop();
    if (fileUrl) URL.revokeObjectURL(fileUrl);
    fileUrl = file ? URL.createObjectURL(file) : null;
    // Tear down the remote embed when the visitor selects local-only listening.
    if (file && player) {
      const mount = document.getElementById("yt-player");
      const parent = mount?.parentNode;
      player.destroy();
      player = null;
      playerReady = false;
      if (parent && !document.getElementById("yt-player")) {
        const replacement = document.createElement("div");
        replacement.id = "yt-player";
        parent.append(replacement);
      }
    }
    emit("ready");
  }

  function setMuted(value) {
    muted = Boolean(value);
    previousVolume = -1;
    if (active && announced) tick();
    else volume(0);
  }

  window.beaconSound = {
    init() {
      if (panel()) panel().hidden = true;
    },
    play,
    stop,
    setMuted,
    useFile,
    retry() {
      if (night >= 0) play(night);
    },
    score,
  };
})();
