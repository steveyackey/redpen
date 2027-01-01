// Footnotes: the numbers in the text, and the notes they lead to. The file keeps its own names for them, `[^name]`;
// what the page shows are numbers in the order of the text.

const NOTE_STYLE = `
  .rp-note { display: flex; gap: .625rem; margin: 0; font-size: .9375em; }
  :not(.rp-note) + .rp-note { margin-top: 2.5rem; padding-top: 1rem; border-top: 1px solid color-mix(in srgb, currentColor 20%, transparent); }
  .rp-note > div { flex: 1; min-width: 0; }
  .rp-note > div > p { margin-bottom: .5rem; }
  .rp-note-mark { min-width: 1.25em; text-align: end; opacity: .7; -webkit-user-select: none; user-select: none; cursor: default; }
  .rp-note-mark:not(.rp-loose)::after { content: '.'; }
  [data-rp-root] rp-inline[data-rp-note] sup { padding: 0 .1em; color: light-dark(#c81e2c, #ff8a90); line-height: 0; }
  .rp-loose { text-decoration: underline wavy light-dark(#c81e2c, #ff8a90); }
`;

const noteKey = (name) => name.toLowerCase();
/** The numbers in `box`, without those in what is only shown. */
const notePieces = (box = root) => [...box.querySelectorAll('rp-inline[data-rp-note]')].filter((piece) => !piece.parentElement?.closest('[data-rp-md]'));
const noteBlocks = (box = root) => [...box.querySelectorAll('section[data-rp-note]')];
/** The note that a number leads to: the first with its name. */
const noteOf = (piece) => noteBlocks().find((block) => noteKey(block.dataset.rpNote) === noteKey(piece.dataset.rpNote));
/** All names on the page, which new Markdown for a part of it can use. */
const noteNames = () => root ? [...new Set([...notePieces(), ...noteBlocks()].map((one) => one.dataset.rpNote))] : [];

/** The names that had a number when someone last looked. */
let numbered = new Set();

/** Number the footnotes in the order of the text. With `tell`, say when a note lost its last number. */
function numberNotes(tell = false) {
  const blocks = new Map();
  for (const block of noteBlocks()) if (!blocks.has(noteKey(block.dataset.rpNote))) blocks.set(noteKey(block.dataset.rpNote), block);
  const numbers = new Map();
  const show = (piece) => {
    const key = noteKey(piece.dataset.rpNote);
    if (blocks.has(key) && !numbers.has(key)) numbers.set(key, numbers.size + 1);
    write(piece, piece.querySelector('sup'), numbers.get(key), 'No footnote has this name. Click to write one.');
  };
  const write = (element, mark, number, why) => {
    const text = number ? String(number) : element.dataset.rpNote;
    if (mark && mark.textContent !== text) mark.textContent = text;
    if (mark?.classList.contains('rp-loose') === !number) return;
    mark?.classList.toggle('rp-loose', !number);
    if (number) element.removeAttribute('title'); else element.title = why;
  };
  const pieces = notePieces();
  for (const piece of pieces) if (!piece.closest('section[data-rp-note]')) show(piece);
  // Notes have numbers too, and those come after the numbers of the text.
  for (const key of numbers.keys()) for (const piece of notePieces(blocks.get(key))) show(piece);
  for (const piece of pieces) if (piece.closest('section[data-rp-note]')) show(piece);
  for (const block of noteBlocks()) {
    const key = noteKey(block.dataset.rpNote);
    const first = blocks.get(key) === block;
    write(block, block.querySelector('.rp-note-mark'), first && numbers.get(key), first ? 'No number in the text leads here, so the page does not show this note.' : 'Another footnote has this name, so the page does not show this one.');
  }
  const lost = tell ? [...numbered].filter((key) => !numbers.has(key) && blocks.has(key)) : [];
  numbered = new Set(numbers.keys());
  if (lost.length) canvas.onLostNotes(lost);
}

