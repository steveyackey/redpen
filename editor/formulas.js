// Formulas: TeX between dollar signs, which the server draws. In the text each is one piece, with its source beside it.

/** Whether the site has formulas. */
const hasFormulas = () => !!app.site?.formulas;

const isDisplay = (source) => source.startsWith('$$');
const texOf = (source) => (isDisplay(source) ? source.slice(2, -2) : source.slice(1, -1)).trim();
/** The source of a formula. Nothing in it may end it early, or stand where Markdown would end the paragraph. */
const formulaSource = (tex, display, oneLine = false) => {
  // A backtick is a quotation mark in TeX, and code in Markdown. Both print the same.
  const clean = tex.trim().replace(/`/g, '\u2018').replace(/\n\s*\n/g, '\n').replace(/(^|[^\\])\$/g, '$1\\$').replace(/(^|[^\\])\$/g, '$1\\$');
  // A comment goes on to the end of its line, so it can't stay when there is only one.
  const line = () => clean.replace(/(^|[^\\])%.*/gm, '$1').trim().replace(/\s*\n\s*/g, ' ');
  // Nothing, or only a comment.
  if (!line()) return '$ $';
  return display ? '$$' + (oneLine ? line() : clean) + '$$' : '$' + line() + '$';
};

/** A formula for the text, with its source until it is drawn. */
function newFormula(source) {
  const piece = page.createElement('rp-inline');
  piece.dataset.rpMd = source;
  piece.dataset.rpFormula = '';
  piece.contentEditable = 'false';
  piece.append(page.createElement('code'));
  piece.firstChild.textContent = source;
  return piece;
}

/** What the server says is wrong with a formula, or nothing. */
const formulaProblem = (piece) => {
  const note = [...piece.childNodes].find((node) => node.nodeType === 8)?.data ?? '';
  return new DOMParser().parseFromString(note.replace(/^redpen:formula-error /, '').replace(/^the formula `.*?`: /s, ''), 'text/html').body.textContent;
};

/** Ask the server for the look of a formula. An answer that comes after the next change is too late. */
async function drawFormula(piece) {
  const source = piece.dataset.rpMd;
  if (!texOf(source)) return;
  const { blocks } = await rendered(source);
  if (piece.dataset.rpMd !== source) return;
  const made = buildBlocks(blocks)[0]?.querySelector('rp-inline[data-rp-formula]');
  if (!made || made.dataset.rpMd !== source) {
    piece.replaceChildren(page.createComment('redpen:formula-error this can\'t be read as a formula. Look at its start and its end'), newFormula(source).firstChild);
    return;
  }
  piece.replaceChildren(...made.childNodes);
  piece.dataset.rpDrawing = made.dataset.rpDrawing;
}

/** Put a formula at the caret. */
function insertFormula() {
  const range = caretRange();
  if (!range) return null;
  if (!range.collapsed) range.collapse(false);
  const piece = newFormula('$$');
  piece.dataset.rpMd = '$ $';
  const line = lineAt(range.startContainer);
  range.insertNode(piece);
  for (const filler of line?.querySelectorAll(':scope > br:last-child') ?? []) if (filler.previousSibling) filler.remove();
  return piece;
}

/** Take a formula out, with one of the two spaces around it. */
function removeFormula(piece) {
  const { previousSibling: before, nextSibling: after } = piece;
  if (before?.nodeType === 3 && after?.nodeType === 3 && /[ \xa0]$/.test(before.data) && /^\u200b?[ \xa0]/.test(after.data)) after.data = after.data.replace(/[ \xa0]/, '');
  piece.remove();
}
