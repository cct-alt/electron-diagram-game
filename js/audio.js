/**
 * audio.js
 * 使用瀏覽器內建 Web Audio API 合成輕快音效，並支援靜音切換
 */

const SoundFX = (() => {
  const STORAGE_KEY = 'electron_game_muted';
  let ctx = null;
  let muted = localStorage.getItem(STORAGE_KEY) === 'true';

  function ensureContext() {
    if (muted) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playTone(freq, duration = 0.09, type = 'sine', volume = 0.12, delay = 0) {
    const audioCtx = ensureContext();
    if (!audioCtx) return;

    const now = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  return {
    isMuted() {
      return muted;
    },

    toggleMute() {
      muted = !muted;
      localStorage.setItem(STORAGE_KEY, String(muted));
      if (!muted) {
        playTone(587.33, 0.08, 'triangle', 0.1);
      }
      return muted;
    },

    /** 放置電子：隨層數微升的清脆水滴聲 */
    playAdd(shellIndex = 0) {
      const pitches = [523.25, 587.33, 659.25, 783.99];
      const f = pitches[shellIndex % pitches.length];
      playTone(f, 0.09, 'triangle', 0.12, 0);
    },

    /** 移除電子：輕柔下降音 */
    playRemove() {
      playTone(392.0, 0.07, 'sine', 0.08, 0);
      playTone(311.13, 0.08, 'sine', 0.06, 0.035);
    },

    /** 電子層已滿提示 */
    playFull() {
      playTone(260, 0.07, 'triangle', 0.08, 0);
      playTone(220, 0.09, 'triangle', 0.08, 0.06);
    },

    /** 答對：開朗三連音 */
    playCorrect(streak = 1) {
      const boost = Math.min(streak - 1, 4) * 28;
      playTone(523.25 + boost, 0.12, 'triangle', 0.13, 0);
      playTone(659.25 + boost, 0.13, 'triangle', 0.13, 0.08);
      playTone(783.99 + boost, 0.22, 'triangle', 0.14, 0.16);
    },

    /** 答錯：柔和低音提醒（不刺耳） */
    playWrong() {
      playTone(310, 0.14, 'sine', 0.11, 0);
      playTone(246.94, 0.22, 'sine', 0.11, 0.11);
    },

    /** 最後 10 秒輕柔滴答 */
    playTick(urgent = false) {
      playTone(urgent ? 880 : 660, 0.045, 'sine', urgent ? 0.07 : 0.04, 0);
    },

    /** 遊戲結束歡呼和弦 */
    playFinish() {
      playTone(523.25, 0.16, 'triangle', 0.13, 0);
      playTone(659.25, 0.16, 'triangle', 0.13, 0.1);
      playTone(783.99, 0.16, 'triangle', 0.13, 0.2);
      playTone(1046.5, 0.38, 'triangle', 0.15, 0.31);
    },

    /** 清空 / 按鈕輕點 */
    playClick() {
      playTone(680, 0.045, 'sine', 0.055, 0);
    }
  };
})();

window.SoundFX = SoundFX;
