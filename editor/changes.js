// Two versions of the open page: taking in what someone else changed without disturbing who writes, and showing
// on the page itself what is different.

/** Pairs of equal items from two lists, in order and as many as possible. `null` when that would take too long. */
function samePairs(a, b) {
  let first = 0;
  let rest = 0;
  while (first < a.length && first < b.length && a[first] === b[first]) first++;
  while (first + rest < a.length && first + rest < b.length && a[a.length - 1 - rest] === b[b.length - 1 - rest]) rest++;
  const n = a.length - rest - first;
  const m = b.length - rest - first;
  if (n * m > 4e6) return null;
  const wide = m + 1;
  const best = new Uint32Array((n + 1) * wide);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) {
    best[i * wide + j] = a[first + i] === b[first + j] ? best[(i + 1) * wide + j + 1] + 1 : Math.max(best[(i + 1) * wide + j], best[i * wide + j + 1]);
  }
  const pairs = [];
  for (let i = 0; i < first; i++) pairs.push([i, i]);
  for (let i = 0, j = 0; i < n && j < m;) {
    if (a[first + i] === b[first + j]) pairs.push([first + i++, first + j++]);
    else if (best[(i + 1) * wide + j] >= best[i * wide + j + 1]) i++; else j++;
  }
  for (let i = rest; i > 0; i--) pairs.push([a.length - i, b.length - i]);
  return pairs;
}

/**
 * Show another version of the content. Blocks that are the same stay where they are, and so do the caret
 * and what is scrolled to. Nothing may be on the page that isn't saved.
 */
