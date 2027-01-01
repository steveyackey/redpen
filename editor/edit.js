// What typing and deleting do where browsers do not agree: over a selection, at the edge of a text, and next to
// what takes no text. The rest is left to them.
//
// A caret belongs into a line, which is a paragraph, a heading, an item, a cell, or code. Nothing here depends on
// which browser it is.

/** The title of the page and the texts of components are lines of their own, which browsers handle well. */
const isOwnText = (event) => Boolean(event.target.closest?.('[data-rp-field], [data-rp-text]'));

/** The line that a node is in, or null. */
function lineAt(node) {
  const line = elementAt(node)?.closest(TEXT_BLOCKS);
  return line && line !== root && root.contains(line) && !line.closest('[data-rp-chrome], [data-rp-md]') ? line : null;
}

/** The first line of a block. */
function startOf(element) {
  if (isLine(element)) return element;
  if (isQuote(element)) return blocksIn(element).length ? startOf(blocksIn(element)[0]) : null;
  const [item] = isList(element) ? listItems(element) : [element];
  if (!item) return null;
  const [first] = partsOf(item);
  return first && first.nodeType === 1 && isBlock(first) ? startOf(first) : item;
}

/** Whether the caret is at an edge of its line. A list inside an item is below its line. */
function atEdge(range, line, end) {
  if (line.tagName === 'PRE') {
    // Empty lines and spaces are text of the code, apart from its last line end.
    const rest = page.createRange();
    rest.selectNodeContents(line);
    if (end) rest.setStart(range.endContainer, range.endOffset); else rest.setEnd(range.startContainer, range.startOffset);
    const text = rest.toString().replace(HOLDERS, '');
    return !text || Boolean(end) && text === '\n';
  }
  if (!end || line.tagName !== 'LI') return caretAtEdge(range, line, end);
  const probe = page.createRange();
  probe.setStart(range.endContainer, range.endOffset);
  const inner = [...line.childNodes].find(isBlock);
  if (inner) { if (probe.comparePoint(inner, 0) < 0) return true; probe.setEndBefore(inner); } else probe.setEnd(line, line.childNodes.length);
  const piece = probe.cloneContents();
  return !piece.textContent.replace(HOLDERS, '').trim() && !piece.querySelector('img, rp-inline');
}

// ---- Where the caret can be ----------------------------------------------

/**
 * Browsers can put the caret where nothing can be written: in a list instead of its item, or in a component in the
 * middle of a text. Move it to the closest place for text. Returns the new range, or null when it was fine.
 */
function repairCaret() {
  const range = caretRange();
  if (!range?.collapsed) return null;
  const { startContainer: node, startOffset: at } = range;
  const locked = elementAt(node).closest('rp-inline');
  const put = (where) => {
    const holder = page.createTextNode('\u{200b}');
    where(holder);
    elementAt(holder).closest('[contenteditable="true"]')?.focus({ preventScroll: true });
    selection().collapse(holder, 1);
    return caretRange();
  };
  if (locked && root.contains(locked)) {
    const probe = page.createRange();
    probe.selectNodeContents(locked);
    probe.setEnd(node, at);
    // At its start, unless there is something of it before the caret.
    const ahead = !locked.previousSibling && (node === locked ? at === 0 : !probe.toString().trim() && locked.nextSibling);
    return put((holder) => { if (ahead) locked.before(holder); else locked.after(holder); });
  }
  if (node.nodeType === 1 && lineAt(node)) {
    // Right next to one, without a text to write in.
    const [before, after] = [node.childNodes[at - 1], node.childNodes[at]];
    if (before?.nodeName === 'RP-INLINE' && after?.nodeType !== 3) return put((holder) => before.after(holder));
    if (after?.nodeName === 'RP-INLINE' && before?.nodeType !== 3) return put((holder) => (!before && node !== lineAt(node) ? node : after).before(holder));
    return null;
  }
  if (lineAt(node) || node.nodeType !== 1) return null;
  const near = node.childNodes[at] ?? node.childNodes[at - 1];
  const inside = near?.nodeType === 1 && near.closest('table, tr, ul, ol, li, blockquote') ? near : node.closest('ul, ol, blockquote, table');
  if (!inside || !root.contains(inside)) return null;
  const line = inside.matches(TEXT_BLOCKS) ? inside : inside.querySelector(TEXT_BLOCKS);
  if (!line) return null;
  placeCaret(line, near !== node.childNodes[at]);
  return caretRange();
}

