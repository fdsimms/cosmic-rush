// Keyboard and touch (or mouse drag), turned into what Game.update takes.
const DIRECTIONS = {
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
};
const FIRE = ["Space", "KeyZ"];

export function createInput(canvas, { toWorld, onCommand }) {
  const held = new Set();
  let pointer = null;
  let drag = { dx: 0, dy: 0 };

  window.addEventListener("keydown", (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    // A focused button or link keeps Enter and Space for itself.
    if (event.target.closest("button, a") && (event.code === "Enter" || event.code === "Space")) return;
    if (DIRECTIONS[event.code] || FIRE.includes(event.code)) {
      event.preventDefault();
      held.add(event.code);
    }
    if (!event.repeat) onCommand(event.code);
  });
  window.addEventListener("keyup", (event) => held.delete(event.code));

  canvas.addEventListener("pointerdown", (event) => {
    if (pointer) return;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (event.pointerId !== pointer?.id) return;
    // The ship moves as far as your finger does, a little more, so it needn't be under it.
    const scale = toWorld() * 1.25;
    drag.dx += (event.clientX - pointer.x) * scale;
    drag.dy += (event.clientY - pointer.y) * scale;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
  });
  const release = (event) => {
    if (event.pointerId === pointer?.id) pointer = null;
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);

  return {
    read() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        const direction = DIRECTIONS[code];
        if (direction) {
          x += direction[0];
          y += direction[1];
        }
      }
      const state = {
        x: Math.sign(x),
        y: Math.sign(y),
        dx: drag.dx,
        dy: drag.dy,
        fire: pointer !== null || FIRE.some((code) => held.has(code)),
      };
      drag = { dx: 0, dy: 0 };
      return state;
    },
    clear() {
      held.clear();
      pointer = null;
      drag = { dx: 0, dy: 0 };
    },
  };
}
