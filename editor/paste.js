// Copy, cut, and paste.
//
// What is copied goes along as Markdown, and what is pasted becomes Markdown first, so both follow the rules of a
// saved page. Then the blocks are put where the caret is: text joins the text around it, items join the list.

/** Goes along with the Markdown: whether the first and the last text are only a part of theirs, and spaces at the ends. */
const EDGES = 'text/x-redpen-edges';
const NO_EDGES = { start: false, end: false, before: '', after: '' };

// A component or raw HTML can be any element, and is none of these.
const isPlain = (node) => node.dataset?.rpMd === undefined && node.dataset?.rpOpen === undefined;
const isList = (node) => /^[UO]L$/.test(node.tagName) && isPlain(node);
const isLine = (node) => /^(P|H[1-6])$/.test(node.tagName) && isPlain(node);
const isText = (node) => node.tagName === 'P' && isPlain(node);
const isQuote = (node) => node.tagName === 'BLOCKQUOTE' && isPlain(node);

/** The words of some content without any formatting: a line for each text, and tabs between cells. */
function bareWords(box) {
  let out = '';
  let last = null;
  const walker = page.createTreeWalker(box, 5);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.nodeName === 'BR') out += '\n';
    if (node.nodeType !== 3) continue;
    const line = node.parentElement.closest(TEXT_BLOCKS);
    const text = node.data.replace(HOLDERS, '').replaceAll(NBSP, ' ');
    if (!text.trim() && (text.includes('\n') || !text)) continue;
    if (last && line !== last) out += line?.matches('td, th') && line.parentElement === last.parentElement ? '\t' : '\n';
    out += line?.tagName === 'PRE' ? text : text.replace(/\s+/g, ' ');
    last = line ?? last;
  }
  return out;
}

/** What the clipboard gets for a selection, or for the picked block. */
function copied(range) {
  const from = { ...NO_EDGES, page: app.doc?.path };
  if (picked) {
    const markdown = blockMarkdown(picked) + notesFor(picked);
    return { markdown, plain: markdown, words: bareWords(picked), html: picked.outerHTML.replaceAll(KEPT, ''), edges: from };
  }
  const box = selectedParts(range);
  const raw = plainSpaces(range.toString()).replace(HOLDERS, '');
  const top = elementAt(range.commonAncestorContainer);
  const first = elementAt(range.startContainer).closest('li');
  const edges = {
    ...from,
    // How many lists further in the first text is than the first item.
    depth: first && root.contains(first) ? levelOf(first) - levelOf(top.closest('li')) - (top.closest('li') && !isList(top) ? 0 : 1) : undefined,
    // Whether it began or ended in a component, and went on outside of it.
    leaves: hostAround(range.startContainer) !== root && !hostAround(range.startContainer).contains(range.endContainer),
    enters: hostAround(range.endContainer) !== root && !hostAround(range.endContainer).contains(range.startContainer),
    item: elementAt(range.commonAncestorContainer).tagName === 'LI',
    start: !caretAtEdge(range, elementAt(range.startContainer).closest(TEXT_BLOCKS) ?? root),
    end: !atEdge(range, elementAt(range.endContainer).closest(TEXT_BLOCKS) ?? root, true),
    before: /^[^\S\xa0]/.test(raw) ? ' ' : '',
    after: /[^\S\xa0]$/.test(raw) ? ' ' : '',
  };
  const markdown = regionMarkdown(box, '', '').trim() + notesFor(box);
  const words = bareWords(box);
  // The marks around a few words do harm in a terminal or a search field.
  const line = lineAt(range.startContainer);
  const plain = line && line === lineAt(range.endContainer) && words ? words : markdown;
  // Only the editor knows about its hard spaces.
  const walker = page.createTreeWalker(box, 4);
  while (walker.nextNode()) if (!walker.currentNode.parentElement.closest('pre')) walker.currentNode.data = plainSpaces(walker.currentNode.data);
  return { markdown, plain, words, html: box.innerHTML, edges };
}

/** The last copy from here. Some browsers leave out types that they do not know, and then its text and its HTML tell. */
let lastCopy = null;
let keepsTypes = false;

function putOn(data, copy) {
  lastCopy = copy;
  data.setData('text/plain', copy.plain);
  data.setData('text/html', copy.html);
  data.setData('text/x-redpen', copy.markdown);
  data.setData(EDGES, JSON.stringify(copy.edges));
}

const plainOf = (data) => data.getData('text/plain').replace(/\r\n?/g, '\n');

/** HTML without what the clipboard puts around it. */
const bareHtml = (html) => html.replace(/\r\n?/g, '\n').replace(/<!--(?:Start|End)Fragment-->|<\/?(?:html|head|body)\b[^>]*>|<meta\b[^>]*>/gi, '').trim();

/** What was copied from a page here, as Markdown and its edges, or null. */
function ownCopy(data, dropped = false) {
  const markdown = data.getData('text/x-redpen');
  if (markdown) {
    // A drag keeps them in every browser.
    if (!dropped) keepsTypes = true;
    let edges = {};
    try { edges = JSON.parse(data.getData(EDGES)); } catch { /* copied by an older version */ }
    return { markdown, edges: { ...NO_EDGES, ...edges } };
  }
  const same = !keepsTypes && lastCopy && lastCopy.plain === plainOf(data) && bareHtml(data.getData('text/html')) === bareHtml(lastCopy.html);
  return same ? lastCopy : null;
}

/** Whether a selection is text of the page that is copied as Markdown. Browsers copy code and titles well. */
const isCopied = (range) => range && !range.collapsed && !elementAt(range.commonAncestorContainer).closest('pre, [data-rp-text]');

function onCopy(event) {
  const range = caretRange();
  if (!picked && !isCopied(range)) return;
  event.preventDefault();
  putOn(event.clipboardData, copied(range));
  if (event.type === 'cut') {
    if (picked) removeBlock(picked);
    else if (clearSelection()) changed();
  }
}