/** An empty line without a line break has no place for the caret in some browsers. */
function openLines(element) {
  for (const line of [element, ...element.querySelectorAll(TEXT_BLOCKS)]) {
    if (!line.matches('p, li, td, th, h1, h2, h3, h4, h5, h6') || line.closest('[data-rp-md], [data-rp-chrome]') || !isBare(line) || line.querySelector('br, p, ul, ol, pre')) continue;
    line.append(page.createElement('br'));
  }
}

// ---- Emptying a selection -------------------------------------------------

/** The component whose text a node is in, or the page. */
const hostAround = (node) => elementAt(node).closest('[data-rp-host]') ?? root;

/** Whether what is left at both ends of a selection stays where it is: cells, code, and components never join others. */
function staysInParts(range) {
  if (range.collapsed || !root.contains(range.endContainer)) return false;
  if (hostAround(range.startContainer) !== hostAround(range.endContainer)) return true;
  const [first, last] = [lineAt(range.startContainer), lineAt(range.endContainer)];
  return first !== last && [first, last].some((line) => line?.matches('td, th, pre'));
}

/** Whether all of a table or of code is selected, along with something else. */
function allOf(block, range) {
  if (block.tagName !== 'TABLE' && !isCode(block) || block.contains(range.startContainer) && block.contains(range.endContainer)) return false;
  return !block.contains(range.startContainer) ? !block.contains(range.endContainer) || caretAtEdge(range, block, true) : caretAtEdge(range, block);
}

/** Empty every part of the page that is selected, and leave the parts. */
function clearParts(range) {
  const whole = page.createRange();
  const clear = (parent) => {
    for (const block of blocksIn(parent)) {
      if (!range.intersectsNode(block)) continue;
      whole.selectNode(block);
      const inside = range.compareBoundaryPoints(Range.START_TO_START, whole) <= 0 && range.compareBoundaryPoints(Range.END_TO_END, whole) >= 0;
      if (inside || allOf(block, range)) { block.remove(); continue; }
      if (block.dataset.rpPending !== undefined) { block.remove(); continue; }
      if (block.dataset.rpOpen !== undefined) { clear(hostOf(block)); continue; }
      if (block.dataset.rpMd !== undefined) continue;
      for (const part of block.tagName === 'TABLE' ? block.querySelectorAll('th, td') : [isCode(block) ? codeOf(block) : block]) {
        if (!range.intersectsNode(part)) continue;
        whole.selectNodeContents(part);
        if (range.compareBoundaryPoints(Range.START_TO_START, whole) > 0) whole.setStart(range.startContainer, range.startOffset);
        if (range.compareBoundaryPoints(Range.END_TO_END, whole) < 0) whole.setEnd(range.endContainer, range.endOffset);
        whole.deleteContents();
        if (!part.textContent && !hasThings(part) && !part.querySelector('br')) part.append(page.createElement('br'));
      }
    }
  };
  clear(root);
}

/** While a selection is emptied as a part of something else, which is one step to undo. */
let clearing = false;

/** Formatting that typing goes on in when its text is typed over. */
const TYPED_MARKS = 'strong, b, em, i, code, del, s';

/**
 * When the whole text of some formatting is selected, a browser may put the ends of the selection outside of it.
 * Returns the formatting around all of the selected text, with the range moved inside it, or null.
 */
function markAround(range, line, marks) {
  if (!marks || range.cloneContents().querySelector(THINGS)) return null;
  const walker = page.createTreeWalker(line, 4);
  const texts = [];
  while (walker.nextNode()) if (range.intersectsNode(walker.currentNode)) texts.push(walker.currentNode);
  const from = (node) => node === range.startContainer ? range.startOffset : 0;
  const to = (node) => node === range.endContainer ? range.endOffset : node.length;
  const chosen = texts.filter((node) => to(node) > from(node));
  if (!chosen.length) return null;
  const [first, last] = [chosen[0], chosen.at(-1)];
  const inner = page.createRange();
  inner.setStart(first, from(first));
  inner.setEnd(last, to(last));
  const mark = elementAt(inner.commonAncestorContainer).closest(marks);
  if (!mark || !line.contains(mark) || mark === line) return null;
  range.setStart(inner.startContainer, inner.startOffset);
  range.setEnd(inner.endContainer, inner.endOffset);
  return mark;
}

