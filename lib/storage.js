// Some browsers refuse storage (blocked cookies, sandboxed frames). The game still runs, it just forgets.
export function load(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function save(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Nothing to do.
  }
}