/** A copy of what is selected, where items are in a list and cells in a table. */
function selectedParts(range) {
  const box = page.createElement('div');
  box.append(range.cloneContents());
  const top = elementAt(range.commonAncestorContainer);
  if (top === root || !root.contains(top)) return box;
  const wrap = (element) => { element.append(...box.childNodes); box.append(element); };
  // Words that were selected inside a link or bold text take that along.
  const line = lineAt(top);
  for (let mark = top; line && mark !== line; mark = mark.parentElement) if (mark.matches(TYPED_MARKS + ', a[href]')) wrap(mark.cloneNode());
  if (top.matches('table, thead, tbody, tfoot, tr')) {
    if (top.tagName === 'TR') wrap(page.createElement('tr'));
    const rows = box.querySelectorAll('tr');
    const first = elementAt(range.startContainer).closest('th, td');
    // A part of a row stays in its columns.
    if (rows.length > 1 && first) for (let i = first.cellIndex; i > 0; i -= 1) rows[0].prepend(page.createElement(first.tagName));
    wrap(page.createElement('table'));
    return box;
  }
  const item = top.closest('li');
  if (!isList(top) && !(item && root.contains(item) && [...box.children].some(isList))) return box;
  const list = isList(top) ? top : item.parentElement;
  if (list !== top) wrap(page.createElement('li'));
  const from = listItems(list).findIndex((one) => one.contains(range.startContainer));
  const first = listItems(list)[from];
  const copy = page.createElement(list.tagName);
  if (list.tagName === 'OL' && from >= 0) {
    const number = Number(list.getAttribute('start') ?? 1) + from;
    if (number !== 1) copy.setAttribute('start', number);
  }
  wrap(copy);
  // The box of a task is before its text, so it is not selected with it.
  if (first && checkboxOf(first) && caretAtEdge(range, first) && copy.firstElementChild && !checkboxOf(copy.firstElementChild)) copy.firstElementChild.prepend(checkboxOf(first).cloneNode(), ' ');
  return box;
}

// ---- What other programs copy --------------------------------------------

/** Markdown for HTML copied from somewhere else. */
function markdownFromHtml(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  for (const junk of doc.querySelectorAll('script, style, meta, link, title, noscript, template')) junk.remove();
  // Google Sheets puts its table in an element of its own.
  for (const wrap of [...doc.body.querySelectorAll('*')].reverse()) {
    if ((wrap.localName.includes('-') || /^(SPAN|FONT|CENTER)$/.test(wrap.tagName)) && !wrap.closest('pre') && [...wrap.children].some(isBlock)) wrap.replaceWith(...wrap.childNodes);
  }
  for (const pre of doc.querySelectorAll('pre')) plainCode(pre);
  // Safari and Word mark the spaces that they made hard.
  for (const space of doc.querySelectorAll('span.Apple-converted-space, span[style*="mso-spacerun"]')) space.replaceWith(' ');
  // Google Docs wraps everything in a bold tag that is not bold.
  for (const wrap of doc.querySelectorAll('b[style*="font-weight:normal"], b[style*="font-weight: normal"]')) wrap.replaceWith(...wrap.childNodes);
  wordLists(doc);
  for (const list of doc.querySelectorAll('ul > ul, ul > ol, ol > ul, ol > ol')) {
    // Google Docs puts a list inside next to the item that it belongs to.
    const item = list.previousElementSibling;
    if (item?.tagName === 'LI') item.append(list);
    else { const made = doc.createElement('li'); list.before(made); made.append(list); }
  }
  tighten(doc.querySelectorAll('ul, ol'));
  return regionMarkdown(doc.body, '', '', { paste: true }).trim();
}

