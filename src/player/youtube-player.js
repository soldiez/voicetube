const YT_IFRAME_API_URL = 'https://www.youtube.com/iframe_api';

let apiLoadPromise = null;

function loadYouTubeIframeAPI(win = globalThis.window) {
  if (win?.YT?.Player) return Promise.resolve(win.YT);
  if (apiLoadPromise) return apiLoadPromise;

  apiLoadPromise = new Promise((resolve, reject) => {
    const doc = win?.document;
    if (!doc) {
      reject(new Error('Document unavailable'));
      return;
    }

    const prev = win.onYouTubeIframeAPIReady;
    win.onYouTubeIframeAPIReady = () => {
      if (typeof prev === 'function') prev();
      resolve(win.YT);
    };

    const existing = doc.querySelector(`script[src="${YT_IFRAME_API_URL}"]`);
    if (!existing) {
      const script = doc.createElement('script');
      script.src = YT_IFRAME_API_URL;
      script.async = true;
      script.onerror = () => reject(new Error('Failed to load YouTube IFrame API'));
      doc.head.appendChild(script);
    }
  });

  return apiLoadPromise;
}

/**
 * Контролер єдиного видимого YouTube IFrame Player (FR-50..FR-54, NFR-05, AC-08):
 * - видимий плеєр >= 480x270, playsinline=1, без накладок;
 * - без фонового відтворення (пауза при visibilitychange -> hidden);
 * - приглушення до 10% під час слухання (FR-52).
 */
export function createYouTubePlayer({
  containerId,
  win = globalThis.window,
  onEvent = () => {}
} = {}) {
  let player = null;
  let readyPromise = null;
  let volumeBeforeDuck = 100;
  let ducked = false;
  let currentVideo = null;

  function handleVisibilityChange() {
    if (win?.document?.hidden && player && typeof player.pauseVideo === 'function') {
      try {
        player.pauseVideo();
      } catch {
        // ignore
      }
    }
  }

  function ensurePlayer(videoId) {
    if (player && readyPromise) return readyPromise;

    win?.document?.addEventListener?.('visibilitychange', handleVisibilityChange);

    readyPromise = loadYouTubeIframeAPI(win).then(
      (YT) =>
        new Promise((resolve) => {
          player = new YT.Player(containerId, {
            width: 480,
            height: 270,
            videoId: videoId || undefined,
            playerVars: {
              playsinline: 1,
              rel: 0
            },
            events: {
              onReady: () => {
                onEvent({ type: 'ready' });
                resolve(player);
              },
              onStateChange: (ev) => {
                const YTState = YT.PlayerState || { ENDED: 0, PLAYING: 1, PAUSED: 2 };
                if (ev.data === YTState.PLAYING) {
                  onEvent({ type: 'playing', video: currentVideo });
                } else if (ev.data === YTState.PAUSED) {
                  onEvent({ type: 'paused', video: currentVideo });
                } else if (ev.data === YTState.ENDED) {
                  // FR-54: без автозапуску наступного відео без згоди
                  onEvent({ type: 'ended', video: currentVideo });
                }
              },
              onError: (ev) => {
                const code = Number(ev?.data);
                const unembeddable = code === 101 || code === 150 || code === 100;
                onEvent({ type: 'error', code, unembeddable, video: currentVideo });
              }
            }
          });
        })
    );

    return readyPromise;
  }

  async function loadAndPlay(video) {
    if (!video?.videoId) return;
    currentVideo = video;
    const instance = await ensurePlayer(video.videoId);
    if (typeof instance.loadVideoById === 'function') {
      instance.loadVideoById(video.videoId);
    }
  }

  /**
   * Завантажує відео на потрібну позицію у стані паузи (без автозапуску, FR-54).
   */
  async function cueVideoAt(video, startSeconds = 0) {
    if (!video?.videoId) return;
    currentVideo = video;
    const start = Math.max(0, Math.floor(Number(startSeconds) || 0));
    const instance = await ensurePlayer(video.videoId);
    if (typeof instance.cueVideoById === 'function') {
      instance.cueVideoById({ videoId: video.videoId, startSeconds: start });
    }
  }

  function getCurrentTime() {
    if (!player || typeof player.getCurrentTime !== 'function') return 0;
    return Number(player.getCurrentTime() || 0);
  }

  function play() {
    player?.playVideo?.();
  }

  function pause() {
    player?.pauseVideo?.();
  }

  function stop() {
    player?.stopVideo?.();
  }

  function replay() {
    if (!player) return;
    player.seekTo?.(0, true);
    player.playVideo?.();
  }

  function seekBy(deltaSeconds) {
    if (!player || typeof player.getCurrentTime !== 'function') return;
    const current = Number(player.getCurrentTime() || 0);
    const target = Math.max(0, current + Number(deltaSeconds || 0));
    player.seekTo?.(target, true);
  }

  function getVolume() {
    if (!player || typeof player.getVolume !== 'function') return volumeBeforeDuck;
    return Number(player.getVolume() ?? volumeBeforeDuck);
  }

  function setVolume(vol) {
    const clamped = Math.min(100, Math.max(0, Math.round(Number(vol) || 0)));
    volumeBeforeDuck = clamped;
    player?.setVolume?.(clamped);
    return clamped;
  }

  function mute() {
    player?.mute?.();
  }

  function unmute() {
    player?.unMute?.();
  }

  function setDuck(shouldDuck) {
    if (!player) return;
    if (shouldDuck && !ducked) {
      volumeBeforeDuck = getVolume();
      ducked = true;
      player.setVolume?.(10);
    } else if (!shouldDuck && ducked) {
      ducked = false;
      player.setVolume?.(volumeBeforeDuck);
    }
  }

  function destroy() {
    win?.document?.removeEventListener?.('visibilitychange', handleVisibilityChange);
    player?.destroy?.();
    player = null;
    readyPromise = null;
  }

  return {
    loadAndPlay,
    cueVideoAt,
    getCurrentTime,
    play,
    pause,
    stop,
    replay,
    seekBy,
    getVolume,
    setVolume,
    mute,
    unmute,
    setDuck,
    getCurrentVideo: () => currentVideo,
    destroy
  };
}
