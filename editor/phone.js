// Writing on a phone: the tools stand in a row above the keyboard, and menus open there too, so the text stays in view.

/** The same width as in app.css. */
const onPhone = () => innerWidth <= 760;

/** Where the part of the window ends that the keyboard leaves. */
const seenBottom = () => (visualViewport && visualViewport.scale < 1.01 ? visualViewport.height : document.documentElement.clientHeight);

/** A keyboard on the screen covers the window without making it smaller, so the editor does that itself. */
function fitKeyboard() {
  if (visualViewport.scale >= 1.01) return;
  const { style, clientHeight } = document.documentElement;
  const seen = visualViewport.height;
  const before = parseFloat(style.getPropertyValue('--seen')) || clientHeight;
  style.setProperty('--seen', seen + 'px');
  style.setProperty('--under', Math.max(0, clientHeight - seen) + 'px');
  // Safari also moves the window up, and the bar at the top out of it.
  if (visualViewport.offsetTop > 0) scrollTo(0, 0);
  if (!onPhone()) return;
  dockTools();
  if (seen < before && document.activeElement === frame) showCaret($('canvas').getBoundingClientRect().bottom);
}
if (window.visualViewport) for (const type of ['resize', 'scroll']) visualViewport.addEventListener(type, fitKeyboard);

/** Put the row of tools at the bottom, and keep the page and the messages above it. */
function dockTools() {
  const tools = $('tools');
  const height = tools.hidden || !onPhone() ? 0 : tools.offsetHeight;
  document.body.style.setProperty('--tools', height + 'px');
  if (!height) return;
  tools.style.left = '0';
  tools.style.top = seenBottom() - height + 'px';
}

/** Scroll the page until the line with the caret ends above `bottom`. */
function showCaret(bottom) {
  const range = root?.isConnected && !frame.hidden && caretRange();
  if (!range) return;
  const own = range.getBoundingClientRect();
  const box = inWindow(own.height ? own : elementAt(range.startContainer).getBoundingClientRect());
  if (box.bottom + 12 > bottom) frame.contentWindow.scrollBy(0, box.bottom + 12 - bottom);
}

/** What the row has while somebody writes: what a phone keyboard can't do. The rest is behind its first and last button. */
function phoneTools(block, plain) {
  // The caret can have gone on since the row was drawn.
  const here = () => (picked ? blockAt(picked) : caretBlock()) ?? block;
  const mark = (tag, label, content) => tool(label, content, () => { toggleMark(tag); drawTools(); }, isMarked(tag));
  const turn = (kind, tag, label, content) => tool(label, content, () => { turnInto(here(), here().matches(tag) ? 'p' : kind); drawTools(); }, block.matches(tag));
  const top = block.parentElement === root && block.matches(TURNABLE);
  return [
    tool('Add a block', icon('plus'), () => addBelow(here())),
    ...(plain ? [
      mark('strong', 'Bold', h('b', {}, 'B')), mark('em', 'Italic', h('i', {}, 'I')),
      tool('Link', icon('link'), editLink, !!elementAt(caretRange().startContainer).closest('a[href]')),
      top ? turn('h2', 'h2', 'Heading', 'H') : null,
      top ? turn('ul', 'ul', 'Bulleted list', icon('list')) : null,
    ] : []),
    tool('Add a picture', icon('image'), chooseImage),
    tool('Block actions', icon('grip'), () => blockMenu(here())),
  ];
}