/** The first text in a line that a selection takes a part of. */
function firstText(range, line) {
  const walker = page.createTreeWalker(line, 4);
  while (walker.nextNode()) {
    const text = walker.currentNode;
    const to = text === range.endContainer ? range.endOffset : text.length;
    if (range.intersectsNode(text) && to > (text === range.startContainer ? range.startOffset : 0)) return text;
  }
  return null;
}

/**
 * The bold or italic text that a selection takes from its start on, and goes on after. What is typed over it is
 * formatted like its first letter. Code does not go on that way.
 */
function leadMarks(range, line) {
  const walker = page.createTreeWalker(line, 4);
  while (walker.nextNode()) {
    const text = walker.currentNode;
    if (!range.intersectsNode(text) || text === range.startContainer && range.startOffset === text.length) continue;
    if (text === range.startContainer && range.startOffset || text.parentElement.closest('code')) return null;
    let [outer, copy, inner] = [null, null, null];
    for (let mark = text.parentElement; mark !== line && mark.matches('strong, b, em, i, del, s'); mark = mark.parentElement) {
      const made = mark.cloneNode();
      if (copy) made.append(copy); else inner = made;
      [outer, copy] = [mark, made];
    }
    return outer && caretAtEdge({ startContainer: text, startOffset: 0 }, outer) && !outer.contains(range.endContainer) ? { outer, copy, inner } : null;
  }
  return null;
}

/**
 * Empty the selection. The first line keeps its kind and gets what is left of the last one. With `writing`, the
 * items below the last one move up, which is not wanted when something is put there next. When all the text of one
 * of these `marks` was selected, what is written next stays in it. Returns whether there was a selection.
 */
function clearSelection(writing = false, marks = writing ? TYPED_MARKS : '', typing = false) {
  const range = caretRange();
  if (!range || range.collapsed) return false;
  trimSelection();
  const real = copyOf(caretRange());
  const first = lineAt(real.startContainer);
  const last = lineAt(real.endContainer);
  if (first && first === last && first.tagName === 'PRE') {
    // After a double click, Chrome and Safari would take the space or the line end next to the word along.
    selection().removeAllRanges();
    selection().addRange(real);
    clearing = true;
    try { page.execCommand('delete'); } finally { clearing = false; }
    return true;
  }
  const parts = staysInParts(real);
  if (first && first !== last) keepBreak(real);
  const mark = first && first === last ? markAround(real, first, marks) : null;
  const lead = typing && !mark && !parts && first ? leadMarks(real, first) : null;
  // Between two bold words, what takes the place of plain ones is plain.
  const between = writing && !mark && !lead && first && first === last && !firstText(real, first)?.parentElement.closest(TYPED_MARKS + ', a[href]');
  const spot = page.createRange();
  spot.setStart(real.startContainer, real.startOffset);
  if (parts) clearParts(real); else real.deleteContents();
  settle();
  if (!first?.isConnected) {
    // It began before the first text, or with a component.
    if (last?.isConnected) placeCaret(last);
    else {
      const { startContainer: parent, startOffset: at } = spot;
      const near = parent.nodeType === 1 && parent.isConnected ? parent.childNodes[at] : null;
      if (near?.nodeType === 1 && (parent === root || parent.dataset.rpHost !== undefined) && isEmpty(near)) placeCaret(near);
      else { const line = emptyParagraph(); if (near && parent !== root.parentElement) near.before(line); else root.append(line); placeCaret(line); }
    }
    tidy();
    return true;
  }
  const caret = page.createTextNode('');
  let line = first;
  if (lead && first.contains(spot.startContainer)) {
    if (lead.outer.isConnected) { spot.setStartBefore(lead.outer); lead.outer.remove(); }
    lead.inner.append(caret);
    spot.insertNode(lead.copy);
  } else if (first.contains(spot.startContainer)) spot.insertNode(caret); else addToLine(first, [caret]);
  if (!parts && last && last !== first && last.isConnected) line = joinLines(first, last, !writing);
  const beside = (side) => { let node = caret[side]; while (node?.nodeType === 3 && !node.data) node = node[side]; return node; };
  const [one, two] = [beside('previousSibling'), beside('nextSibling')];
  const apart = between && one?.nodeType === 1 && one.matches(TYPED_MARKS) && two?.nodeName === one.nodeName;
  // At the start of a mark, Chrome and Safari write before it. With something in front of the caret, they write in it.
  const inMark = mark?.isConnected && mark.contains(caret) && caretAtEdge({ startContainer: caret, startOffset: 0 }, mark);
  if (apart || lead?.copy.contains(caret) || inMark) caret.data = '\u{200b}';
  else {
    dropMarks(line, caret);
    keepLastLine(line, caret, first === last);
  }
  collapseTo(caret, line);
  tidy();
  return true;
}