/** A number for the text. */
function newPiece(name) {
  const piece = page.createElement('rp-inline');
  piece.dataset.rpMd = '[^' + name + ']';
  piece.dataset.rpNote = name;
  piece.contentEditable = 'false';
  const mark = page.createElement('sup');
  mark.className = 'footnote-ref';
  mark.textContent = name;
  piece.append(mark);
  return piece;
}

/** Give a number or a note another name. */
function renameNote(element, name) {
  element.dataset.rpNote = name;
  if (element.tagName === 'RP-INLINE') element.dataset.rpMd = '[^' + name + ']';
  else element.dataset.rpOpen = element.dataset.rpOpen.replace(/\[\^[^\]]*\]/, () => '[^' + name + ']');
}

/** An empty note at the end of the page. */
function newNote(name) {
  const open = '[^' + name + ']: ';
  const mark = page.createElement('span');
  mark.className = 'rp-note-mark';
  mark.dataset.rpChrome = '';
  mark.textContent = name;
  const [note] = buildBlocks([{ kind: 'note', note: name, src: open, gap: '\n\n', open, close: '', html: '<section class="rp-note">' + mark.outerHTML + '<div><rp-slot></rp-slot></div></section>', inner: { blocks: [], tail: '' } }]);
  endNotes([note]);
  return note;
}

/** Put notes where notes belong: below the others, and those below the text. */
function endNotes(notes) {
  const last = [...root.children].findLast((element) => element.dataset.rpNote !== undefined) ?? [...root.children].findLast((element) => !isEmpty(element));
  if (last) last.after(...notes); else root.append(...notes);
}

function freeName(taken = noteNames().map(noteKey)) {
  let n = 1;
  while (taken.includes(String(n))) n += 1;
  return String(n);
}

/** Put a number at the caret, right after the word before it. */
function insertNote() {
  let range = caretRange();
  if (!range) return null;
  if (!range.collapsed) range.collapse(false);
  const { startContainer: node, startOffset: at } = range;
  // The space that was typed before the command goes on after the number.
  if (node.nodeType === 3 && /[^\s\xa0\u{200b}][ \xa0]$/u.test(node.data.slice(0, at))) {
    // Before another space or another number, it was only there for the command.
    if (/^[ \xa0]/.test(node.data.slice(at)) || (at === node.length && node.nextSibling?.dataset?.rpNote !== undefined)) node.deleteData(at - 1, 1);
    range.setStart(node, at - 1);
    range.collapse(true);
  }
  const name = freeName();
  const piece = newPiece(name);
  const line = lineAt(range.startContainer);
  range.insertNode(piece);
  // A space at the end of a line has to be seen to stay.
  if (piece.nextSibling?.data === ' ') piece.nextSibling.data = NBSP;
  for (const filler of line?.querySelectorAll(':scope > br:last-child') ?? []) if (filler.previousSibling) filler.remove();
  newNote(name);
  changed();
  return piece;
}

/** Put the caret behind a number. */
function caretBehind(piece) {
  if (picked) pick(null);
  const next = piece.nextSibling;
  if (next?.nodeType === 3) {
    elementAt(piece.parentElement).closest('[contenteditable="true"]')?.focus({ preventScroll: true });
    const at = /^[ \xa0]$/.test(next.data) ? 1 : 0;
    return selection().collapse(next, at);
  }
  const holder = page.createTextNode('\u{200b}');
  piece.after(holder);
  piece.closest('[contenteditable="true"]')?.focus({ preventScroll: true });
  return selection().collapse(holder, 1);
}

/** The Markdown in a note. */
const noteText = (note) => note.dataset.rpPending ?? regionMarkdown(hostOf(note), '', '').trim();

/**
 * Take over what was typed for a note. The file gets it from `data-rp-pending` until `drawNote` shows it on the page.
 * What the page shows until then is old, so nobody can write in it.
 */
