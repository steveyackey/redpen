// Emptying a selection, the same way in every browser.
//
// The first line keeps its kind and gets what is left of the last one. Cells, code, and components keep their
// place, so what is left of them never joins another text.

/** The title of the page and the texts of components are lines of their own, which browsers handle well. */
const isOwnText = (event) => Boolean(event.target.closest?.('[data-rp-field], [data-rp-text]'));

/** The line that a node is in, or null. */
function lineAt(node) {
  const line = elementAt(node)?.closest(TEXT_BLOCKS);
  return line && line !== root && root.contains(line) && !line.closest('[data-rp-chrome], [data-rp-md]') ? line : null;
}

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

/**
 * Empty the selection. The first line keeps its kind and gets what is left of the last one. With `writing`, the
 * items below the last one move up, which is not wanted when something is put there next. When all the text of one
 * of these `marks` was selected, what is written next stays in it. Returns whether there was a selection.
 */
function clearSelection(writing = false, marks = writing ? TYPED_MARKS : '') {
  const range = caretRange();
  if (!range || range.collapsed) return false;
  trimSelection();
  const real = caretRange().cloneRange();
  const first = lineAt(real.startContainer);
  const last = lineAt(real.endContainer);
  if (first && first === last && first.tagName === 'PRE') {
    clearing = true;
    try { page.execCommand('delete'); } finally { clearing = false; }
    return true;
  }
  const parts = staysInParts(real);
  const mark = first && first === last ? markAround(real, first, marks) : null;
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
  if (first.contains(spot.startContainer)) spot.insertNode(caret); else addToLine(first, [caret]);
  if (!parts && last && last !== first && last.isConnected) line = joinLines(first, last, !writing);
  if (mark?.isConnected && mark.contains(caret) && !mark.textContent.replace(HOLDERS, '')) caret.data = '\u{200b}';
  else dropMarks(line, caret);
  collapseTo(caret, line);
  tidy();
  return true;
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

/** Put the caret where a text node stands that marks its place, and take that out again. */
function collapseTo(marker, line) {
  if (marker.data) { selection().collapse(marker, marker.length); return; }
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
    if (node.nodeName === 'BR') node.remove();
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

