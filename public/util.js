// Shared by the other modules.
export { esc } from './labels.js';

// A short message at the bottom. With `undo`, it stays longer and carries an Undo button.
export function toast(msg, { undo } = {}) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  if (undo) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Undo';
    button.onclick = () => { el.classList.remove('show'); undo(); };
    el.append(button);
  }
  el.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove('show'), undo ? 7000 : 2600);
}

class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export async function api(path, { method = 'GET', json } = {}) {
  if (method !== 'GET' && !navigator.onLine) throw new ApiError(0, "You're offline. Changes need a connection.");
  // With this header, Cloudflare Access answers 401 when signed out instead of redirecting to its login page.
  const init = { method, headers: { 'X-Requested-With': 'XMLHttpRequest' }, credentials: 'same-origin' };
  if (json !== undefined) { init.body = JSON.stringify(json); init.headers['Content-Type'] = 'application/json'; }
  let res;
  try { res = await fetch(path, init); }
  catch { throw new ApiError(0, "Can't reach the server. Try again in a moment."); }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    // The Cloudflare Access session ran out. Loading a page brings up the sign-in; do that by itself
    // only when nothing unsaved could be lost, and never twice in a row.
    if (method === 'GET' && Date.now() - (sessionStorage.signInAt || 0) > 30_000) {
      sessionStorage.signInAt = Date.now();
      location.reload();
    }
    throw new ApiError(401, 'Signed out. Reload the page to sign in.');
  }
  if (!res.ok) throw new ApiError(res.status, data.error || `That didn't work (${res.status}). Try again.`);
  return data;
}