function writeNote(note, text) {
  note.dataset.rpPending = text;
  hostOf(note).contentEditable = 'false';
  remember('typing');
  canvas.onChange();
}

/** Show what was written for a note. */
async function drawNote(note) {
  const text = note.dataset.rpPending;
  if (text === undefined) return;
  let { blocks } = text ? await rendered(text) : { blocks: [] };
  // A note can't start another one. Such a line is text.
  if (blocks.some((block) => block.kind === 'note')) ({ blocks } = await rendered(text.replace(/^( {0,3})\[\^(?=[^\]\s]+\]:)/gm, '$1\\[^')));
  if (!root?.contains(note) || note.dataset.rpPending !== text) return;
  const before = blockMarkdown(note);
  delete note.dataset.rpPending;
  const inner = buildBlocks(blocks);
  const host = hostOf(note);
  host.contentEditable = 'true';
  for (const old of blocksIn(host)) old.remove();
  host.append(...(inner.length ? inner : [emptyParagraph()]));
  numberNotes();
  // The text is a step of Undo already, now with the look that belongs to it.
  past[past.length - 1] = snapshot();
  // The file has the text already, so there is nothing to save, which would keep someone from leaving the page.
  if (blockMarkdown(note) !== before) canvas.onChange();
}

/** Show the notes that could not be shown when they were written. */
const drawNotes = () => { if (root) for (const note of noteBlocks()) if (note.dataset.rpPending !== undefined) drawNote(note).catch(() => {}); };

/** Take a number out, and its note too when no other number leads there. */
function removeNote(piece) {
  const note = noteOf(piece);
  const key = noteKey(piece.dataset.rpNote);
  if (picked === piece) pick(null);
  piece.remove();
  if (note && !notePieces().some((one) => noteKey(one.dataset.rpNote) === key)) note.remove();
  changed();
}

/** The notes for the numbers in `box` that are not in it themselves, as Markdown to copy along. */
function notesFor(box) {
  const inside = new Set(noteBlocks(box).map((one) => noteKey(one.dataset.rpNote)));
  const out = [];
  const visit = (pieces) => {
    for (const piece of pieces) {
      const key = noteKey(piece.dataset.rpNote);
      const note = inside.has(key) ? null : noteOf(piece);
      inside.add(key);
      if (!note) continue;
      out.push(blockMarkdown(note));
      visit(notePieces(note));
    }
  };
  visit(box.matches?.('rp-inline[data-rp-note]') ? [box] : notePieces(box));
  return out.map((text) => '\n\n' + text).join('');
}

/**
 * Pasted elements, and the notes among them that this page lacks. A note that the page has already is used again; when
 * the page has another note of that name, the pasted one gets a new name.
 */
function fitNotes(elements) {
  const box = page.createElement('div');
  box.append(...elements);
  // A new name is one that neither the page nor what is pasted has.
  const taken = [...noteNames().map(noteKey), ...[...notePieces(box), ...noteBlocks(box)].map((one) => noteKey(one.dataset.rpNote))];
  const fresh = [];
  for (const note of noteBlocks(box)) {
    const key = noteKey(note.dataset.rpNote);
    const here = noteBlocks().find((one) => noteKey(one.dataset.rpNote) === key);
    if (here && noteText(here) === noteText(note)) { note.remove(); continue; }
    if (here) {
      const name = freeName(taken);
      for (const one of [note, ...notePieces(box)]) if (noteKey(one.dataset.rpNote) === key) renameNote(one, name);
      taken.push(noteKey(name));
      const info = blocksById.get(note.dataset.rpId);
      if (info) info.pristine = null;
      for (const one of box.querySelectorAll('[data-rp-id]')) if (one.contains(note) || notePieces(one).length) { const own = blocksById.get(one.dataset.rpId); if (own) own.pristine = null; }
    }
    if (note.parentElement === box) { note.remove(); fresh.push(note); }
  }
  return { elements: [...box.children], notes: fresh };
}