/** The code of a web page as text. Its lines can be elements, and its colors are left out. */
function plainCode(pre) {
  const [, language] = /\blang(?:uage)?-([\w+#.-]+)/.exec([pre, ...pre.querySelectorAll('code')].map((node) => node.className).join(' ')) ?? [];
  for (const gap of pre.querySelectorAll('br')) gap.replaceWith('\n');
  for (const line of [...pre.querySelectorAll('div, p, li, tr')].reverse()) if (line.nextElementSibling && !line.textContent.endsWith('\n')) line.append('\n');
  pre.textContent = pre.textContent.replace(/\xa0/g, ' ');
  pre.dataset.rpInfo = language ?? '';
}

/** Take the paragraphs out of items, unless one of them has several. */
function tighten(lists) {
  for (const list of lists) {
    const lines = listItems(list).map((item) => [...item.children].filter(isText));
    if (!lines.every((ps) => ps.length <= 1)) continue;
    for (const [p] of lines) {
      if (!p) continue;
      // The space between tags would become one between words.
      for (const gap of [p.previousSibling, p.nextSibling]) if (gap?.nodeType === 3 && !gap.data.trim()) gap.remove();
      p.replaceWith(...p.childNodes);
    }
  }
}

/** Word writes a list as paragraphs, each with its level in the style and its marker as text. */
function wordLists(doc) {
  let lists = [];
  let last = null;
  for (const p of doc.querySelectorAll('p[style*="mso-list"]')) {
    const level = Number(/mso-list:[^;]*level(\d+)/i.exec(p.getAttribute('style'))?.[1] ?? 0);
    if (!level) continue;
    const mark = [...p.querySelectorAll('span[style*="mso-list"]')].find((span) => /mso-list:\s*ignore/i.test(span.getAttribute('style')));
    const marker = mark?.textContent.trim() ?? '';
    const tag = /^\(?[\da-z]{1,5}[.)]/i.test(marker) ? 'ol' : 'ul';
    mark?.remove();
    if (!last || p.previousElementSibling !== last) lists = [];
    lists.length = Math.min(lists.length, level);
    if (lists.at(-1) && lists.length === level && lists.at(-1).localName !== tag) lists.pop();
    while (lists.length < level) {
      const list = doc.createElement(tag);
      const number = parseInt(marker, 10);
      if (tag === 'ol' && number > 1) list.setAttribute('start', number);
      const outer = lists.at(-1);
      if (outer) (outer.lastElementChild ?? outer.appendChild(doc.createElement('li'))).append(list);
      else p.before(list);
      lists.push(list);
    }
    const item = doc.createElement('li');
    item.append(...p.childNodes);
    lists.at(-1).append(item);
    last = lists[0];
    p.remove();
  }
}

const looksLikeMarkdown = (text) => /(^|\n)(#{1,6} |[-*+] |\d+\. |> |`{3}|\|.*\|\s*\n\|?\s*:?-)/.test(text) || /\*\*[^*\n]+\*\*|\[[^\]\n]+\]\([^)\n]+\)/.test(text) || /\{\{<\s*[\w-]+/.test(text) || /\n\s*\n/.test(text.trim());

/** The first element of HTML that is colored code, which reads better as plain text, or null. */
const codeTag = (html) => /^\s*(?:<html[^>]*>|<body[^>]*>|<!--StartFragment-->|<meta[^>]*>|\s)*<(pre|span|div)[^>]*(?:vscode|monospace)/i.exec(html)?.[1].toLowerCase() ?? null;

/** Whether a text that was shown in a code font is more than words: some of its lines are indented. */
const isIndented = (text) => /\n[ \t]+\S/.test(text) && !/(^|\n)\s*([-*+]|\d+\.|>|#{1,6}) /.test(text);

/** Names that VS Code has for a language, where Markdown uses another one. */
const LANGUAGES = { shellscript: 'sh', javascriptreact: 'jsx', typescriptreact: 'tsx', javascript: 'js', typescript: 'ts', dockercompose: 'yaml', jsonc: 'json' };

/** What VS Code says about the language of a text it copied, or null. */
function editorMode(data) {
  try { return JSON.parse(data.getData('vscode-editor-data')).mode ?? null; } catch { return null; }
}

// ---- Paste ---------------------------------------------------------------

/** What is on the clipboard as one line without any formatting, for titles. */
function lineFrom(data) {
  let text = data.getData('text/plain');
  if (ownCopy(data)) {
    const doc = new DOMParser().parseFromString(data.getData('text/html'), 'text/html');
    for (const block of doc.querySelectorAll(TEXT_BLOCKS)) block.append(' ');
    text = doc.body.textContent;
  } else text = titleFromVault(text);
  return text.replace(/\s+/g, ' ').trim();
}

/** Whether Shift was held for the paste that comes next, which leaves all formatting behind. */
let onlyWords = false;
const onPasteKey = (event) => { onlyWords = event.shiftKey && (event.metaKey || event.ctrlKey) && (event.code === 'KeyV' || event.key.toLowerCase() === 'v'); };

async function onPaste(event) {
  const data = event.clipboardData;
  const bare = onlyWords;
  onlyWords = false;
  if (event.target.closest?.('[data-rp-field], [data-rp-text]')) {
    event.preventDefault();
    page.execCommand('insertText', false, lineFrom(data));
    return;
  }
  const files = [...data.files].filter((file) => file.type.startsWith('image/'));
  const { markdown: own = '', edges = NO_EDGES } = ownCopy(data) ?? {};
  const html = data.getData('text/html');
  const plain = plainOf(data);
  if (files.length && !own && !plain) {
    event.preventDefault();
    return canvas.onFiles(files);
  }
  const range = caretRange();
  const code = range && elementAt(range.startContainer).closest('pre');
  if (code && code.contains(range.endContainer)) return;
  event.preventDefault();
  if (code) {
    clearSelection();
    insertText(plain);
    return changed();
  }
  if (bare && plain) return insertPlain(lastCopy?.plain === plain ? lastCopy.words : plain);
  if (range && !range.collapsed && /^https?:\/\/\S+$/.test(plain.trim())) return toggleMark('a', { href: plain.trim() });
  const mode = editorMode(data);
  if (!own && mode && !/^(markdown|mdx|plaintext)$/.test(mode)) {
    const text = plain.replace(/\n$/, '');
    if (text.includes('\n')) return placeBlocks([newCode(/^[\w+#.-]+$/.test(mode) ? LANGUAGES[mode] ?? mode : '', text)], edges);
    return insertPlain(text);
  }
  // Several lines of a web page's code stay a block of code.
  const colored = codeTag(html) && !(codeTag(html) === 'pre' && plain.trimEnd().includes('\n'));
  if (!own && colored && isIndented(plain)) return placeBlocks([newCode('', plain.replace(/\n$/, ''))], edges);
  // The HTML of an app for notes has other things in place of its marks, and that of a page about them has the marks.
  const asTyped = !own && (html && !colored ? hidesMarks(html, plain) : isVault(plain));
  const markdown = own || (asTyped ? plain : (html && !colored ? markdownFromHtml(html) : '') || (looksLikeMarkdown(plain) ? plain : ''));
  if (!markdown) return insertPlain(plain);
  return placeMarkdown(markdown, edges, { from: own ? 'here' : markdown === plain ? 'typed' : 'html' });
}

const linesIn = () => [...root.querySelectorAll(TEXT_BLOCKS)];

/** A place on the page, which is found again when the page was drawn anew in the meantime. */
function caretPlace(range) {
  const ends = [[range.startContainer, range.startOffset], [range.endContainer, range.endOffset]].map(([node, offset]) => {
    const line = lineAt(node);
    if (!line) return null;
    const before = page.createRange();
    before.setStart(line, 0);
    before.setEnd(node, offset);
    return { at: linesIn().indexOf(line), text: line.textContent, offset: before.toString().length };
  });
  return { range: copyOf(range), ends };
}

/** The range of a place, or null when its text is gone. */
function findPlace({ range, ends }) {
  const nodes = [range.startContainer, range.endContainer];
  if (nodes.every((node, i) => root.contains(node) && Boolean(lineAt(node)) === Boolean(ends[i]))) return range;
  const lines = linesIn();
  const found = page.createRange();
  for (const [i, end] of ends.entries()) {
    const same = end ? lines.filter((line) => line.textContent === end.text) : [];
    const line = same.includes(lines[end?.at]) ? lines[end.at] : same.length === 1 ? same[0] : null;
    if (!line) return null;
    const walker = page.createTreeWalker(line, 4);
    let [node, offset, left] = [line, 0, end.offset];
    while (walker.nextNode()) {
      [node, offset] = [walker.currentNode, Math.min(left, walker.currentNode.length)];
      if (left <= node.length) break;
      left -= node.length;
    }
    if (i) found.setEnd(node, offset); else found.setStart(node, offset);
  }
  return found;
}

/** What is still on its way to the page, in the order in which it was pasted. */
const waiting = [];

/**
 * Put Markdown where the caret is now, or at a place, once the server has made blocks of it. Someone may have gone
 * on writing by then, and the caret stays with them. `taken` is the place that it was dragged from.
 */
async function placeMarkdown(markdown, edges, { taken = null, place = null, doc = app.doc, from: origin = 'here' } = {}) {
  // It belongs to the page where it was pasted, also when another one has the same text at that place.
  const here = () => !app.opening && app.mode === 'visual' && app.doc && doc && (app.doc === doc || app.doc.path === doc.path);
  if (!here()) {
    toast(['What you pasted was not added: it is for the page “', doc?.fields.title || doc?.path, '”. Open that to try again.'], { label: 'Try again', run: () => placeMarkdown(markdown, edges, { taken, place, doc, from: origin }) });
    return;
  }
  const range = caretRange();
  const turn = { place: place ?? (range && caretPlace(range)), picked };
  const before = waiting.at(-1)?.done;
  turn.done = new Promise((done) => { turn.end = done; });
  waiting.push(turn);
  try {
    let blocks;
    let ids;
    try { [{ blocks }, ids] = await Promise.all([rendered(markdown, { from: edges.page ?? '', path: doc?.path ?? '' }), origin === 'typed' ? headingsFor(markdown) : null]); } finally { await before; }
    if (!here()) {
      toast('What you pasted was not added: you left the page before it was ready.');
      return;
    }
    const there = turn.place && findPlace(turn.place);
    const from = taken && findPlace(taken);
    if (turn.place && !there || taken && !from || turn.picked && !turn.picked.isConnected) {
      toast('What you pasted was not added: its place is gone.', { label: 'Paste here', run: () => placeMarkdown(markdown, edges, { doc, from: origin }) });
      return;
    }
    const built = buildBlocks(blocks);
    const { elements: made, told } = origin === 'typed' ? fromVault(built, ids) : { elements: built, told: {} };
    const hides = origin !== 'here' && stillHides(made);
    const { elements, notes } = fitNotes(made);
    const live = caretRange();
    const now = live && copyOf(live);
    const sameStart = (other) => there && other && root.contains(other.startContainer) && !other.compareBoundaryPoints(Range.START_TO_START, there);
    const next = waiting.filter((other) => other !== turn && other.place && sameStart(findPlace(other.place)));
    const marker = page.createElement('span');
    if (there && !(sameStart(now) && !now.compareBoundaryPoints(Range.END_TO_END, there))) {
      if (now) {
        now.collapse(true);
        now.insertNode(marker);
      }
      if (picked) pick(null);
      elementAt(there.startContainer).closest('[contenteditable="true"]')?.focus({ preventScroll: true });
      selection().setBaseAndExtent(there.startContainer, there.startOffset, there.endContainer, there.endOffset);
    } else if (!there && turn.picked) pick(turn.picked);
    if (from) moveOut(from);
    putBlocks(elements, edges);
    if (notes.length) endNotes(notes);
    // A second paste at the same place goes after this one.
    const after = caretRange();
    if (after) for (const other of next) other.place = caretPlace(after);
    if (marker.isConnected) backTo(marker);
    changed();
    tellVault({ ...told, hides }, app.doc.path);
  } catch (error) {
    // Nothing was taken out yet, and the text is still there for another try.
    toast('Nothing was pasted. ' + error.message, { label: 'Try again', run: () => placeMarkdown(markdown, edges, { taken, place: turn.place, doc, from: origin }) });
  } finally {
    waiting.splice(waiting.indexOf(turn), 1);
    turn.end();
  }
}

/** Put the caret back where an element marks its place. */
function backTo(marker) {
  const caret = page.createTextNode('');
  const line = lineAt(marker);
  marker.replaceWith(caret);
  collapseTo(caret, line);
}

/** Take out what was dragged somewhere else. The caret stays at the place where it was dropped. */
function moveOut(taken) {
  const marker = page.createElement('span');
  caretRange().insertNode(marker);
  selection().setBaseAndExtent(taken.startContainer, taken.startOffset, taken.endContainer, taken.endOffset);
  clearSelection();
  if (marker.isConnected) backTo(marker);
}

/** Put text where the caret is in code. */
function insertText(text) {
  const range = caretRange();
  if (!range) return;
  const node = page.createTextNode(text);
  range.insertNode(node);
  selection().collapse(node, node.length);
}

/** Insert text as it is, each line as a paragraph of its own. */
function insertPlain(text) {
  if (!text) return;
  const lines = text.replace(/\n$/, '').replaceAll(NBSP, NBSP + KEPT).split('\n');
  if (text.includes('%%')) tellVault({ hides: true });
  placeBlocks(lines.map((line) => { const p = page.createElement('p'); p.append(line || page.createElement('br')); return p; }), NO_EDGES);
}

/** Put blocks in place of the selection, or at the caret. One step to undo. */
function placeBlocks(elements, edges) {
  if (!elements.length) return;
  putBlocks(elements, edges);
  changed();
}

/** A link in a link, or bold in bold, says nothing more, and browsers take a page with nested links apart. */
function unnest(line) {
  if (!line || line.tagName === 'PRE') return;
  for (const mark of ['a[href]', 'strong, b', 'em, i', 'code', 'del, s']) {
    for (const inner of [...line.querySelectorAll(mark)].reverse()) {
      if (line.contains(inner.parentElement.closest(mark)) && !inner.closest('[data-rp-md], [data-rp-chrome]')) inner.replaceWith(...inner.childNodes);
    }
  }
}

/** Typing goes on after a link that ends at the caret. */
function leaveLink() {
  const range = caretRange();
  const link = range?.collapsed && lineAt(range.startContainer) ? elementAt(range.startContainer).closest('a[href]') : null;
  if (!link || !root.contains(link) || !caretAtEdge(range, link, true)) return;
  const holder = page.createTextNode('\u{200b}');
  link.after(holder);
  selection().collapse(holder, 1);
}

function putBlocks(elements, edges) {
  if (!elements.length) return;
  // Plain words in place of all the words of a link go on being the link, and the same for bold and code.
  const plain = elements.length === 1 && isText(elements[0]) && !elements[0].firstElementChild;
  clearSelection(false, plain ? TYPED_MARKS + ', a[href]' : '');
  const range = caretRange();
  if (!range) {
    // A picture or a component is selected.
    insertBlocks(elements, blockAt(picked) ?? undefined);
    return;
  }
  const line = elementAt(range.startContainer).closest(TEXT_BLOCKS);
  const inside = line && line !== root && root.contains(line) ? line : null;
  const caret = page.createTextNode('');
  if (elements.length === 1 && isText(elements[0]) && inside) {
    const [left, right] = [textBefore(inside, range), textAfter(inside, range)];
    // In the formatting at that end, so that it can become one with the same formatting next to it.
    if (edges.before && !/\s$/.test(left)) spaceAt(elements[0], false);
    if (edges.after && !/^\s/.test(right)) spaceAt(elements[0], true);
    dropFiller(inside);
    const piece = page.createDocumentFragment();
    piece.append(...elements[0].childNodes, caret);
    const spot = caretRange() ?? range;
    const code = elementAt(spot.startContainer).closest('code');
    if (code && inside.contains(code) && piece.querySelector(THINGS + ', a[href]')) {
      // Code has only text in it, so it ends before a picture and goes on after it.
      const tail = page.createRange();
      tail.setStart(spot.startContainer, spot.startOffset);
      tail.setEndAfter(code);
      const rest = tail.extractContents();
      code.after(piece, rest);
      dropMarks(inside);
    } else spot.insertNode(piece);
  } else if (inside?.matches('td, th')) placeInCell(elements, inside, range, caret);
  else if (inside) placeAcross(elements, inside, range, edges, caret);
  else placeBetween(elements, range);
  if (caret.isConnected) {
    unnest(lineAt(caret));
    collapseTo(caret);
  }
  leaveLink();
  easeSpaces();
  settle();
  elementAt(caretRange()?.startContainer)?.scrollIntoView({ block: 'nearest' });
}

// ---- Drag ----------------------------------------------------------------

/** The selection that is being dragged. */
let dragged = null;

function onDragStart(event) {
  const range = caretRange();
  dragged = null;
  if (picked || !isCopied(range) || isOwnText(event)) return;
  putOn(event.dataTransfer, copied(range));
  dragged = copyOf(range);
}

/** Move what was dragged, as cutting and pasting it does. Text from elsewhere is left to the browser. */
function onDropText(event) {
  const taken = dragged;
  dragged = null;
  const at = page.caretPositionFromPoint?.(event.clientX, event.clientY) ?? page.caretRangeFromPoint?.(event.clientX, event.clientY);
  if (!taken || !at || isOwnText(event) || !root.contains(taken.startContainer)) return;
  const [node, offset] = at.offsetNode ? [at.offsetNode, at.offset] : [at.startContainer, at.startOffset];
  if (elementAt(node).closest('pre')) return;
  event.preventDefault();
  if (!root.contains(node) || elementAt(node).closest('[data-rp-md], [data-rp-chrome]') || taken.isPointInRange(node, offset)) return;
  const data = event.dataTransfer;
  const copies = event.altKey || event.ctrlKey;
  const own = ownCopy(data, true);
  if (!own) return;
  pick(null);
  elementAt(node).closest('[contenteditable="true"]')?.focus({ preventScroll: true });
  selection().collapse(node, offset);
  return placeMarkdown(own.markdown, own.edges, { taken: copies ? null : caretPlace(taken) });
}

/** Remove the line break that keeps an empty line open. */
function dropFiller(line) {
  const own = [...line.childNodes].filter((node) => !(node.nodeType === 1 && (isList(node) || node.tagName === 'INPUT')));
  if (own.some((node) => !isBare(node) || node.nodeType === 1 && node.matches(THINGS))) return;
  const gap = own.find((node) => node.nodeName === 'BR');
  if (!gap) return;
  const at = [...line.childNodes].indexOf(gap);
  gap.remove();
  selection().collapse(line, at);
}

const dropBreaks = (line) => { for (const node of [...line.childNodes]) if (node.nodeName === 'BR') node.remove(); else if (node.nodeType === 1 && node.matches(TYPED_MARKS + ', a[href]')) dropBreaks(node); };

/** The inline content of a line from the caret on, taken out of it. */
function takeRest(line, range) {
  const rest = page.createRange();
  rest.setStart(range.startContainer, range.startOffset);
  const block = [...line.childNodes].find((child) => isBlock(child) && rest.comparePoint(line, [...line.childNodes].indexOf(child)) >= 0);
  if (block) rest.setEndBefore(block); else rest.setEnd(line, line.childNodes.length);
  const box = page.createElement('div');
  box.append(rest.extractContents());
  while (box.lastChild?.nodeName === 'BR') box.lastChild.remove();
  dropMarks(box);
  dropMarks(line);
  return box;
}

/** Take out marks that are left around nothing. */
function dropMarks(line, keep = null) {
  for (const mark of [...line.querySelectorAll('strong, b, em, i, a, code, del, s, mark, sub, sup')].reverse()) if (!mark.closest('[data-rp-md], pre') && !mark.textContent.replace(HOLDERS, '') && !hasThings(mark)) { if (keep && mark.contains(keep)) mark.before(keep); mark.remove(); }
}

/** A node, or what formatting has inside, as an empty bold line is empty. */
const unmarked = (node) => node.nodeType === 1 && node.matches(TYPED_MARKS + ', a[href]') ? [...node.childNodes].flatMap(unmarked) : [node];

/** Whether these nodes are more than line breaks and space. */
const hasOwn = (nodes) => holdsOwn(nodes.flatMap(unmarked).filter((node) => node.nodeName !== 'BR' && !(node.nodeType === 1 && isList(node))));
const filled = (line) => hasOwn([...line.childNodes].filter((node) => !isBlock(node)));

/** Text in a cell is a single line. A table fills empty cells, and anything else goes below the table. */
function placeInCell(elements, cell, range, caret) {
  const table = cell.closest('table');
  if (elements.every(isLine)) {
    dropFiller(cell);
    const piece = page.createDocumentFragment();
    elements.forEach((element, i) => piece.append(...(i ? [' '] : []), ...element.childNodes));
    piece.append(caret);
    (caretRange() ?? range).insertNode(piece);
    return;
  }
  let rest = elements;
  if (elements[0].tagName === 'TABLE' && isPlain(elements[0])) {
    const pairs = [...elements[0].rows].flatMap((row, y) => [...row.cells].map((from, x) => [from, table.rows[cell.parentElement.rowIndex + y]?.cells[cell.cellIndex + x]]));
    if (pairs.every(([from, to]) => isBare(from) || to && isBare(to))) {
      let last = cell;
      for (const [from, to] of pairs) if (!isBare(from)) { to.replaceChildren(...from.childNodes); last = to; }
      last.append(caret);
      rest = elements.slice(1);
    }
  }
  if (!rest.length) return;
  caret.remove();
  table.after(...rest);
  enterBlock(rest.at(-1), true);
}

function placeBetween(elements, { startContainer: parent, startOffset: at }) {
  if (parent.nodeType === 1 && parent.childNodes[at]) parent.childNodes[at].before(...elements);
  else (parent.nodeType === 1 ? parent : parent.parentElement).append(...elements);
  enterBlock(elements.at(-1), true);
}

// The page is cut in two at the caret, the blocks go between the halves, and the ends join. A text that was copied
// from its middle on is open there, and so joins the text before it, and the same for the end.

/** What is in an item or a list, without the space between tags. */
const partsOf = (element) => [...element.childNodes].filter((node) => node.nodeType === 1 ? node.tagName !== 'INPUT' : node.data?.trim());

/** What holds the text of an item: its last paragraph, or the item itself. */
const lineOf = (item) => [...item.children].findLast(isText) ?? item;

/** The line that a block ends with, or null when it is no text. */
function endOf(element) {
  if (isLine(element)) return element;
  if (isQuote(element)) return blocksIn(element).length ? endOf(blocksIn(element).at(-1)) : null;
  if (!isList(element)) return null;
  const item = listItems(element).at(-1);
  if (!item) return null;
  const last = partsOf(item).at(-1);
  if (last && last.nodeType === 1 && isBlock(last) && !isText(last)) return endOf(last);
  return lineOf(item);
}

/** Add inline content to a line, above any list inside. */
function addToLine(line, nodes) {
  const inner = line.tagName === 'LI' && [...line.childNodes].find(isBlock);
  if (inner) inner.before(...nodes); else line.append(...nodes);
}

/** An item as its text and the blocks below it. */
function itemParts(item) {
  const nodes = [...item.childNodes].filter((node) => node.nodeName !== 'INPUT');
  const at = nodes.findIndex((node) => isBlock(node));
  if (at < 0) return { text: nodes, below: [] };
  const alone = isText(nodes[at]) && !hasOwn(nodes.slice(0, at));
  return { text: alone ? [...nodes[at].childNodes] : nodes.slice(0, at), below: nodes.slice(alone ? at + 1 : at).filter((node) => node.nodeType === 1) };
}

/** Take the text out of an item, without the space after its checkbox. */
function takeText(item) {
  const { text } = itemParts(item);
  if (checkboxOf(item) && text[0]?.nodeType === 3) text[0].data = cutLead(text[0].data);
  return text;
}

/** Whether an item is only there for the list inside it. */
const isShell = (item) => { const { text, below } = itemParts(item); return !hasOwn(text) && below.length === 1 && isList(below[0]); };

/** Remove an element, and what is empty without it. */
function prune(element, end) {
  const parent = element.parentElement;
  element.remove();
  if (parent !== end && !partsOf(parent).length) prune(parent, end);
}

/** Cut the block of a line in two at the caret. Returns the second half, whose first line has the rest of the text. */
function splitBlock(line, range, host) {
  let rest = page.createElement(line.tagName);
  const box = takeRest(line, range);
  rest.append(...box.childNodes);
  const first = rest;
  if (line.tagName === 'LI') rest.append(...itemParts(line).below);
  if (line.tagName === 'LI' && checkboxOf(line)) rest.prepend(checkbox(), ' ');
  for (let node = line; node.parentElement !== host; node = node.parentElement) {
    const parent = node.parentElement;
    const half = parent.cloneNode(false);
    half.append(rest);
    while (node.nextSibling) half.append(node.nextSibling);
    if (parent.tagName === 'LI' && checkboxOf(parent)) half.prepend(checkbox(), ' ');
    rest = half;
  }
  return { rest, first };
}

/** Add the items of a list to the end of another one. An item that only holds a list goes on in the list inside. */
function joinLists(list, more) {
  if (list === more) return;
  const [first] = listItems(more);
  const last = listItems(list).at(-1);
  if (first && last && cutOpen.has(first)) {
    // Its text went elsewhere, and what was below that belongs to the item before.
    for (const block of itemParts(first).below) {
      const same = [...last.children].at(-1);
      if (isList(block) && same?.tagName === block.tagName) joinLists(same, block); else last.append(block);
    }
    first.remove();
  }
  if (first?.isConnected && last && isShell(first)) {
    const [inner] = itemParts(first).below;
    const same = [...last.children].at(-1);
    if (same?.tagName === inner.tagName) joinLists(same, inner); else last.append(inner);
    first.remove();
  }
  list.append(...more.childNodes);
  more.remove();
}

/** Put items after the one around a line, and the first text into it when it is open. Returns the item whose text moved. */
function joinItems(line, list, open, depth = Infinity) {
  let item = line.closest('li');
  const task = checkboxOf(item) && ![...list.querySelectorAll('li')].some(checkboxOf);
  if (task) for (const one of listItems(list)) one.prepend(checkbox(), ' ');
  if (!item.parentElement.querySelector(':scope > li > p')) tighten([list]);
  // From the list that the first text is in to the outermost one.
  const levels = [list];
  while (levels.length <= depth && listItems(levels[0]).length && isShell(listItems(levels[0])[0])) levels.unshift(itemParts(listItems(levels[0])[0]).below[0]);
  let moved = null;
  if (open) {
    moved = listItems(levels[0])[0];
    const { below } = itemParts(moved);
    const text = takeText(moved);
    if (!filled(line)) {
      dropBreaks(line);
      if (checkboxOf(moved) && !checkboxOf(item)) item.prepend(checkboxOf(moved), ' ');
    }
    addToLine(line, text);
    item.append(...below);
  }
  levels.forEach((level, i) => {
    const items = listItems(level).slice(i || open ? 1 : 0);
    if (i) item = item.parentElement.closest('li') && root.contains(item.parentElement.closest('li')) ? item.parentElement.closest('li') : item;
    for (const one of items) { item.after(one); item = one; }
  });
  list.remove();
  return moved;
}

/**
 * Text that was copied from inside a component to a place outside of it, or the other way, goes on in the same
 * component instead of putting another one in it or next to it.
 */
function placeAcross(elements, line, range, edges, caret) {
  const box = hostAround(line) === root ? null : hostAround(line).closest('[data-rp-open]');
  const [first, ...more] = elements;
  const inner = edges.leaves && box && first.dataset.rpOpen === box.dataset.rpOpen ? blocksIn(hostOf(first)) : [];
  if (inner.length) {
    placeInText(inner, line, range, { ...edges, end: false, after: '' }, caret);
    if (!more.length) return;
    const next = sibling(box, 1);
    box.after(...more);
    const end = endOf(more.at(-1));
    if (!end) return;
    if (edges.after) spaceAt(more.at(-1), true);
    addToLine(end, [caret]);
    const after = next && !takesNoText(next) && !isCode(next) ? startOf(next) : null;
    if (edges.end && after && !end.matches('td, th, pre')) joinLines(end, after);
    return;
  }
  placeInText(elements, line, range, edges, caret);
  const last = elements.at(-1);
  const next = last.isConnected && edges.enters ? sibling(last, 1) : null;
  if (!next || last.dataset.rpOpen === undefined || next.dataset.rpOpen !== last.dataset.rpOpen) return;
  const [end, after] = [endOf(blocksIn(hostOf(last)).at(-1)), startOf(blocksIn(hostOf(next))[0])];
  if (edges.after && edges.end) spaceAt(last, true);
  // Below its title.
  const top = blocksIn(hostOf(next))[0];
  if (top) top.before(...blocksIn(hostOf(last))); else hostOf(next).append(...blocksIn(hostOf(last)));
  last.remove();
  if (!end) return;
  addToLine(end, [caret]);
  if (edges.end && after && !end.matches('td, th, pre') && !after.matches('td, th, pre')) joinLines(end, after);
  else if (!edges.end && isList(blockIn(hostOf(next), end))) growBack(blockIn(hostOf(next), end));
}

/** The items that a cut emptied at the start of the next list become one with the last items of this one, at each level. */
function growBack(list) {
  const next = list.nextElementSibling;
  if (!next || !isList(next) || next.tagName !== list.tagName) return;
  const [item, emptied] = [listItems(list).at(-1), listItems(next)[0]];
  if (!item || !emptied || hasOwn(itemParts(emptied).text)) return;
  const inner = [...item.children].at(-1);
  item.append(...itemParts(emptied).below);
  emptied.remove();
  if (inner && isList(inner)) growBack(inner);
  if (listItems(next).length) joinLists(list, next); else next.remove();
}

/** Put blocks where the caret is in a line of text. */
function placeInText(elements, line, range, edges, caret) {
  const item = line.closest('li');
  const inItem = item && root.contains(item);
  const quote = line.parentElement.closest('blockquote');
  const inQuote = quote && root.contains(quote);
  const paragraphs = elements.every(isText);
  let { start, end } = edges;
  let host = hostAround(line) ?? root;
  if (inItem && paragraphs && line !== item && (edges.item || item.querySelectorAll(':scope > p').length > 1)) host = item;
  else if (inItem && paragraphs) {
    // Paragraphs are items there.
    const list = page.createElement('ul');
    for (const element of elements) { const made = page.createElement('li'); made.append(...element.childNodes); list.append(made); }
    elements = [list];
    start = end = true;
  }
  // A component needs lines of its own, and a quote that comes along goes on with this one.
  const leaves = elements.some((element) => !isPlain(element) || element.tagName === 'BLOCKQUOTE');
  if (inQuote && !leaves && !(inItem && item.contains(quote))) host = quote;

  // Spaces at the ends of what was copied, where words are next to them.
  if (edges.before && /\S$/.test(textBefore(line, range))) spaceAt(elements[0], false);
  if (edges.after && /^\S/.test(textAfter(line, range))) spaceAt(elements.at(-1), true);

  const level = levelOf(item);
  const { rest, first: next } = splitBlock(line, range, host);
  let left = line;
  while (left.parentElement !== host) left = left.parentElement;
  left.after(...elements, rest);
  const last = elements.at(-1);
  let endLine = endOf(last);

  // The start.
  const [first] = elements;
  const opening = isQuote(first) && left.tagName === 'BLOCKQUOTE' ? blocksIn(first)[0] : first;
  let used = true;
  if (opening && isList(opening) && line.closest('li') && left.contains(line.closest('li'))) {
    const endItem = endLine?.closest('li');
    if (joinItems(line, opening, start || !filled(line), edges.depth) === (endItem ?? 0)) endLine = line;
    // The paragraphs of the items are gone when the list has none.
    else if (endLine && !endLine.isConnected) endLine = endItem;
  } else if (opening && (isText(opening) || start && isLine(opening)) && (filled(line) || line.tagName === 'LI')) {
    addToLine(line, [...opening.childNodes]);
    if (endLine === opening) endLine = line;
    opening.remove();
  } else used = filled(line) || line.tagName === 'LI' && partsOf(line).length > 0;
  if (opening !== first) { left.append(...first.childNodes); first.remove(); }
  if (!used) prune(line, host);

  // The end.
  const quoted = isQuote(last) && left.tagName === 'BLOCKQUOTE';
  const joins = endLine && (end || isText(endLine) && (last === endLine || quoted || endLine === line));
  const closing = endLine ? blockIn(host, endLine) : last;
  if (joins || !filled(next)) {
    const text = next.tagName === 'LI' ? takeText(next) : [...next.childNodes];
    let into = endLine?.closest('li');
    if (!into || !root.contains(into)) into = null;
    const below = next.tagName === 'LI' ? itemParts(next).below : into && next.closest('li') !== into ? blocksAfter(next) : [];
    // What was below the text stays at its level, also when the text now ends in an item further in.
    while (into && level && levelOf(into) > level) into = into.parentElement.closest('li');
    // An empty line is kept open by a break.
    if (joins && !filled(endLine)) dropBreaks(endLine);
    if (joins) addToLine(endLine, [caret, ...text]);
    else text.forEach((node) => node.remove());
    if (below.length && into) {
      for (const block of below) {
        const same = [...into.children].at(-1);
        if (isList(block) && same?.tagName === block.tagName) joinLists(same, block); else into.append(block);
      }
      prune(next, host);
    } else if (below.length) {
      if (below.length === 1 && isList(below[0])) next.replaceWith(...below[0].childNodes);
    } else prune(next, host);
  }
  const goesOn = (block, after) => block && after && block !== after && block.tagName === after.tagName && (isList(block) && isList(after) || isQuote(block) && isQuote(after));
  const follow = (block, after) => { if (isList(block)) joinLists(block, after); else { block.append(...after.childNodes); after.remove(); } };
  if (rest.isConnected) {
    if (goesOn(closing, rest) && (isList(rest) || joins || closing === left)) follow(closing, rest);
    else if (isList(rest) && isList(left)) {
      if (rest.tagName === 'OL') {
        const number = Number(left.getAttribute('start') ?? 1) + (left.isConnected ? listItems(left).length : 0);
        if (number === 1) rest.removeAttribute('start'); else rest.setAttribute('start', number);
      }
      cutFrom.set(rest, left);
    }
  } else if ((isList(closing) || joins && end) && goesOn(closing, closing.nextElementSibling)) follow(closing, closing.nextElementSibling);
  // A list right after the one that the text went into.
  if (left.isConnected && left !== closing && goesOn(left, left.nextElementSibling) && isList(left) && elements.includes(left.nextElementSibling)) follow(left, left.nextElementSibling);
  if (madeLines.has(line) && line.isConnected && [...line.parentElement.children].filter(isText).length === 1) line.replaceWith(...line.childNodes);
  if (caret.isConnected) return;
  if (endLine) addToLine(endLine, [caret]); else enterBlock(last, true);
}

/** How deep in lists an item is. */
function levelOf(item) {
  let level = 0;
  for (let at = item; at && root.contains(at); at = at.parentElement.closest('li')) level += 1;
  return level;
}

/** Add a space to the first or the last words of a block. */
function spaceAt(element, atEnd) {
  if (element.dataset.rpOpen !== undefined) { spaceAt(blocksIn(hostOf(element)).at(atEnd ? -1 : 0), atEnd); return; }
  const line = isLine(element) ? element : takesNoText(element) || isCode(element) ? null : atEnd ? endOf(element) : startOf(element);
  if (!line || line.matches('pre')) return;
  const texts = piecesOf(line);
  const text = texts.at(atEnd ? -1 : 0);
  if (text?.nodeType !== 3) { if (text) line[atEnd ? 'append' : 'prepend'](' '); return; }
  text.data = atEnd ? text.data.trimEnd() + ' ' : ' ' + cutLead(text.data);
}

/** What comes after the first paragraph of an item. */
function blocksAfter(line) {
  const item = line.parentElement;
  if (item?.tagName !== 'LI' || !isText(line)) return [];
  return [...item.children].slice([...item.children].indexOf(line) + 1);
}

function blockIn(host, node) {
  while (node.parentElement && node.parentElement !== host) node = node.parentElement;
  return node;
}