/** After a line break, an emptied last line is only there with a second break. Without `all`, the break has to be a kept one. */
function keepLastLine(line, caret, all) {
  const empty = (node) => node.nodeType === 3 && /^[ \t\r\n]*$/.test(node.data.replace(HOLDERS, ''));
  const place = page.createRange();
  place.setStartBefore(caret);
  const pieces = piecesOf(line).filter((node) => !empty(node));
  const before = pieces.filter((node) => place.comparePoint(node, 0) < 0).at(-1);
  if (before?.nodeName !== 'BR' || before === pieces[0] || before !== pieces.at(-1) || !all && !keptBreaks.has(before)) return;
  caret.after(page.createElement('br'));
}

/** The texts of a line in order, with breaks and pictures between them. */
function piecesOf(line) {
  const pieces = [];
  const visit = (parent) => {
    for (const node of parent.childNodes) {
      if (node.nodeType === 3) { if (node.length) pieces.push(node); continue; }
      if (node.nodeType !== 1 || isBlock(node) || node.matches('[data-rp-chrome]')) continue;
      if (node.matches('br, img, rp-inline, [data-rp-md]')) pieces.push(node); else visit(node);
    }
  };
  visit(line);
  return pieces;
}

/** Make the spaces on both sides of a caret visible, so that they are there when typing goes on, at once or later. */
function showSpaces(at, offset, side = 'both') {
  const line = lineAt(at);
  if (!line || line.tagName === 'PRE') return;
  const pieces = piecesOf(line);
  const range = page.createRange();
  range.setStart(at, offset);
  const own = pieces.indexOf(at);
  const isAfter = (node) => range.comparePoint(node.parentNode, [...node.parentNode.childNodes].indexOf(node)) >= 0;
  const next = own >= 0 ? own + (offset === at.length ? 1 : 0) : pieces.findIndex(isAfter);
  const last = own >= 0 ? (offset ? own : own - 1) : (next < 0 ? pieces.length : next) - 1;
  const after = pieces[next];
  if (after?.nodeType === 3 && side !== 'before') {
    const from = after === at ? offset : 0;
    const gap = /^[ \t\r\n]+/.exec(after.data.slice(from))?.[0];
    if (gap) after.replaceData(from, gap.length, NBSP);
  }
  const before = pieces[last];
  if (before?.nodeType !== 3 || side === 'after') return;
  const to = before === at ? offset : before.length;
  // The line feed after a break, or at the start, is not a space.
  const above = pieces[last - 1];
  const starts = !before.data.slice(0, to).trim() && (!above || above.nodeName === 'BR');
  if (!starts && /[ \n]/.test(before.data[to - 1])) before.replaceData(to - 1, 1, NBSP);
}

/** The same before the browser deletes a part of a text. */
function showSpacesBeside(range) {
  const node = range?.startContainer;
  if (node?.nodeType !== 3 || node !== range.endContainer || range.collapsed || !root.contains(node)) return;
  const { startOffset, endOffset } = range;
  const caret = selection();
  const { anchorNode, anchorOffset, focusNode, focusOffset } = caret;
  const length = node.length;
  showSpaces(node, endOffset, 'after');
  showSpaces(node, startOffset, 'before');
  if (node.length === length) caret.setBaseAndExtent(anchorNode, anchorOffset, focusNode, focusOffset);
}

