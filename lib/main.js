// Connects the game to the page: screens, buttons, sound and the frame loop.
import { loadImages } from "./assets.js";
import { createAudio } from "./audio.js";
import { HIGH_SCORE_KEY, LANDSCAPE, PORTRAIT, POWERUPS, STEP } from "./config.js";
import { createEffects } from "./effects.js";
import { Game } from "./game.js";
import { createInput } from "./input.js";
import { createRenderer } from "./render.js";
import { load, save } from "./storage.js";

const $ = (id) => document.getElementById(id);
const stage = $("stage");
const canvas = $("canvas");
const ctx = canvas.getContext("2d");
const effects = createEffects();
const audio = createAudio({ main: $("music"), boss: $("boss-music") });

let screen = "title"; // title, playing, paused, over
let game = new Game({ layout: layout() });
let best = Number(load(HIGH_SCORE_KEY)) || 0;
let bestAtStart = best;
let overAt = 0;

function layout() {
  return window.innerHeight > window.innerWidth ? PORTRAIT : LANDSCAPE;
}

// Fit the world into the window, sharp on high-density screens.
function resize() {
  const scale = Math.min(window.innerWidth / game.w, window.innerHeight / game.h);
  stage.style.width = `${game.w * scale}px`;
  stage.style.height = `${game.h * scale}px`;
  const density = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(game.w * scale * density);
  canvas.height = Math.round(game.h * scale * density);
  ctx.setTransform(canvas.width / game.w, 0, 0, canvas.height / game.h, 0, 0);
}

const input = createInput(canvas, {
  toWorld: () => game.w / stage.clientWidth,
  onCommand(code) {
    if (code === "Enter" || code === "NumpadEnter") advance();
    else if (code === "KeyP" || code === "Escape") togglePause();
    else if (code === "KeyM") toggle("music");
    else if (code === "KeyN") toggle("sound");
    else if (code === "KeyF") toggleFullscreen();
  },
});

function show(name) {
  screen = name;
  for (const panel of document.querySelectorAll("[data-screen]")) {
    panel.hidden = panel.dataset.screen !== name;
  }
  stage.classList.toggle("playing", name === "playing");
  $("pause-button").hidden = name !== "playing" && name !== "paused";
  $("pause-button").setAttribute("aria-label", name === "paused" ? "Resume" : "Pause");
  $("pause-button").classList.toggle("resume", name === "paused");
  // A button that was just pressed must not keep the keyboard.
  document.activeElement?.blur();
}

function start() {
  game = new Game({ layout: layout() });
  bestAtStart = best;
  effects.reset();
  input.clear();
  resize();
  audio.unlock();
  audio.music(true, "main");
  show("playing");
}

// Enter, or a screen's main button.
function advance() {
  if (screen === "title") start();
  else if (screen === "paused") togglePause();
  // Ignore an Enter pressed in the same moment the game ended.
  else if (screen === "over" && performance.now() - overAt > 600) start();
}

function togglePause() {
  if (screen === "playing") {
    show("paused");
  } else if (screen === "paused") {
    input.clear();
    audio.unlock();
    show("playing");
  }
}

function toggle(setting) {
  audio.toggle(setting);
  syncButtons();
}

function syncButtons() {
  for (const setting of ["music", "sound"]) {
    const button = $(`${setting}-button`);
    button.classList.toggle("off", !audio.settings[setting]);
    button.setAttribute("aria-pressed", String(audio.settings[setting]));
  }
}

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.();
}

function endGame() {
  overAt = performance.now();
  $("final-score").textContent = game.score;
  $("final-wave").textContent = game.wave;
  $("final-best").textContent = best;
  $("new-best").hidden = game.score <= bestAtStart;
  audio.music(true, "main");
  show("over");
}

