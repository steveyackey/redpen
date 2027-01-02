// The colors of the editor: a theme, which is light or dark like the computer or as somebody says, or two colors of
// your own. Whatever is picked, colors that would be hard to read are moved until they can be. The site is not touched.

/**
 * Themes that many people know from the programs where they write, each in light and dark: the background of the lists,
 * of the middle, and of what lies over it, lines, text, quiet text, buttons and what is chosen, then red, green, and yellow.
 * The colors are those of their makers, whom guides/editor.md names; only Nord and the light Tokyo Night have a ground
 * between two of theirs or above them, so that the middle stands out from the lists.
 */
const PARTS = ['chrome', 'surface', 'raised', 'line', 'text', 'muted', 'accent', 'red', 'saved', 'unsaved'];
const THEMES = {
  Flexoki: [
    '#f2f0e5 #fffcf0 #fffcf0 #dad8ce #100f0f #6f6e69 #bc5215 #af3029 #66800b #ad8301',
    '#100f0f #1c1b1a #282726 #343331 #cecdc3 #9f9d96 #da702c #d14d41 #879a39 #d0a215'],
  Everforest: [
    '#f2efdf #fffbef #fffbef #e8e5d5 #5c6a72 #829181 #35a77c #f85552 #8da101 #dfa000',
    '#232a2e #2d353b #343f44 #475258 #d3c6aa #9da9a0 #a7c080 #e67e80 #a7c080 #dbbc7f'],
  Nord: [
    '#e5e9f0 #eceff4 #ffffff #d8dee9 #2e3440 #4c566a #5e81ac #bf616a #a3be8c #ebcb8b',
    '#2e3440 #353c4a #3b4252 #4c566a #eceff4 #d8dee9 #88c0d0 #bf616a #a3be8c #ebcb8b'],
  'Tokyo Night': [
    '#e6e7ed #f3f4f8 #f3f4f8 #d6d8df #343b59 #707280 #2959aa #8c4351 #385f0d #8f5e15',
    '#16161e #1a1b26 #24283b #292e42 #c0caf5 #a9b1d6 #7aa2f7 #f7768e #9ece6a #e0af68'],
  Catppuccin: [
    '#e6e9ef #eff1f5 #eff1f5 #ccd0da #4c4f69 #6c6f85 #8839ef #d20f39 #40a02b #df8e1d',
    '#181825 #1e1e2e #313244 #45475a #cdd6f4 #a6adc8 #cba6f7 #f38ba8 #a6e3a1 #f9e2af'],
  'Rosé Pine': [
    '#faf4ed #fffaf3 #fffaf3 #dfdad9 #464261 #797593 #286983 #b4637a #56949f #ea9d34',
    '#191724 #1f1d2e #26233a #403d52 #e0def4 #908caa #ebbcba #eb6f92 #9ccfd8 #f6c177'],
};
/** What could be chosen before themes had a light and a dark version, and what comes nearest now. */
const EARLIER = {
  light: ['', 'light'], dark: ['', 'dark'], Paper: ['Flexoki', 'light'], Sage: ['Everforest', 'light'],
  Midnight: ['Tokyo Night', 'dark'], Forest: ['Everforest', 'dark'], Plum: ['Rosé Pine', 'dark'],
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

/**
 * Every color of app.css from a background and a color for buttons. A theme gives more of them in `own`, and then only
 * those change that can't be read.
 */
function themeColors(back, accent, own = {}) {
  const ink = inkOn(back);
  const dark = ink === '#ffffff';
  const other = dark ? '#000000' : '#ffffff';
  // With some of the background in it, so that what is mixed from it keeps its tone and doesn't get muddy.
  const soft = own.text ?? blend(ink, back, .12);
  // Fields and buttons stand out from the background. A middle tone has no room towards the text, so they go away from it.
  const room = contrast(ink, blend(back, ink, .22)) >= 4.6;
  const step = (share) => blend(back, room ? soft : other, share);
  const surface = own.surface ?? (dark ? step(.05) : blend(back, other, .75));
  const raised = own.raised ?? (dark ? step(.09) : surface);
  /** A ground with a touch of a color, as far as text can be read on it. */
  const tint = (color) => { let share = .16; while (share > 0 && contrast(ink, blend(surface, color, share)) < 4.6) share -= .02; return blend(surface, color, Math.max(share, 0)); };
  const [hover, pressed] = [step(.08), dark ? step(.22) : raised];
  const danger = own.red ?? (dark ? '#ff6b70' : '#c71f2d');
  const [accentSoft, redSoft] = [tint(accent), tint(danger)];
  const grounds = [back, surface, raised, hover, pressed, accentSoft, redSoft];
  /** The color, moved towards the text until it has this contrast on every ground. */
  const clear = (color, least) => { let share = 0; while (share < 1 && grounds.some((ground) => contrast(blend(color, ink, share), ground) < least)) share += .04; return blend(color, ink, Math.min(share, 1)); };
  const words = clear(accent, 4.5);
  // In a light theme, buttons have white words. Your own button keeps the color that was picked.
  const fill = own.text && !dark ? words : clear(accent, 3);
  const onFill = inkOn(fill);
  // What is read most stays well apart from quiet text.
  const text = clear(soft, 7);
  return {
    chrome: back, surface, raised, hover, pressed, text,
    line: own.line ?? step(.16), field: clear(blend(soft, back, .55), 3), muted: clear(own.muted ?? blend(soft, back, .35), 4.5),
    accent: words, 'accent-fill': fill, 'accent-press': blend(fill, onFill === '#ffffff' ? '#000000' : '#ffffff', .15),
    'on-accent': onFill === '#000000' && contrast(back, fill) >= 7 ? back : onFill, 'accent-soft': accentSoft,
    red: clear(danger, 4.5), 'red-soft': redSoft,
    saved: clear(own.saved ?? (dark ? '#5fcf8b' : '#2f9e5b'), 3), unsaved: clear(own.unsaved ?? (dark ? '#f2b544' : '#d98a00'), 3),
    note: text, 'on-note': back,
  };
}

/** A theme in light and in dark. */
const versions = (name) => THEMES[name].map((colors) => { const own = Object.fromEntries(colors.split(' ').map((color, i) => [PARTS[i], color])); return themeColors(own.chrome, own.accent, own); });

/** What is chosen: a theme ('' for the colors of redpen) and 'light', 'dark', or '' for what the computer has, or two colors. */
let chosenColors = { theme: '', mode: '' };
const isColor = (value) => /^#[0-9a-f]{6}$/i.test(value);
const isPair = (value) => Array.isArray(value) && value.length === 2 && value.every(isColor);

/** The colors for the stylesheet. Each has both versions, so that the computer can change from light to dark at any time. */
function colorsOf(chosen) {
  const [day, night] = isPair(chosen) ? [themeColors(...chosen)] : chosen.theme ? versions(chosen.theme) : [{}];
  if (day.text && matchMedia('(prefers-contrast: more)').matches) for (const one of [day, night]) if (one) Object.assign(one, { muted: one.text, line: one.field });
  return Object.entries(day).map(([name, color]) => ['--' + name, night ? `light-dark(${color}, ${night[name]})` : color]);
}

/** Show what is chosen. Anything else, such as from another version, is as if nothing was. */
function useColors(chosen) {
  if (typeof chosen === 'string' && Object.hasOwn(EARLIER, chosen)) chosen = { theme: EARLIER[chosen][0], mode: EARLIER[chosen][1] };
  const known = chosen && (chosen.theme === '' || (typeof chosen.theme === 'string' && Object.hasOwn(THEMES, chosen.theme))) && ['', 'light', 'dark'].includes(chosen.mode);
  chosenColors = isPair(chosen) ? chosen : known ? { theme: chosen.theme, mode: chosen.mode } : { theme: '', mode: '' };
  const look = document.documentElement.style;
  look.cssText = '';
  look.colorScheme = isPair(chosenColors) ? (inkOn(chosenColors[0]) === '#ffffff' ? 'dark' : 'light') : chosenColors.mode;
  for (const [name, color] of colorsOf(chosenColors)) look.setProperty(name, color);
}
try { useColors(JSON.parse(localStorage.getItem('redpen.colors'))); } catch { useColors(null); }
matchMedia('(prefers-contrast: more)').addEventListener('change', () => useColors(chosenColors));

/** The last two colors of your own, also while another theme is chosen. */
function lastOwn() {
  try { const own = JSON.parse(localStorage.getItem('redpen.own-colors')); return isPair(own) ? own : null; } catch { return null; }
}

function colorsDialog() {
  const dialog = $('dialog');
  const close = h('button', { className: 'icon', 'aria-label': 'Close', onclick: () => dialog.close() }, icon('close'));
  const isOwn = () => Array.isArray(chosenColors);
  /** Light or dark stays when another theme is chosen, also after a look at your own colors. */
  let mode = isOwn() ? '' : chosenColors.mode;
  const choose = (chosen) => {
    useColors(chosen);
    if (isOwn()) localStorage.setItem('redpen.own-colors', JSON.stringify(chosenColors)); else mode = chosenColors.mode;
    if (isOwn() || chosenColors.theme || mode) localStorage.setItem('redpen.colors', JSON.stringify(chosenColors)); else localStorage.removeItem('redpen.colors');
    for (const [button, theme] of themes) button.setAttribute('aria-pressed', String(isOwn() ? theme === null : theme === chosenColors.theme));
    for (const [button, value] of modes) button.setAttribute('aria-pressed', String(value === mode));
    [own.hidden, light.hidden] = [!isOwn(), isOwn()];
    if (isOwn()) paint(themes.at(-1)[0], colorsOf(chosenColors));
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
  const start = () => { [back.value, accent.value] = isOwn() ? chosenColors : lastOwn() ?? [shown('chrome'), shown('accent-fill')]; };

  /** A small editor in the colors of a theme, light or dark like the one around it. */
  const paint = (button, colors) => { for (const [name, color] of colors) button.firstChild.style.setProperty(name, color); };
  const theme = (label, value, colors) => {
    const sketch = h('span', { className: 'sketch', 'aria-hidden': 'true' }, h('i', {}, h('b', {}), h('i', {}), h('i', {}), h('i', {})), h('i', {}, h('i', {}), h('i', {}), h('i', {})));
    const button = h('button', { onclick: () => { if (value === null) { start(); choose([back.value, accent.value]); } else choose({ theme: value, mode }); } }, sketch, label);
    paint(button, colors);
    return [button, value];
  };
  // The colors of redpen are those of the stylesheet, which a chosen theme covers.
  const covering = document.documentElement.style.cssText;
  document.documentElement.style.cssText = '';
  const plain = getComputedStyle(document.documentElement);
  const redpen = ['chrome', 'surface', 'line', 'text', 'muted', 'accent', 'accent-fill', 'accent-soft'].map((name) => ['--' + name, plain.getPropertyValue('--' + name)]);
  document.documentElement.style.cssText = covering;
  const themes = [
    theme('Redpen', '', redpen),
    ...Object.keys(THEMES).map((name) => theme(name, name, colorsOf({ theme: name }))),
    theme('Your own', null, colorsOf(isOwn() ? chosenColors : lastOwn() ?? ['#dfe9f5', '#7a3fd0']))];
  const modes = [['Like this computer', ''], ['Light', 'light'], ['Dark', 'dark']].map(([label, value]) => [h('button', { onclick: () => choose({ theme: chosenColors.theme, mode: value }) }, label), value]);
  const light = h('div', { className: 'segments', role: 'group', 'aria-label': 'Light or dark' }, modes.map(([button]) => button));
  dialog.className = 'wide';
  dialog.replaceChildren(h('div', { className: 'labels' },
    h('header', {}, h('h2', { id: 'dialog-title' }, 'Editor colors'), close),
    h('div', { className: 'themes', role: 'group', 'aria-labelledby': 'dialog-title' }, themes.map(([button]) => button)),
    h('div', { className: 'how' }, light, own),
    h('p', { className: 'muted' }, 'Only for this editor, in this browser. Your site stays as it is.')));
  start();
  choose(chosenColors);
  dialog.showModal();
  dialog.querySelector('.themes [aria-pressed="true"]').focus();
}