/** Hard spaces between two words can be plain ones again, so that the line breaks there. */
function easeSpaces() {
  const range = caretRange();
  const line = range && lineAt(range.startContainer);
  if (!line || line.tagName === 'PRE' || !line.textContent.includes(NBSP)) return;
  const pieces = piecesOf(line);
  const text = pieces.map((node) => node.nodeType === 3 ? node.data : node.nodeName === 'BR' ? '\n' : 'x').join('');
  const caret = [range.startContainer, range.startOffset];
  let start = 0;
  for (const node of pieces) {
    if (node.nodeType !== 3) { start += 1; continue; }
    for (let i = 0; i < node.length; i += 1) {
      const [left, right] = [text[start + i - 1], text[start + i + 1]];
      if (node.data[i] === NBSP && left && right && right !== KEPT && /\S/.test(left) && /\S/.test(right)) node.replaceData(i, 1, ' ');
    }
    start += node.length;
  }
  if (range.collapsed) selection().collapse(...caret);
}

/** Line breaks that were there before two lines were put together, which stay. */
const keptBreaks = new WeakSet();
function keepBreak({ startContainer: node, startOffset: at }) {
  const before = node.nodeType === 3 ? !node.data.slice(0, at).trim() && node.previousSibling : node.childNodes[at - 1];
  if (before?.nodeName === 'BR') keptBreaks.add(before);
}

/** Put the caret where a text node stands that marks its place, and take that out again. */
function collapseTo(marker, line) {
  if (marker.data) { showSpaces(marker, marker.length); selection().collapse(marker, marker.length); return; }
  const spot = page.createRange();
  const parent = marker.parentNode;
  spot.setStartBefore(marker);
  marker.remove();
  // Text in one piece: browsers lose spaces between pieces when typing goes on there.
  parent.normalize();
  if (line && !filled(line)) {
    const inner = [...line.childNodes].find(isBlock);
    const gap = page.createElement('br');
    dropBreaks(line);
    if (inner) inner.before(gap); else line.append(gap);
    if (line.contains(spot.startContainer) && spot.startContainer.nodeType === 1) { spot.setStartBefore(gap); }
  }
  elementAt(parent).closest('[contenteditable="true"]')?.focus({ preventScroll: true });
  let { startContainer: at, startOffset: offset } = spot;
  // The same formatting on both sides is one, and typing goes on in it.
  while (at.nodeType === 1) {
    const [one, two] = [at.childNodes[offset - 1], at.childNodes[offset]];
    if (one?.nodeType !== 1 || !one.matches('strong, b, em, i, code, del, s, a') || one.closest('[data-rp-md]')) break;
    const same = two?.nodeType === 1 && two.tagName === one.tagName && two.getAttribute('href') === one.getAttribute('href');
    if (one.tagName === 'A' && !same) break;
    at = one;
    offset = one.childNodes.length;
    if (same) { one.append(...two.childNodes); two.remove(); }
    if (one.childNodes[offset - 1]?.nodeType === 3 && one.childNodes[offset]?.nodeType === 3) {
      const text = one.childNodes[offset - 1];
      const length = text.length;
      text.appendData(one.childNodes[offset].data);
      one.childNodes[offset].remove();
      [at, offset] = [text, length];
    }
  }
  const before = at.nodeType === 1 ? at.childNodes[offset - 1] : at;
  if (before?.nodeType === 3 && before !== at) [at, offset] = [before, before.length];
  showSpaces(at, offset);
  selection().collapse(at, offset);
}

/** Take off what is not seen at the end of a line: the space between tags, and the line break that keeps it open. */
function trimEnd(line) {
  for (const node of [...line.childNodes].reverse()) {
    if (isBlock(node)) continue;
    // An empty text marks the place of the caret.
    if (node.nodeType === 3 && node.data.endsWith('\n')) node.data = node.data.trimEnd();
    if (node.nodeType === 3 && !node.data) continue;
    if (node.nodeName === 'BR') { if (!keptBreaks.has(node)) node.remove(); } else if (node.nodeType === 1 && node.matches(TYPED_MARKS + ', a[href]')) trimEnd(node);
    return;
  }
}

/** Items whose first text was cut, with more below it. What is pasted next may end in that text again. */
const cutOpen = new WeakSet();

