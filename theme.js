// Colour and light or dark mode, chosen in Settings and kept on this phone. Loaded before the page draws, so it never flashes.
const LOOK_KEY = 'al.look';
const COLOURS = { yellow: ['Yellow', '#FFCC00'], orange: ['Orange', '#FFA04D'], green: ['Green', '#69D48C'], blue: ['Blue', '#7FBCFF'], pink: ['Pink', '#FFA3C7'] };
const systemDark = matchMedia('(prefers-color-scheme: dark)');
function getLook() {
  let v = {}; try { v = JSON.parse(localStorage.getItem(LOOK_KEY)) || {}; } catch (e) {}
  return { mode: ['light', 'dark'].includes(v.mode) ? v.mode : 'auto', colour: Object.hasOwn(COLOURS, v.colour) ? v.colour : 'yellow' };
}
function applyLook() {
  const { mode, colour } = getLook(), dark = mode === 'dark' || (mode === 'auto' && systemDark.matches), root = document.documentElement;
  root.dataset.mode = dark ? 'dark' : 'light'; root.dataset.colour = colour;
  root.style.setProperty('--accent', COLOURS[colour][1]);
  document.querySelector('meta[name=theme-color]').content = dark ? '#22231D' : COLOURS[colour][1];
}
applyLook();
systemDark.addEventListener('change', applyLook);

// The loading screen after an update. It starts when Update is tapped, or when a new version opens for the first time,
// goes on over the reload where it left off, and fades into the app. The version comes from this file's own ?v=.
const UPDATE_MS = 5000, UPDATE_KEY = 'al.updating', VERSION_KEY = 'al.version';
function startUpdateScreen() {
  let from = Date.now();
  try { const at = +sessionStorage.getItem(UPDATE_KEY); if (at && from - at < UPDATE_MS * 2) from = at; else sessionStorage.setItem(UPDATE_KEY, from); } catch (e) {}
  const past = Math.min(Date.now() - from, UPDATE_MS - 1500); // leave the new version a moment to draw
  document.documentElement.style.setProperty('--past', -past + 'ms'); document.documentElement.classList.add('updating');
  return UPDATE_MS - past;
}
function endUpdateScreen() {
  try { sessionStorage.removeItem(UPDATE_KEY); } catch (e) {}
  const c = document.documentElement.classList; c.add('updated'); setTimeout(() => c.remove('updating', 'updated'), 700);
}
(() => {
  const me = document.currentScript; if (!me || !me.hasAttribute('data-app')) return;
  try {
    const now = new URL(me.src).searchParams.get('v'), was = localStorage.getItem(VERSION_KEY);
    if (now === was) { sessionStorage.removeItem(UPDATE_KEY); return; }
    const used = was || localStorage.getItem('al.passwords'); // versions before 1.4 did not note their number
    localStorage.setItem(VERSION_KEY, now);
    if (used) setTimeout(endUpdateScreen, startUpdateScreen());
  } catch (e) {}
})();
