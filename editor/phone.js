// Writing on a phone: the tools stand in a row above the keyboard, and menus open there too, so the text stays in view.

/** The same width as in app.css. */
const narrow = matchMedia('(max-width: 760px)');
const onPhone = () => narrow.matches;

/** The part of the window that the keyboard leaves. Two fingers that zoom in change nothing about it. */
const seen = { top: 0, height: 0 };
const seenBottom = () => seen.top + (seen.height || document.documentElement.clientHeight);

/**
 * A keyboard on the screen covers the window without making it smaller, and Safari also moves the window under it.
 * The editor keeps to the part that is left: app.css places the page, the panels, and the dialogs by these values.
 */
function fitKeyboard() {
  const view = window.visualViewport;
  if (!view || view.scale >= 1.01) return;
  const { style, clientHeight } = document.documentElement;
  const before = seenBottom();
  Object.assign(seen, { top: view.offsetTop, height: view.height });
  style.setProperty('--over', seen.top + 'px');
  style.setProperty('--seen', seen.height + 'px');
  style.setProperty('--under', Math.max(0, clientHeight - seenBottom()) + 'px');
  // While somebody types in the page list, what is found needs the room. A bar of the browser comes and goes too, and is lower.
  document.body.classList.toggle('typing', clientHeight - seenBottom() > 120);
  if (!onPhone()) return;
  dockTools();
  if (seenBottom() < before) showCaret($('canvas').getBoundingClientRect().bottom);
}
for (const type of ['resize', 'scroll']) window.visualViewport?.addEventListener(type, fitKeyboard);
// Turning a phone can make the window wide, and its tools are others. Safari says so only after the resize.
narrow.addEventListener('change', () => { if (!linking) hideTools(); });
// What stands in the row can grow while somebody writes in it.
new ResizeObserver(() => dockTools()).observe($('tools'));

/** Put the row of tools at the bottom, and keep the page and the messages above it. */
function dockTools() {
  const tools = $('tools');
  const { style } = document.body;
  const before = parseFloat(style.getPropertyValue('--tools')) || 0;
  const height = tools.hidden || !onPhone() ? 0 : tools.offsetHeight;
  style.setProperty('--tools', height + 'px');
  if (height) {
    tools.style.left = '0';
    tools.style.top = seenBottom() - height + 'px';
  }
  if (menu?.low && !$('menu').hidden && onPhone()) placeMenu();
  if (!height) return;
  // The page just got shorter, and the line that was tapped may be what went.
  if (height > before && !linking) showCaret($('canvas').getBoundingClientRect().bottom);
}

/** Scroll the page until the line with the caret ends above `bottom`. */
function showCaret(bottom) {
  const range = root?.isConnected && !frame.hidden && caretRange();
  if (!range) return;
  const own = range.getBoundingClientRect();
  const box = inWindow(own.height ? own : elementAt(range.startContainer).getBoundingClientRect());
  if (box.bottom + 12 > bottom) frame.contentWindow.scrollBy(0, box.bottom + 12 - bottom);
}

/** Show the row. Buttons that are there stay, or a tap at that moment would hit one that is gone. */
function drawPhoneTools(block, plain) {
  const wanted = phoneTools(block, plain).filter(Boolean);
  const there = [...$('tools').children];
  if ($('tools').hidden || there.length !== wanted.length || there.some((one, i) => one.ariaLabel !== wanted[i].ariaLabel)) return placeTools(null, wanted);
  there.forEach((one, i) => { if (wanted[i].ariaPressed !== null) one.ariaPressed = wanted[i].ariaPressed; });
}

/** What the row has while somebody writes: what a phone keyboard can't do. The rest is behind its first and last button. */
function phoneTools(block, plain) {
  // The row stays while the caret goes on, so each button looks where it is when it is pressed.
  const here = () => (picked ? blockAt(picked) : caretBlock()) ?? blocksIn(root).at(-1);
  const mark = (tag, label, content) => tool(label, content, () => { toggleMark(tag); drawTools(); }, isMarked(tag));
  const turn = (kind, tag, label, content) => tool(label, content, () => { const now = here(); turnInto(now, now.matches(tag) ? 'p' : kind); drawTools(); }, block.matches(tag));
  const top = block.parentElement === root && block.matches(TURNABLE);
  return [
    tool('Add a block', icon('plus'), () => addBelow(here())),
    ...(plain ? [
      mark('strong', 'Bold', h('b', {}, 'B')), mark('em', 'Italic', h('i', {}, 'I')),
      tool('Link', icon('link'), editLink, !!linkHere()),
      top ? turn('h2', 'h2', 'Heading', 'H') : null,
      top ? turn('ul', 'ul', 'Bulleted list', icon('list')) : null,
    ] : []),
    tool('Add a picture', icon('image'), chooseImage),
    tool('Block actions', icon('grip'), () => blockMenu(here())),
  ];
}

const linkHere = () => elementAt(caretRange()?.startContainer)?.closest('a[href]');

/** What the menu of a block also has on a phone: what wide windows show beside the words, the link, or the table. */
function phoneActions() {
  const range = !picked && caretRange();
  if (!onPhone() || !range) return [];
  const act = (group, label, run, hint) => ({ group, label, hint, run: () => { run(); drawTools(); } });
  const link = linkHere();
  const cell = elementAt(range.startContainer).closest('td, th');
  const change = (label, action) => act('Table', label, () => changeTable(cell.closest('table'), action, cell));
  return [
    ...(range.collapsed || elementAt(range.startContainer).closest('pre') ? [] : [
      act('Selected words', 'Strikethrough', () => toggleMark('del')), act('Selected words', 'Code', () => toggleMark('code')), act('Selected words', 'Clear formatting', clearMarks)]),
    ...(link && root.contains(link) ? [
      act('Link', 'Open link', () => canvas.onOpenLink(link.href), app.whyBroken(link.getAttribute('href')) || link.getAttribute('href')),
      act('Link', 'Remove link', () => { selection().selectAllChildren(link); toggleMark('a'); })] : []),
    ...(cell && root.contains(cell) ? [
      change('Add a row below', 'row-after'), change('Add a column to the right', 'column-after'), change('Align left', 'left'), change('Align center', 'center'), change('Align right', 'right'),
      change('Delete this row', 'row-delete'), change('Delete this column', 'column-delete')] : []),
  ];
}