/** Paragraphs that were made around the text of an item, when others came below it. */
const madeLines = new WeakSet();

/**
 * Move the text of a line to the end of another one, with the list below it. Under a paragraph, the items of that
 * list move up to where the line was, or with `level` stay where they are, for what is pasted next. Returns the
 * line that has the text now.
 */
function joinLines(upper, lower, level = false) {
  if (!filled(lower)) dropBreaks(lower);
  // Browsers keep a line open with a break, also before a component.
  if (lower.firstChild?.nodeName === 'BR' && lower.childNodes[1]?.nodeName === 'RP-INLINE') lower.firstChild.remove();
  trimEnd(upper);
  // The line feed after a break is not seen, and would be a space now.
  let lead = lower.firstChild;
  while (lead?.nodeType === 1 && lead.matches(TYPED_MARKS + ', a[href]')) lead = lead.firstChild;
  if (lead?.nodeType === 3 && lead.data.startsWith('\n')) lead.data = cutLead(lead.data);
  const into = upper.closest('li');
  const below = lower.tagName === 'LI' ? itemParts(lower).below : into && root.contains(into) && !into.contains(lower) ? blocksAfter(lower) : [];
  addToLine(upper, lower.tagName === 'LI' ? takeText(lower) : [...lower.childNodes]);
  const end = blocksOf(upper, lower);
  if (below.length && into?.contains(lower)) {
    // What is below an item inside takes its place in the list there.
    if (!level && below.every(isList)) lower.replaceWith(...below.flatMap(listItems));
    return upper;
  }
  if (upper === into && below.some(isText)) {
    // With paragraphs below it, the text of an item is one too.
    const p = page.createElement('p');
    p.append(...[...into.childNodes].slice(0, [...into.childNodes].findIndex(isBlock) >>> 0).filter((node) => node.nodeName !== 'INPUT'));
    const box = [...into.children].find((node) => node.tagName === 'INPUT');
    if (box) box.after(p); else into.prepend(p);
    madeLines.add(p);
    upper = p;
  }
  if (below.length && into && root.contains(into)) {
    for (const block of below) {
      const same = [...into.children].at(-1);
      if (same !== lower && isList(block) && same?.tagName === block.tagName && !same.contains(lower)) joinLists(same, block); else into.append(block);
    }
  } else if (below.length === 1 && isList(below[0])) { if (!level) lower.replaceWith(...listItems(below[0])); return upper; }
  else if (below.length) { lower.prepend(page.createElement('br')); return upper; }
  else if (level && !into && blocksAfter(lower).length && !sibling(lower, -1)) {
    cutOpen.add(lower.parentElement);
    lower.append(page.createElement('br'));
    return upper;
  }
  prune(lower, end);
  return upper;
}

/** The place that both lines are in, which stays. */
function blocksOf(upper, lower) {
  let end = lower.parentElement;
  while (end !== root && end.dataset.rpHost === undefined && !end.contains(upper)) end = end.parentElement;
  return end;
}

// ---- Deleting at an edge -------------------------------------------------

/**
 * Backspace and Delete. In the middle of a line they are the browser's. At its edge, the next line joins it, a
 * component, a picture, or a table is taken as a whole, and a cell and code stay apart from everything.
 */