function takeIn(body) {
  const old = [...root.children];
  const pairs = samePairs(old.map((element) => blockMarkdown(element)), body.blocks.map((block) => block.src)) ?? [];
  const fresh = buildBlocks(body.blocks);
  // Whether `[^name]` is a footnote depends on the rest of the page, so the same text can be another block now.
  const kept = new Map(pairs.filter(([from, to]) => notePieces(old[from]).length === notePieces(fresh[to]).length).map(([from, to]) => [to, old[from]]));
  const still = new Set(kept.values());
  // An empty line that someone is about to write in is in no file.
  const caret = caretBlock();
  if (caret?.parentElement === root && blockMarkdown(caret) === null) still.add(caret);
  const height = page.defaultView.innerHeight;
  const anchor = [caretBlock(), ...still].find((element) => still.has(element) && element.getBoundingClientRect().bottom > 0 && element.getBoundingClientRect().top < height);
  const top = anchor?.getBoundingClientRect().top;
  region = { first: body.blocks[0]?.gap ?? '\n', tail: /\n$/.test(body.tail) || (body.blocks.length && body.tail === '') ? body.tail : body.tail + '\n' };
  blocksById.definitions = body.blocks.some((block) => block.kind === 'hidden' && /^\s*\[/.test(block.src));
  for (const node of [...root.childNodes]) if (!still.has(node)) node.remove();
  let next = root.firstChild;
  fresh.forEach((element, at) => {
    const mine = kept.get(at);
    if (!mine) return next ? next.before(element) : root.append(element);
    // The element that was there goes on under the new name.
    mine.dataset.rpId = element.dataset.rpId;
    // Code in it has its first lines where the new source has them.
    const [codes, places] = [mine, element].map((one) => [...one.querySelectorAll('[data-rp-info]')]);
    if (codes.length === places.length && !isCode(mine)) codes.forEach((code, i) => {
      for (const name of ['rpInfo', 'rpFence', 'rpKnown', 'rpFrom', 'rpLine', 'rpBare', 'rpGuess']) if (places[i].dataset[name] === undefined) delete code.dataset[name]; else code.dataset[name] = places[i].dataset[name];
    });
    const info = blocksById.get(element.dataset.rpId);
    info.tag = mine.tagName;
    info.pristine = plainBlock(mine, styleOf(info));
    next = mine.nextSibling;
  });
  settle();
  numberNotes();
  if (anchor) page.defaultView.scrollBy({ top: anchor.getBoundingClientRect().top - top, behavior: 'instant' });
}

// ---- The view of changes -------------------------------------------------

const VIEW_STYLE = `
  [data-rp-view] :is(.rp-gone, .rp-come) { border-radius: 2px; }
  [data-rp-view] :is(.tabs, .tab, .tab-panel) { display: block; }
  [data-rp-view]:focus { outline: none; }
  .rp-gone { background: #d3202f1f; text-decoration: line-through; opacity: .75; }
  .rp-come { background: #1f9d551f; }
  .rp-gone.rp-words, .rp-come.rp-words { background: none; text-decoration: none; opacity: 1; }
  .rp-gone.rp-words:not(.rp-only) { opacity: .6; }
  ::highlight(rp-gone) { background-color: #d3202f38; text-decoration: line-through; }
  ::highlight(rp-come) { background-color: #1f9d5538; text-decoration: underline; }
  .rp-row { display: block; margin: .5rem 0 1.5rem; }
  .rp-row button { padding: .25rem .75rem; border: 1px solid currentColor; border-radius: 6px; background: transparent; color: inherit; font: 500 .8125rem/1.5 system-ui, sans-serif; cursor: pointer; }
  .rp-row button:is(:hover, :focus-visible) { outline: 2px solid currentColor; outline-offset: 1px; }
  .rp-head { margin: 0 0 1rem; padding: .75rem 1rem; border: 1px solid; border-radius: 6px; font: .8125rem/1.6 ui-monospace, monospace; white-space: pre-wrap; overflow-wrap: anywhere; }
  .rp-head > span { display: block; }
`;

/** The page with its changes, in place of the one to write on. */
let view = null;

function closeView() {
  if (!view) return;
  view.remove();
  view = null;
  root?.style.removeProperty('display');
  page?.defaultView?.CSS?.highlights?.clear();
}

/** A block to look at only. */
function shown(block, kind) {
  const [element] = buildBlocks([block]);
  for (const one of [element, ...element.querySelectorAll('*')]) {
    one.removeAttribute('contenteditable');
    delete one.dataset.rpId;
  }
  if (kind) {
    element.classList.add(kind);
    element.setAttribute('role', kind === 'rp-gone' ? 'deletion' : 'insertion');
  }
  return element;
}

/** Mark the words in which two blocks differ, unless there is little left that is the same. */
function markWords(old, now, marks) {
  const words = (element) => {
    const out = [];
    const walker = page.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) for (const { 0: text, index } of walker.currentNode.data.matchAll(/[\p{L}\p{N}_]+|\s+|[^\p{L}\p{N}_\s]/gu)) out.push({ node: walker.currentNode, text, index });
    return out;
  };
  const [a, b] = [words(old), words(now)];
  const pairs = samePairs(a.map((one) => one.text), b.map((one) => one.text));
  const real = (list) => list.filter((one) => one.text.trim()).length;
  const same = pairs && pairs.filter(([i]) => a[i].text.trim()).length;
  // Text can also be the same while its formatting or a link in it isn't.
  if (!same || same * 2 < Math.min(real(a), real(b)) || (same === real(a) && same === real(b))) return;
  // A picture, an address or formatting that changed too can't be marked, so the whole of both is shown.
  const around = (element, list, side) => {
    const tag = (one) => { const copy = one.cloneNode(false); copy.classList.remove('rp-gone', 'rp-come'); if (one === element) copy.removeAttribute('role'); return copy.outerHTML; };
    const chain = (one) => { let out = ''; for (; one !== element.parentElement; one = one.parentElement) out = tag(one) + out; return out; };
    return [...pairs.filter((pair) => list[pair[side]].text.trim()).map((pair) => chain(list[pair[side]].node.parentElement)), ...[...element.querySelectorAll('img, video, audio, iframe, svg, input, hr')].map(chain)].join('\n');
  };
  if (around(old, a, 0) !== around(now, b, 1)) return;
  for (const [list, side, name] of [[a, 0, 'gone'], [b, 1, 'come']]) {
    const kept = new Set(pairs.map((pair) => pair[side]));
    list.forEach((word, i) => {
      if (kept.has(i)) return;
      const range = page.createRange();
      range.setStart(word.node, word.index);
      range.setEnd(word.node, word.index + word.text.length);
      marks[name].push(range);
    });
  }
  // One copy is enough when words were only added or only removed.
  if (!marks.of(old)) return old.remove();
  if (!marks.of(now)) { now.remove(); old.classList.add('rp-words', 'rp-only'); return; }
  old.classList.add('rp-words');
  now.classList.add('rp-words');
}

