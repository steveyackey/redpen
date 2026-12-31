// The colors of the editor: those of the computer, a ready theme, or two colors of your own. Everything else
// is worked out from the two, so that text can be read whatever somebody picks. The site is not touched.

/** The background of the lists and bars, and the color of buttons and of what is chosen. */
const THEMES = {
  Paper: ['#f4ecdc', '#9c4a1a'],
  Sage: ['#e4ebe2', '#2f6b4a'],
  Midnight: ['#151b2b', '#7aa2f7'],
  Forest: ['#17211c', '#86c79b'],
  Plum: ['#241a2b', '#d59ae0'],
};

const parts = (color) => [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
/** `a` with a share of `b`, from 0 to 1. */
const blend = (a, b, share) => '#' + parts(a).map((one, i) => Math.round(one + (parts(b)[i] - one) * share).toString(16).padStart(2, '0')).join('');
const light = (color) => {
  const [r, g, b] = parts(color).map((one) => one / 255 <= .04045 ? one / 255 / 12.92 : ((one / 255 + .055) / 1.055) ** 2.4);
  return .2126 * r + .7152 * g + .0722 * b;
};
/** The contrast of two colors as WCAG counts it, from 1 to 21. */
const contrast = (a, b) => { const [low, high] = [light(a), light(b)].sort((x, y) => x - y); return (high + .05) / (low + .05); };
/** Black or white, whichever reads better there. At least one always has 4.5. */
const inkOn = (color) => contrast(color, '#ffffff') >= contrast(color, '#000000') ? '#ffffff' : '#000000';

/** Every color of app.css from the two that somebody picked. */
function themeColors(back, accent) {
  const ink = inkOn(back);
  const other = ink === '#ffffff' ? '#000000' : '#ffffff';
  const dark = ink === '#ffffff';
  // Fields and buttons stand out from the background. A middle tone has no room towards the text, so they go away from it.
  const room = contrast(ink, blend(back, ink, .22)) >= 4.6;
  const step = (share) => blend(back, room ? ink : other, share);
  const surface = dark ? step(.05) : blend(back, other, .75);
  const raised = dark ? step(.09) : surface;
  /** A ground with a touch of a color, as far as text can be read on it. */
  const tint = (color) => { let share = .16; while (share > 0 && contrast(ink, blend(surface, color, share)) < 4.6) share -= .02; return blend(surface, color, Math.max(share, 0)); };
  const [hover, pressed] = [step(.08), dark ? step(.22) : surface];
  const danger = dark ? '#ff6b70' : '#c71f2d';
  const [accentSoft, redSoft] = [tint(accent), tint(danger)];
  const grounds = [back, surface, raised, hover, pressed, accentSoft, redSoft];
  /** The color, moved towards the text until it has this contrast on every ground. */
  const clear = (color, least) => { let share = 0; while (share < 1 && grounds.some((ground) => contrast(blend(color, ink, share), ground) < least)) share += .04; return blend(color, ink, Math.min(share, 1)); };
  const fill = clear(accent, 3);
  const onFill = inkOn(fill);
  const text = clear(blend(ink, back, .08), 4.5);
  return {
    chrome: back, surface, raised, hover, pressed, text,
    line: step(.16), field: clear(blend(ink, back, .55), 3), muted: clear(blend(ink, back, .4), 4.5),
    accent: clear(accent, 4.5), 'accent-fill': fill, 'accent-press': blend(fill, onFill === '#ffffff' ? '#000000' : '#ffffff', .15), 'on-accent': onFill, 'accent-soft': accentSoft,
    red: clear(danger, 4.5), 'red-soft': redSoft,
    saved: clear(dark ? '#5fcf8b' : '#2f9e5b', 3), unsaved: clear(dark ? '#f2b544' : '#d98a00', 3),
    note: text, 'on-note': back,
  };
}

/** What is chosen: '' for the colors of the computer, 'light', 'dark', the name of a theme, or two colors. */
let chosenColors = '';
const isColor = (value) => /^#[0-9a-f]{6}$/i.test(value);

/** Show what is chosen. Anything else, such as from another version, is as if nothing was. */
function useColors(chosen) {
  const own = Array.isArray(chosen) && chosen.length === 2 && chosen.every(isColor);
  chosenColors = own || chosen === 'light' || chosen === 'dark' || (typeof chosen === 'string' && Object.hasOwn(THEMES, chosen)) ? chosen : '';
  const look = document.documentElement.style;
  look.cssText = '';
  const pair = own ? chosen : THEMES[chosenColors];
  if (!pair) { look.colorScheme = chosenColors; return; }
  const colors = themeColors(...pair);
  if (matchMedia('(prefers-contrast: more)').matches) Object.assign(colors, { muted: colors.text, line: colors.field });
  look.colorScheme = inkOn(pair[0]) === '#ffffff' ? 'dark' : 'light';
  for (const [name, color] of Object.entries(colors)) look.setProperty('--' + name, color);
}
try { useColors(JSON.parse(localStorage.getItem('redpen.colors')) ?? ''); } catch { useColors(''); }
matchMedia('(prefers-contrast: more)').addEventListener('change', () => useColors(chosenColors));

/** The last two colors of your own, also while another theme is chosen. */
function lastOwn() {
  try { const own = JSON.parse(localStorage.getItem('redpen.own-colors')); return Array.isArray(own) && own.length === 2 && own.every(isColor) ? own : null; } catch { return null; }
}

function colorsDialog() {
  const dialog = $('dialog');
  const close = h('button', { className: 'icon', 'aria-label': 'Close', onclick: () => dialog.close() }, icon('close'));
  const choose = (chosen) => {
    useColors(chosen);
    if (chosenColors) localStorage.setItem('redpen.colors', JSON.stringify(chosenColors)); else localStorage.removeItem('redpen.colors');
    for (const [button, value] of choices) button.setAttribute('aria-pressed', String(value === chosenColors || (value === null && Array.isArray(chosenColors))));
    if (Array.isArray(chosenColors)) localStorage.setItem('redpen.own-colors', JSON.stringify(chosenColors));
    own.hidden = !Array.isArray(chosenColors);
  };
  const shown = (name) => {
    // The browser turns names and light-dark() into numbers.
    const probe = h('i', { hidden: true });
    probe.style.color = 'var(--' + name + ')';
    dialog.append(probe);
    const color = '#' + getComputedStyle(probe).color.match(/\d+/g).slice(0, 3).map((one) => Number(one).toString(16).padStart(2, '0')).join('');
    probe.remove();
    return color;
  };
  const field = (label) => h('input', { type: 'color', 'aria-label': label, oninput: () => choose([back.value, accent.value]) });
  const back = field('Background');
  const accent = field('Buttons and links');
  const own = h('div', { className: 'own-colors' }, h('label', {}, back, 'Background'), h('label', {}, accent, 'Buttons and links'));
  // Your own are the last ones, or start with what is there.
  const start = () => { [back.value, accent.value] = Array.isArray(chosenColors) ? chosenColors : lastOwn() ?? THEMES[chosenColors] ?? [shown('chrome'), shown('accent-fill')]; };
  const choice = (label, value, colors) => {
    const swatch = h('span', { className: 'swatch', 'aria-hidden': 'true' });
    const [ground, dot] = colors ?? ['linear-gradient(90deg, #f4c542, #4aa3df)', '#ffffff'];
    swatch.style.setProperty('--back', ground);
    swatch.style.setProperty('--dot', dot);
    return [h('button', { onclick: () => { if (value === null) { start(); choose([back.value, accent.value]); } else choose(value); } }, swatch, label), value];
  };
  const choices = [
    choice('Like this computer', '', ['linear-gradient(90deg, #f3f4f6 50%, #17181b 50%)', '#c71f2d']), choice('Light', 'light', ['#f3f4f6', '#c71f2d']), choice('Dark', 'dark', ['#17181b', '#c71f2d']),
    ...Object.entries(THEMES).map(([name, colors]) => choice(name, name, colors)),
    choice('Your own', null)];
  dialog.className = '';
  dialog.replaceChildren(h('div', { className: 'labels' },
    h('header', {}, h('h2', { id: 'dialog-title' }, 'Editor colors'), close),
    h('div', { className: 'themes', role: 'group', 'aria-labelledby': 'dialog-title' }, choices.map(([button]) => button)),
    own,
    h('p', { className: 'muted' }, 'Only for this editor, in this browser. Your site stays as it is.')));
  start();
  choose(chosenColors);
  dialog.showModal();
  dialog.querySelector('[aria-pressed="true"]').focus();
}