function onDelete(event, forward) {
  const range = repairCaret() ?? caretRange();
  if (!range) return;
  if (!range.collapsed) {
    event.preventDefault();
    clearSelection(true);
    changed();
    return;
  }
  const line = lineAt(range.startContainer);
  if (!line) return;
  if (!atEdge(range, line, forward)) {
    const more = event.ctrlKey || event.altKey || event.metaKey || /Word|Line/.test(event.inputType ?? '');
    const rest = page.createRange();
    rest.selectNodeContents(line);
    if (forward) rest.setStart(range.startContainer, range.startOffset); else rest.setEnd(range.startContainer, range.startOffset);
    // Next to a component, it goes as a whole, and a word ends at it. Browsers differ there.
    const parts = /Line/.test(event.inputType ?? '') || event.metaKey ? [] : [...line.querySelectorAll('rp-inline')].filter((part) => rest.intersectsNode(part));
    const part = forward ? parts[0] : parts.at(-1);
    if (part) {
      const between = copyOf(rest);
      if (forward) between.setEndBefore(part); else between.setStartAfter(part);
      const text = between.toString().replace(HOLDERS, '');
      const next = !text && !between.cloneContents().querySelector('img, br');
      if (next || more && /^\s*\S+\s*$/.test(text)) {
        event.preventDefault();
        if (next) between.selectNode(part);
        selection().removeAllRanges();
        selection().addRange(between);
        clearSelection(true);
        changed();
        return;
      }
    }
    if (!more || line.tagName === 'PRE' || rest.toString().replace(HOLDERS, '').trim() || rest.cloneContents().querySelector('br, ul, ol, p')) return;
    // Only pictures are left there, and some browsers go on with a word of the next line.
    event.preventDefault();
    selection().removeAllRanges();
    selection().addRange(rest);
    clearSelection(true);
    changed();
    return;
  }
  event.preventDefault();
  if (line.matches('td, th')) return;
  if (line.tagName === 'PRE') {
    if (forward || line.textContent.trim()) return;
    const p = emptyParagraph();
    blockAt(line).replaceWith(p);
    placeCaret(p);
    changed();
    return;
  }
  if (!forward && takeOut(line)) return;
  // The next block in that direction.
  let node = line;
  let near = null;
  if (forward && line.tagName === 'LI') near = itemParts(line).below[0] ?? null;
  while (!near && !(near = sibling(node, forward ? 1 : -1))) {
    const parent = node.parentElement;
    if (parent === root) return;
    if (parent.dataset.rpHost !== undefined) {
      if (isEmpty(line) && blocksIn(parent).length === 1) pick(parent.closest('[data-rp-open]'));
      return;
    }
    node = parent;
  }
  const other = takesNoText(near) || isCode(near) ? null : forward ? startOf(near) : endOf(near);
  if (!other || other.matches('td, th, pre')) {
    const alone = isEmpty(line) && node === line;
    if (alone && (isCode(near) || sibling(line, forward ? -1 : 1))) { line.remove(); changed(); }
    // Code is picked as a whole, as a second press would change it.
    if (isCode(near) && alone) enterBlock(near, !forward); else if (isCode(near) || takesNoText(near)) pick(near);
    return;
  }
  const [upper, lower] = forward ? [line, other] : [other, line];
  if (isEmpty(upper) && !upper.closest('li')) {
    // The empty line goes, so that a heading or an item stays what it is.
    prune(upper, hostAround(upper));
    placeCaret(lower);
    changed();
    return;
  }
  const caret = page.createTextNode('');
  trimEnd(upper);
  addToLine(upper, [caret]);
  collapseTo(caret, joinLines(upper, lower));
  changed();
}

/** Backspace at the start of a task, an item, a quote, or a heading first makes less of it. Returns whether it did. */
function takeOut(line) {
  const item = line.closest('li');
  if (item && root.contains(item) && startOf(item) === line) {
    const box = checkboxOf(item);
    if (box) {
      const after = box.nextSibling;
      box.remove();
      if (after?.nodeType === 3) after.data = cutLead(after.data);
      if (!filled(line)) { dropBreaks(line); line.prepend(page.createElement('br')); }
      placeCaret(line);
    } else outdentItem(item);
    changed();
    return true;
  }
  const quote = line.parentElement;
  if (quote.tagName === 'BLOCKQUOTE' && !sibling(line, -1)) {
    keepCaret(() => quote.before(line));
    if (!blocksIn(quote).length) quote.remove();
    changed();
    return true;
  }
  if (/^H[1-6]$/.test(line.tagName)) {
    rename(line, 'p');
    changed();
    return true;
  }
  return false;
}