function handle(event) {
  audio.play(event.type);
  const { x, y } = event;
  switch (event.type) {
    case "hit":
      effects.burst(x, y, "#fff", 4, 120);
      break;
    case "explode":
      effects.burst(x, y, event.color);
      effects.text(x, y, String(event.value));
      effects.jolt(3);
      break;
    case "powerup":
      effects.text(x, y - 36, POWERUPS[event.kind].label, POWERUPS[event.kind].color, 16, 1.2);
      effects.burst(x, y, POWERUPS[event.kind].color, 18, 180);
      break;
    case "shieldBroken":
      effects.ring(x, y, 180);
      effects.jolt(8);
      break;
    case "shipDown":
      effects.burst(x, y, "#ff8a3d", 50, 340);
      effects.ring(x, y, 240);
      effects.jolt(18);
      effects.flash = 1;
      break;
    case "wave":
      effects.text(game.w / 2, game.h * 0.55, event.boss ? "Boss incoming" : `Wave ${event.wave}`, "#fff", 34, 1.8);
      audio.music(true, event.boss ? "boss" : "main");
      break;
    case "waveCleared":
      effects.text(game.w / 2, game.h * 0.55, `Wave cleared +${event.bonus}`, "#ffe14d", 22, 1.6);
      break;
    case "bossDown":
      for (const color of ["#ffd23c", "#ff5a36", "#9ef7c0"]) effects.burst(x, y, color, 60, 420);
      effects.ring(x, y, 600, 0.9);
      effects.text(x, y, String(event.value), "#ffe14d", 30, 1.4);
      effects.jolt(24);
      break;
    case "gameOver":
      // Let the explosion play before the screen appears.
      setTimeout(endGame, 900);
      break;
  }
}

function saveBest() {
  if (game.score <= best) return;
  best = game.score;
  save(HIGH_SCORE_KEY, String(best));
}

function run(renderer) {
  let last = performance.now();
  let pending = 0;
  let boost = false;
  requestAnimationFrame(function frame(now) {
    // The game advances in fixed steps, so it runs at the same speed on every display.
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    if (screen === "playing") {
      pending += dt;
      if (pending >= STEP) {
        const state = input.read();
        boost = state.y < 0 || state.dy < -1;
        while (pending >= STEP) {
          for (const event of game.update(STEP, state)) handle(event);
          state.dx = state.dy = 0;
          pending -= STEP;
        }
        saveBest();
      }
      effects.update(dt);
    }

    const still = screen === "paused";
    renderer.draw(game, effects, { dt: still ? 0 : dt, best, boost });
    requestAnimationFrame(frame);
  });
}

$("play-button").addEventListener("click", start);
$("again-button").addEventListener("click", start);
$("resume-button").addEventListener("click", togglePause);
$("pause-button").addEventListener("click", togglePause);
$("music-button").addEventListener("click", (e) => (toggle("music"), e.currentTarget.blur()));
$("sound-button").addEventListener("click", (e) => (toggle("sound"), e.currentTarget.blur()));
$("fullscreen-button").addEventListener("click", (e) => (toggleFullscreen(), e.currentTarget.blur()));
$("fullscreen-button").hidden = !document.documentElement.requestFullscreen;

window.addEventListener("resize", () => {
  // Turning a phone before playing picks the other shape of world.
  if (screen === "title" && layout().w !== game.w) game = new Game({ layout: layout() });
  resize();
});
// Leaving the window pauses the game and the music.
function leave() {
  if (screen === "playing") togglePause();
  input.clear();
  audio.suspend(true);
}
window.addEventListener("blur", leave);
window.addEventListener("focus", () => audio.suspend(false));
document.addEventListener("visibilitychange", () => (document.hidden ? leave() : audio.suspend(false)));

syncButtons();
$("title-best").textContent = best;
$("title-best-line").hidden = best === 0;
resize();
show("title");

loadImages().then(
  (images) => {
    run(createRenderer(ctx, images));
    $("play-button").disabled = false;
  },
  () => {
    $("load-error").hidden = false;
    $("play-button").hidden = true;
    screen = "broken";
  },
);