/** Show `found`, the answer to `compare`. `back` is called with the number of a change, or `head`; without it nothing can be put back. */
function showView(found, back) {
  const place = view ? page.defaultView.scrollY : null;
  closeView();
  if (!page.getElementById('rp-view')) {
    const style = page.createElement('style');
    style.id = 'rp-view';
    style.textContent = VIEW_STYLE;
    page.head.append(style);
  }
  view = root.cloneNode(false);
  for (const name of ['data-rp-root', 'contenteditable', 'role', 'aria-multiline', 'aria-description', 'spellcheck']) view.removeAttribute(name);
  view.dataset.rpView = '';
  view.tabIndex = -1;
  view.setAttribute('aria-label', 'Changes');
  const marks = { gone: [], come: [], of: (element) => [...marks.gone, ...marks.come].some((range) => element.contains(range.startContainer) && range.toString().trim()) };
  const row = (at) => {
    const button = page.createElement('button');
    button.type = 'button';
    button.textContent = 'Put back';
    button.addEventListener('click', () => back(at));
    const out = page.createElement('div');
    out.className = 'rp-row';
    out.append(button);
    return out;
  };
  if (found.head) {
    const lines = [found.head.old, found.head.new].map((text) => text.split('\n'));
    const pairs = samePairs(...lines) ?? [];
    const box = page.createElement('div');
    box.className = 'rp-head';
    for (const [side, kind] of [[0, 'rp-gone'], [1, 'rp-come']]) {
      const kept = new Set(pairs.map((pair) => pair[side]));
      lines[side].forEach((line, i) => {
        if (kept.has(i) || !line.trim()) return;
        const span = page.createElement('span');
        span.className = kind;
        span.setAttribute('role', kind === 'rp-gone' ? 'deletion' : 'insertion');
        span.textContent = line;
        box.append(span);
      });
    }
    view.append(box);
    if (back) view.append(row('head'));
  }
  for (const part of found.parts) {
    if (part.same) { view.append(shown(part.same)); continue; }
    const old = part.old.map((block) => shown(block, 'rp-gone'));
    const now = part.new.map((block) => shown(block, 'rp-come'));
    view.append(...old, ...now);
    if (back) view.append(row(part.at));
    if (old.length === 1 && now.length === 1 && frame.contentWindow.Highlight) markWords(old[0], now[0], marks);
  }
  // The page to write on stays as it is, out of sight.
  root.style.setProperty('display', 'none', 'important');
  root.after(view);
  if (frame.contentWindow.Highlight) for (const [name, ranges] of [['gone', marks.gone], ['come', marks.come]]) page.defaultView.CSS.highlights.set('rp-' + name, new frame.contentWindow.Highlight(...ranges));
  // Links would leave the page.
  view.addEventListener('click', (event) => { if (event.target.closest('a')) event.preventDefault(); }, true);
  view.addEventListener('keydown', (event) => { if (event.key === 'Escape') { event.stopPropagation(); app.closeChanges(); } });
  // The button that was pressed is gone, and the keys go on from here.
  if (document.activeElement === frame) view.focus({ preventScroll: true });
  if (place === null) view.querySelector('.rp-gone, .rp-come')?.scrollIntoView({ block: 'center', behavior: 'instant' });
  else page.defaultView.scrollTo(0, place);
}