/** Begin a new line in a paragraph or an item. A link or bold text that ends there does not go on in it. */
function breakLine() {
  clearSelection(true);
  const range = repairCaret() ?? caretRange();
  const line = range && lineAt(range.startContainer);
  if (!line) return;
  for (let mark = elementAt(range.startContainer); mark !== line; mark = mark.parentElement) {
    if (caretAtEdge(range, mark)) range.setStartBefore(mark);
    else if (caretAtEdge(range, mark, true)) range.setStartAfter(mark);
    range.collapse(true);
  }
  const gap = page.createElement('br');
  range.insertNode(gap);
  const rest = page.createRange();
  rest.setStartAfter(gap);
  const inner = [...line.childNodes].find((node) => isBlock(node) && rest.comparePoint(node, 0) >= 0);
  if (inner) rest.setEndBefore(inner); else rest.setEnd(line, line.childNodes.length);
  const walker = page.createTreeWalker(line, 4);
  walker.currentNode = gap;
  const text = walker.nextNode();
  if (!rest.toString().replace(HOLDERS, '').trim() && !rest.cloneContents().querySelector('br, ' + THINGS)) gap.after(page.createElement('br'));
  else if (text && rest.comparePoint(text, 0) === 0) {
    // A space here is not seen until something is typed before it.
    const rest = cutLead(text.data);
    text.data = (rest !== text.data && rest ? NBSP : '') + rest;
    if (!text.data) text.remove(); else if (text.previousSibling === gap || !text.previousSibling) { selection().collapse(text, 0); changed(); return; }
  }
  selection().collapse(gap.parentNode, [...gap.parentNode.childNodes].indexOf(gap) + 1);
  changed();
}

// ---- Before the browser writes ---------------------------------------------

function onBeforeInput(event) {
  ownWrite(event);
  if (event.defaultPrevented || clearing || isOwnText(event)) return;
  if (event.inputType.startsWith('delete')) {
    const [target] = event.getTargetRanges();
    const line = target && !target.collapsed && /Word|Line/.test(event.inputType) ? lineAt(target.startContainer) : null;
    if (event.cancelable && line && line.tagName !== 'PRE' && line === lineAt(target.endContainer)) {
      // Browsers do not agree on the spaces that are left around a word.
      event.preventDefault();
      selection().setBaseAndExtent(target.startContainer, target.startOffset, target.endContainer, target.endOffset);
      clearSelection(true);
      changed();
      return;
    }
    showSpacesBeside(target);
  }
  const range = event.inputType === 'insertParagraph' ? caretRange() : null;
  if (!range?.collapsed) return;
  // A break right before the caret stays one when the lines come together again, and so do the spaces.
  keepBreak(range);
  const { startContainer, startOffset } = range;
  showSpaces(startContainer, startOffset);
  selection().collapse(startContainer, startOffset);
}

function ownWrite(event) {
  const { inputType: kind } = event;
  if (kind === 'historyUndo') { event.preventDefault(); undoLatest(); return; }
  if (kind === 'historyRedo') { event.preventDefault(); redo(); return; }
  if (clearing || isOwnText(event) || !event.cancelable) return;
  // The keyboard of a phone may tell only here what a key does.
  if (kind.startsWith('delete') && !/ByCut|ByDrag/.test(kind)) { onDelete(event, /Forward$/.test(kind)); return; }
  if (!kind.startsWith('insert') || /Composition|FromPaste|FromDrop/.test(kind)) return;
  const range = caretRange();
  if (!range) return;
  if (kind === 'insertLineBreak' && lineAt(range.startContainer)?.matches('p, li, h1, h2, h3, h4, h5, h6, td, th')) {
    event.preventDefault();
    breakLine();
    return;
  }
  // A hard space that someone types is meant.
  const hard = kind === 'insertText' && event.data === NBSP && !elementAt(range.startContainer).closest('pre');
  if (range.collapsed && repairCaret() && !hard && kind === 'insertText' && event.data) {
    // Chrome puts the caret back to where it was before this, in front of what it writes.
    event.preventDefault();
    page.execCommand('insertText', false, event.data);
    return;
  }
  if (range.collapsed && !hard || kind !== 'insertText' || !event.data) return;
  event.preventDefault();
  // What is typed over all of a link is its new text.
  clearSelection(true, TYPED_MARKS + ', a[href]', true);
  const { anchorNode: text } = selection();
  if (text?.nodeType === 3 && text.data === '\u{200b}' && text.parentElement.closest('a[href]')) {
    // At the end of a link, Chrome and Safari write after it. With something behind the caret, they write in it.
    text.data += '\u{200b}';
    selection().collapse(text, 1);
  }
  page.execCommand('insertText', false, hard ? NBSP + KEPT : event.data);
}
