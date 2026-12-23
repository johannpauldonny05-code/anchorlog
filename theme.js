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
