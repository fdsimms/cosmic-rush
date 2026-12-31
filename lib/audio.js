import { load, save } from "./storage.js";

// Music is the one track; sound effects are synthesized, so there are no files to load.
export function createAudio(track) {
  let context = null;
  let noise = null;
  let wanted = false;
  let away = false;
  const settings = {
    music: load("cosmicRushMusic") !== "off",
    sound: load("cosmicRushSound") !== "off",
  };

  // Browsers only allow sound after a click or a key press.
  function unlock() {
    if (!context) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      context = new Context();
      noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (context.state === "suspended") context.resume();
  }

  function syncMusic() {
    if (wanted && !away && settings.music) {
      track.volume = 0.5;
      track.play().catch(() => {});
    } else {
      track.pause();
    }
  }

  function envelope(volume, length, delay = 0) {
    const gain = context.createGain();
    const start = context.currentTime + delay;
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + length);
    gain.connect(context.destination);
    return { gain, start, end: start + length };
  }

  function tone(type, from, to, length, volume, delay = 0) {
    const { gain, start, end } = envelope(volume, length, delay);
    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(to, end);
    oscillator.connect(gain);
    oscillator.start(start);
    oscillator.stop(end);
  }

  function burst(cutoff, length, volume, delay = 0) {
    const { gain, start, end } = envelope(volume, length, delay);
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    source.buffer = noise;
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(cutoff, start);
    filter.frequency.exponentialRampToValueAtTime(80, end);
    source.connect(filter).connect(gain);
    source.start(start);
    source.stop(end);
  }

  const effects = {
    shoot: () => tone("square", 880, 220, 0.09, 0.025),
    hit: () => tone("triangle", 320, 160, 0.06, 0.08),
    explode: () => burst(2400, 0.28, 0.16),
    powerup: () => [523, 659, 784, 1047].forEach((f, i) => tone("square", f, f, 0.1, 0.05, i * 0.06)),
    shieldBroken: () => tone("sawtooth", 900, 100, 0.3, 0.09),
    shipDown: () => {
      burst(1500, 0.8, 0.35);
      tone("sawtooth", 260, 40, 0.7, 0.1);
    },
    bossShoot: () => tone("sawtooth", 180, 90, 0.18, 0.07),
    bossDown: () => [0, 0.15, 0.3, 0.5].forEach((delay) => burst(2000, 0.6, 0.25, delay)),
    wave: () => [392, 523].forEach((f, i) => tone("triangle", f, f, 0.18, 0.09, i * 0.12)),
  };

  return {
    settings,
    unlock,
    play(name) {
      if (context && settings.sound) effects[name]?.();
    },
    suspend(value) {
      away = value;
      syncMusic();
    },
    music(playing) {
      wanted = playing;
      syncMusic();
    },
    toggle(setting) {
      settings[setting] = !settings[setting];
      save(setting === "music" ? "cosmicRushMusic" : "cosmicRushSound", settings[setting] ? "on" : "off");
      if (setting === "music" && settings.music) wanted = true;
      unlock();
      syncMusic();
    },
  };
}
