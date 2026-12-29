// Copy, cut, and paste.
//
// What is copied goes along as Markdown, and what is pasted becomes Markdown first, so both follow the rules of a
// saved page. Then the blocks are put where the caret is: text joins the text around it, items join the list.

/** Goes along with the Markdown: whether the first and the last text are only a part of theirs, and spaces at the ends. */
const EDGES = 'text/x-redpen-edges';
const NO_EDGES = { start: false, end: false, before: '', after: '' };

const isList = (node) => /^[UO]L$/.test(node.tagName);
const isLine = (node) => /^(P|H[1-6])$/.test(node.tagName);

function onCopy(event) {
  let markdown;
  let html;
  let edges = NO_EDGES;
  if (picked) {
    markdown = blockMarkdown(picked);
    html = picked.outerHTML;
  } else {
    const range = caretRange();
    if (!range || range.collapsed || elementAt(range.commonAncestorContainer).closest('pre')) return;
    const box = selectedParts(range);
    const raw = range.toString().replace(HOLDERS, '');
    edges = {
      start: !caretAtEdge(range, elementAt(range.startContainer).closest(TEXT_BLOCKS) ?? root),
      end: !caretAtEdge(range, elementAt(range.endContainer).closest(TEXT_BLOCKS) ?? root, true),
      before: /^\s/.test(raw) ? ' ' : '',
      after: /\s$/.test(raw) ? ' ' : '',
    };
    markdown = regionMarkdown(box, '', '').trim();
    html = box.innerHTML;
  }
  event.preventDefault();
  event.clipboardData.setData('text/plain', markdown);
  event.clipboardData.setData('text/html', html);
  event.clipboardData.setData('text/x-redpen', markdown);
  event.clipboardData.setData(EDGES, JSON.stringify(edges));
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

/** While a selection is emptied as a part of something else, which is one step to undo. */
let clearing = false;

/** Empty the selection, as Backspace does. Returns whether there was one. */
function clearSelection() {
  const range = caretRange();
  if (!range || range.collapsed) return false;
  if (clearAcross(range)) return true;
  trimSelection();
  // Browsers do not join a line to one with a checkbox.
  const real = caretRange();
  for (const box of root.querySelectorAll('li input[type="checkbox"]')) if (!box.closest('[data-rp-md]') && real.comparePoint(box, 0) === 0 && !box.closest('li').contains(real.startContainer)) box.remove();
  clearing = true;
  const [line, end] = [real.startContainer, real.endContainer].map((node) => elementAt(node).closest(TEXT_BLOCKS));
  if (line && line === end && real.cloneContents().querySelector(THINGS)) {
    // Browsers can take the whole line along with a picture, or leave an empty link around the caret.
    clearing = false;
    real.deleteContents();
    dropMarks(line);
    const caret = page.createTextNode('');
    if (line.contains(real.startContainer)) real.insertNode(caret); else line.prepend(caret);
    if (!filled(line)) { dropBreaks(line); caret.after(page.createElement('br')); }
    const spot = [caret.parentNode, [...caret.parentNode.childNodes].indexOf(caret)];
    caret.remove();
    selection().collapse(...spot);
    tidy();
    return true;
  }
  try { page.execCommand('delete'); } finally { clearing = false; }
  // They do not join the items of two lists either.
  const joinable = (one) => one && one !== root && one.isConnected && (isLine(one) || one.tagName === 'LI');
  if (line !== end && joinable(line) && joinable(end) && filled(end) && !line.contains(end) && !end.contains(line)) keepCaret(() => {
    addToLine(line, takeText(end));
    const { below } = end.tagName === 'LI' ? itemParts(end) : { below: [] };
    if (below.length === 1 && isList(below[0])) end.replaceWith(...below[0].childNodes); else if (!below.length) prune(end, hostAround(end));
  });
  tidy();
  return true;
}

// ---- What other programs copy --------------------------------------------

/** Markdown for HTML copied from somewhere else. */
function markdownFromHtml(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  for (const junk of doc.querySelectorAll('script, style, meta, link, title, noscript, template')) junk.remove();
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

/** Take the paragraphs out of items, unless one of them has several. */
function tighten(lists) {
  for (const list of lists) {
    const lines = listItems(list).map((item) => [...item.children].filter((child) => child.tagName === 'P'));
    if (lines.every((ps) => ps.length <= 1)) for (const [p] of lines) p?.replaceWith(...p.childNodes);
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

/** Whether the HTML is colored code, which reads better as plain text. */
const isCodeHtml = (html) => /^\s*(<html[^>]*>|<body[^>]*>|<!--StartFragment-->|<meta[^>]*>|\s)*<(pre|span|div)[^>]*(vscode|monospace)/i.test(html);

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
  if (data.getData('text/x-redpen')) {
    const doc = new DOMParser().parseFromString(data.getData('text/html'), 'text/html');
    for (const block of doc.querySelectorAll(TEXT_BLOCKS)) block.append(' ');
    text = doc.body.textContent;
  }
  return text.replace(/\s+/g, ' ').trim();
}

async function onPaste(event) {
  const data = event.clipboardData;
  if (event.target.closest?.('[data-rp-field], [data-rp-text]')) {
    event.preventDefault();
    page.execCommand('insertText', false, lineFrom(data));
    return;
  }
  const files = [...data.files].filter((file) => file.type.startsWith('image/'));
  const own = data.getData('text/x-redpen');
  const html = data.getData('text/html');
  const plain = data.getData('text/plain').replace(/\r\n?/g, '\n');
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
    page.execCommand('insertText', false, plain);
    return changed();
  }
  if (range && !range.collapsed && /^https?:\/\/\S+$/.test(plain.trim())) return toggleMark('a', { href: plain.trim() });
  let edges = NO_EDGES;
  try { if (own) edges = { ...NO_EDGES, ...JSON.parse(data.getData(EDGES)) }; } catch { /* copied by an older version */ }
  const mode = editorMode(data);
  if (!own && mode && !/^(markdown|mdx|plaintext)$/.test(mode)) {
    const text = plain.replace(/\n$/, '');
    if (text.includes('\n')) return placeBlocks([newCode(/^[\w+#.-]+$/.test(mode) ? LANGUAGES[mode] ?? mode : '', text)], edges);
    return insertPlain(text);
  }
  const markdown = own || (html && !isCodeHtml(html) ? markdownFromHtml(html) : '') || (looksLikeMarkdown(plain) ? plain : '');
  if (!markdown) return insertPlain(plain);
  const body = await api('render', { markdown });
  return placeBlocks(buildBlocks(body.blocks), edges);
}

/** Insert text as it is, each line as a paragraph of its own. */
function insertPlain(text) {
  if (!text) return;
  const lines = text.replace(/\n$/, '').split('\n');
  placeBlocks(lines.map((line) => { const p = page.createElement('p'); p.append(line || page.createElement('br')); return p; }), NO_EDGES);
}

/** Put blocks in place of the selection, or at the caret. One step to undo. */
function placeBlocks(elements, edges) {
  if (!elements.length) return;
  clearSelection();
  const range = caretRange();
  if (!range) {
    // A picture or a component is selected.
    insertBlocks(elements, blockAt(picked) ?? undefined);
    return;
  }
  const line = elementAt(range.startContainer).closest(TEXT_BLOCKS);
  const inside = line && line !== root && root.contains(line) ? line : null;
  const caret = page.createTextNode('');
  if (elements.length === 1 && elements[0].tagName === 'P' && inside) {
    const nodes = [...(edges.before ? [' '] : []), ...elements[0].childNodes, ...(edges.after ? [' '] : [])];
    dropFiller(inside);
    const piece = page.createDocumentFragment();
    piece.append(...nodes, caret);
    (caretRange() ?? range).insertNode(piece);
  } else if (inside?.matches('td, th')) placeInCell(elements, inside, range, caret);
  else if (inside) placeInText(elements, inside, range, edges, caret);
  else placeBetween(elements, range);
  if (caret.isConnected) {
    const parent = caret.parentNode;
    const spot = page.createRange();
    spot.setStartBefore(caret);
    caret.remove();
    // Text in one piece: browsers lose spaces between pieces when typing goes on there.
    parent.normalize();
    if (!parent.childNodes.length) parent.append(page.createElement('br'));
    elementAt(parent).closest('[contenteditable="true"]')?.focus({ preventScroll: true });
    let { startContainer: at, startOffset: offset } = spot;
    const before = at.nodeType === 1 ? at.childNodes[offset - 1] : at;
    if (before?.nodeType === 3) {
      if (before !== at) [at, offset] = [before, before.length];
      // A space at the end of a line is not shown, and gets lost.
      if (offset === before.length && !before.nextSibling && before.data.endsWith(' ')) before.replaceData(offset - 1, 1, NBSP);
    }
    selection().collapse(at, offset);
  }
  settle();
  elementAt(caretRange()?.startContainer)?.scrollIntoView({ block: 'nearest' });
  changed();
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

const dropBreaks = (line) => { for (const gap of [...line.childNodes]) if (gap.nodeName === 'BR') gap.remove(); };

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
function dropMarks(line) {
  for (const mark of [...line.querySelectorAll('strong, b, em, i, a, code, del, s, mark, sub, sup')].reverse()) if (!mark.closest('[data-rp-md], pre') && !mark.textContent.replace(HOLDERS, '') && !hasThings(mark)) mark.remove();
}

/** Whether these nodes are more than line breaks and space. */
const hasOwn = (nodes) => holdsOwn(nodes.filter((node) => node.nodeName !== 'BR' && !(node.nodeType === 1 && isList(node))));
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
  if (elements[0].tagName === 'TABLE') {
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
const lineOf = (item) => [...item.children].findLast((child) => child.tagName === 'P') ?? item;

/** The line that a block ends with, or null when it is no text. */
function endOf(element) {
  if (isLine(element)) return element;
  if (element.tagName === 'BLOCKQUOTE') return blocksIn(element).length ? endOf(blocksIn(element).at(-1)) : null;
  if (!isList(element)) return null;
  const item = listItems(element).at(-1);
  if (!item) return null;
  const last = partsOf(item).at(-1);
  if (last && last.nodeType === 1 && isBlock(last) && last.tagName !== 'P') return endOf(last);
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
  const alone = nodes[at].tagName === 'P' && !hasOwn(nodes.slice(0, at));
  return { text: alone ? [...nodes[at].childNodes] : nodes.slice(0, at), below: nodes.slice(alone ? at + 1 : at).filter((node) => node.nodeType === 1) };
}

/** Take the text out of an item, without the space after its checkbox. */
function takeText(item) {
  const { text } = itemParts(item);
  if (checkboxOf(item) && text[0]?.nodeType === 3) text[0].data = text[0].data.trimStart();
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
  const [first] = listItems(more);
  const last = listItems(list).at(-1);
  if (first && last && isShell(first)) {
    const [inner] = itemParts(first).below;
    const same = [...last.children].at(-1);
    if (same?.tagName === inner.tagName) joinLists(same, inner); else last.append(inner);
    first.remove();
  }
  list.append(...more.childNodes);
  more.remove();
}

/** Put items after the one around a line, and the first text into it when it is open. Returns the item whose text moved. */
function joinItems(line, list, open) {
  let item = line.closest('li');
  const task = checkboxOf(item) && ![...list.querySelectorAll('li')].some(checkboxOf);
  if (task) for (const one of listItems(list)) one.prepend(checkbox(), ' ');
  if (!item.parentElement.querySelector(':scope > li > p')) tighten([list]);
  // From the list that the first text is in to the outermost one.
  const levels = [list];
  while (listItems(levels[0]).length && isShell(listItems(levels[0])[0])) levels.unshift(itemParts(listItems(levels[0])[0]).below[0]);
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

/** Put blocks where the caret is in a line of text. */
function placeInText(elements, line, range, edges, caret) {
  const item = line.closest('li');
  const inItem = item && root.contains(item);
  const quote = line.parentElement.closest('blockquote');
  const inQuote = quote && root.contains(quote);
  const paragraphs = elements.every((element) => element.tagName === 'P');
  let { start, end } = edges;
  let host = hostAround(line) ?? root;
  if (inItem && paragraphs && line !== item && item.querySelectorAll(':scope > p').length > 1) host = item;
  else if (inItem && paragraphs) {
    // Paragraphs are items there.
    const list = page.createElement('ul');
    for (const element of elements) { const made = page.createElement('li'); made.append(...element.childNodes); list.append(made); }
    elements = [list];
    start = end = true;
  }
  // A component needs lines of its own, and a quote that comes along goes on with this one.
  const leaves = elements.some((element) => element.dataset.rpName !== undefined || element.tagName === 'BLOCKQUOTE');
  if (inQuote && !leaves && !(inItem && item.contains(quote))) host = quote;

  const { rest, first: next } = splitBlock(line, range, host);
  let left = line;
  while (left.parentElement !== host) left = left.parentElement;
  left.after(...elements, rest);
  const last = elements.at(-1);
  let endLine = endOf(last);

  // The start.
  const [first] = elements;
  const opening = first.tagName === 'BLOCKQUOTE' && left.tagName === 'BLOCKQUOTE' ? blocksIn(first)[0] : first;
  let used = true;
  if (opening && isList(opening) && line.closest('li') && left.contains(line.closest('li'))) {
    if (joinItems(line, opening, start || !filled(line)) === (endLine?.closest('li') ?? 0)) endLine = line;
  } else if (opening && (opening.tagName === 'P' || start && isLine(opening)) && (filled(line) || line.tagName === 'LI')) {
    addToLine(line, [...opening.childNodes]);
    if (endLine === opening) endLine = line;
    opening.remove();
  } else used = filled(line) || line.tagName === 'LI' && partsOf(line).length > 0;
  if (opening !== first) { left.append(...first.childNodes); first.remove(); }
  if (!used) prune(line, host);

  // The end.
  const quoted = last.tagName === 'BLOCKQUOTE' && left.tagName === 'BLOCKQUOTE';
  const joins = endLine && (end || endLine.tagName === 'P' && (last === endLine || quoted || endLine === line));
  const closing = endLine ? blockIn(host, endLine) : last;
  if (joins || !filled(next)) {
    const text = next.tagName === 'LI' ? takeText(next) : [...next.childNodes];
    const below = next.tagName === 'LI' ? itemParts(next).below : [];
    if (joins) addToLine(endLine, [caret, ...text]);
    else text.forEach((node) => node.remove());
    const into = endLine?.closest('li');
    if (below.length && into && root.contains(into)) {
      for (const block of below) {
        const same = [...into.children].at(-1);
        if (isList(block) && same?.tagName === block.tagName) joinLists(same, block); else into.append(block);
      }
      prune(next, host);
    } else if (below.length) {
      if (below.length === 1 && isList(below[0])) next.replaceWith(...below[0].childNodes);
    } else prune(next, host);
  }
  const goesOn = (block, after) => block && after && block !== after && block.tagName === after.tagName && (isList(block) || block.tagName === 'BLOCKQUOTE');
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
  } else if (joins && end && goesOn(closing, closing.nextElementSibling)) follow(closing, closing.nextElementSibling);
  // A list right after the one that the text went into.
  if (left.isConnected && left !== closing && goesOn(left, left.nextElementSibling) && isList(left) && elements.includes(left.nextElementSibling)) follow(left, left.nextElementSibling);
  if (caret.isConnected) return;
  if (endLine) addToLine(endLine, [caret]); else enterBlock(last, true);
}

function blockIn(host, node) {
  while (node.parentElement && node.parentElement !== host) node = node.parentElement;
  return node;
}
