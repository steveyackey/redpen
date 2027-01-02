// The page being edited: the site's own page in a frame, with its content editable in place.

const frame = document.getElementById('page');
/** The frame's document and the element that holds the content. */
let page = null;
let root = null;
let region = { first: '\n', tail: '\n' };
let nextId = 0;

const canvas = {
  onChange: () => {},
  onSelect: () => {},
  onTitle: () => {},
  onTitleLeft: () => {},
  onSlash: () => {},
  onFiles: () => {},
  onOpenLink: () => {},
  onOwnText: () => {},
  onLeave: () => {},
  onLeaving: () => {},
  onNote: () => {},
  onFormula: () => {},
  onNotDrawn: () => {},
  onLostNotes: () => {},
};

const PAGE_STYLE = `
  [data-rp-root] { outline: none; min-height: 40vh; caret-color: #d3202f; }
  /* Above the keyboard of a phone there is no room for a header that stays. */
  @media (max-height: 26rem) { body > header { position: static !important; } }
  [data-rp-root] [contenteditable] { outline: none; }
  [data-rp-title] { outline: none; caret-color: #d3202f; }
  [data-rp-title]:empty::before { content: attr(data-rp-title); opacity: .4; }
  [data-rp-text] { cursor: text; caret-color: #d3202f; -webkit-user-drag: none; }
  [data-rp-text]:empty::before { content: attr(aria-label); opacity: .4; }
  [data-rp-root] ::selection { background: #d3202f2e; }
  .rp-picked { outline: 2px solid #d3202f !important; outline-offset: 4px; border-radius: 2px; }
  p.rp-hint { position: relative; }
  p.rp-hint::before { content: 'Write, or press / to add a block'; position: absolute; opacity: .4; pointer-events: none; }
  .rp-chip { display: inline-block; padding: .125rem .5rem; border: 1px dashed currentColor; border-radius: 4px; font: 500 .75rem/1.5 ui-monospace, monospace; opacity: .6; white-space: nowrap; overflow: hidden; max-width: 100%; text-overflow: ellipsis; }
  [data-rp-root] rp-inline { cursor: pointer; }
  [data-rp-root] rp-inline:hover { outline: 1px dashed currentColor; outline-offset: 2px; }
  [data-rp-root] a { cursor: text; }
  [data-rp-root] pre code { display: block; min-height: 1.5em; cursor: text; }
  /* A diagram shows its code only while someone writes in it. The caret can still go there. */
  [data-rp-root] pre[data-rp-diagram] { white-space: normal; }
  [data-rp-root] pre[data-rp-diagram] code { white-space: pre; }
  [data-rp-root] pre[data-rp-diagram] > [data-rp-chrome] { cursor: pointer; }
  [data-rp-root] pre[data-rp-diagram] > .rp-mistake { margin-top: .75rem; color: #d3202f; font: 500 .875rem/1.5 system-ui, sans-serif; }
  [data-rp-root] pre[data-rp-diagram="drawn"]:not(:focus-within) { padding: 0; border: 0; background: none; box-shadow: none; }
  [data-rp-root] pre[data-rp-diagram="drawn"]:not(:focus-within) code { position: absolute; width: 1px; height: 1px; min-height: 0; padding: 0; overflow: hidden; clip-path: inset(50%); }
  [data-rp-root] figure.code-frame, [data-rp-root] [data-rp-md] { cursor: default; }
  [data-rp-root] details > summary { cursor: pointer; }
  /* Every panel is open, to write in. */
  [data-rp-root] :is(.tabs, .tab, .tab-panel) { display: block; }
  [data-rp-root] .tab > label { display: block; min-height: 0; padding: .75rem 0 .25rem; border: 0; font-weight: 600; cursor: text; }
  .toc, nav.toc { pointer-events: auto; }
  @media (prefers-reduced-motion: no-preference) { .rp-new { animation: rp-in .18s ease-out; } }
  @keyframes rp-in { from { opacity: 0; transform: translateY(4px); } }
`;

// ---- Loading -------------------------------------------------------------

/** Gives up on the page that is being loaded. */
let stopLoading = null;

/** Show the page of a document. Resolves to true when its content is in place, false when another page took its turn. */
async function openPage(path, body, titles) {
  stopLoading?.(false);
  let limit;
  const loaded = await new Promise((done) => {
    stopLoading = done;
    limit = setTimeout(done, 30000, null);
    frame.onload = () => { if (new URLSearchParams(frame.contentWindow.location.search).get('path') === path) done(true); };
    // Setting `src` would add a step to the browser's history, and Back would then change only the frame.
    frame.contentWindow.location.replace(location.origin + '/_redpen/edit/page?path=' + encodeURIComponent(path));
  });
  clearTimeout(limit);
  if (loaded === null) throw new Error('The page did not load.');
  if (!loaded) return false;
  stopLoading = null;
  // Going back, a browser may load the frame once more on its own, which leaves a page without its text.
  frame.onload = () => { if (page !== frame.contentDocument) app.revive(); };
  page = frame.contentDocument;
  let mark = findMark(page);
  if (!mark) {
    // No page of the site shows this document, so edit it on a plain one.
    page.body.innerHTML = '<main style="max-width:44rem;margin:3rem auto;padding:0 1.5rem;font:1.0625rem/1.65 system-ui,sans-serif"></main>';
    mark = page.createComment('');
    page.body.firstChild.append(mark);
  }
  const holder = mark.parentElement;
  if (isAlone(mark) && holder !== page.body) {
    root = holder;
    root.textContent = '';
  } else {
    root = page.createElement('div');
    mark.replaceWith(root);
  }
  root.dataset.rpRoot = '';
  root.contentEditable = 'true';
  root.spellcheck = true;
  root.setAttribute('role', 'textbox');
  root.setAttribute('aria-multiline', 'true');
  root.setAttribute('aria-label', 'Page content');
  root.setAttribute('aria-description', 'Press Escape, then Tab, to leave the text.');
  const style = page.createElement('style');
  style.textContent = PAGE_STYLE + NOTE_STYLE + (app.site.formulas ?? '') + (app.site.diagrams ?? '');
  page.head.append(style);
  fillPage(body);
  bindTitles(titles);
  listen();
  return true;
}

/** Underline the links of the page that lead nowhere. As a style, this never gets into the text. */
function markLinks(links) {
  let style = page.getElementById('rp-broken');
  if (!style) {
    style = page.createElement('style');
    style.id = 'rp-broken';
    page.head.append(style);
  }
  style.textContent = links.map((link) => '[data-rp-root] a[href="' + CSS.escape(link) + '"]').join(', ') + (links.length ? ' { text-decoration: underline wavy #d3202f !important; }' : '');
}

function findMark(doc) {
  const walker = doc.createTreeWalker(doc.documentElement, 128);
  while (walker.nextNode()) if (walker.currentNode.data === 'redpen:content') return walker.currentNode;
  return null;
}

function fillPage(body) {
  blocksById.clear();
  blocksById.definitions = body.blocks.some((block) => block.kind === 'hidden' && /^\s*\[/.test(block.src));
  region = { first: body.blocks[0]?.gap ?? '\n', tail: /\n$/.test(body.tail) ? body.tail : body.tail + '\n' };
  // Only a file that ends without a newline keeps doing so.
  if (body.blocks.length && body.tail === '') region.tail = '';
  root.replaceChildren(...buildBlocks(body.blocks));
  settle();
  numberNotes();
}

/** Whether an element holds nothing but the mark for the content. */
const isAlone = (mark) => [...mark.parentElement.childNodes].every((node) => node === mark || (node.nodeType === 3 && !node.data.trim()));

/** Elements for blocks from the server. */
function buildBlocks(blocks) {
  let previous;
  return blocks.map((block) => {
    const element = buildBlock(block);
    const id = String(nextId++);
    element.dataset.rpId = id;
    const info = { src: block.src, gap: block.gap, previous, tag: element.tagName, style: writingStyle(block.src) };
    if (block.inner) {
      info.first = block.inner.blocks[0]?.gap ?? '\n';
      info.tail = block.inner.tail || '\n';
      if (!block.inner.blocks.length) info.first = info.tail = '\n';
      if (block.kind === 'note') {
        if (!block.inner.blocks.length) info.first = '';
        info.tail = '';
      }
    }
    blocksById.set(id, info);
    openLines(element);
    info.pristine = plainBlock(element, styleOf(info));
    previous = id;
    return element;
  });
}

function buildBlock(block) {
  const template = page.createElement('template');
  template.innerHTML = block.html;
  // A page must not lead this view to another one: that page would run its scripts next to the editor.
  for (const meta of template.content.querySelectorAll('meta[http-equiv]')) {
    meta.setAttribute('data-rp-http-equiv', meta.getAttribute('http-equiv'));
    meta.removeAttribute('http-equiv');
  }
  let nodes = [...template.content.childNodes].filter((node) => node.nodeType === 1 || (node.nodeType === 3 && node.data.trim()));
  const single = nodes.length === 1 && nodes[0].nodeType === 1 && nodes[0].tagName !== 'RP-INLINE';
  let element = single ? nodes[0] : page.createElement('div');
  if (!single) element.append(...nodes);
  element = page.adoptNode(element);
  showDiagrams(element);
  for (const piece of element.querySelectorAll('rp-inline')) piece.dataset.rpDrawing = drawingOf(piece.innerHTML);
  if (block.kind === 'shortcode' || block.kind === 'note') {
    element.contentEditable = 'false';
    if (block.kind === 'note') element.dataset.rpNote = block.note;
    else {
      element.dataset.rpName = block.name;
      element.dataset.rpAttrs = JSON.stringify(block.attrs);
      bindTexts(element, block);
    }
    const slot = element.querySelector('rp-slot');
    if (block.open !== undefined && slot) {
      const host = slot.parentElement;
      for (const sibling of [...host.childNodes]) {
        if (sibling === slot) continue;
        if (sibling.nodeType === 1) {
          sibling.dataset.rpChrome = '';
          sibling.contentEditable = 'false';
        } else if (sibling.nodeType === 3 && sibling.data.trim()) {
          const wrap = page.createElement('span');
          wrap.dataset.rpChrome = '';
          sibling.replaceWith(wrap);
          wrap.append(sibling);
        }
      }
      host.dataset.rpHost = '';
      host.contentEditable = 'true';
      element.dataset.rpOpen = block.open;
      element.dataset.rpClose = block.close;
      const inner = buildBlocks(block.inner.blocks);
      slot.replaceWith(...(inner.length ? inner : [emptyParagraph()]));
      if (element.tagName === 'DETAILS') element.open = true;
    } else {
      element.dataset.rpMd = block.src;
      if (block.kind === 'shortcode') element.dataset.rpDrawing = drawingOf(block.html);
    }
  } else if (block.kind === 'raw' || block.kind === 'source' || block.kind === 'hidden') {
    if (single && block.kind !== 'raw') {
      const wrap = page.createElement('div');
      wrap.append(element);
      element = wrap;
    }
    element.dataset.rpMd = block.src;
    element.dataset.rpKind = block.kind;
    element.contentEditable = 'false';
    if (block.kind === 'hidden' || !element.textContent.trim() && !element.querySelector('img,video,svg,iframe,hr')) {
      const chip = page.createElement('span');
      chip.className = 'rp-chip';
      chip.textContent = block.kind === 'hidden' && /^\s*\[/.test(block.src) ? 'Link targets' : block.src.trim().slice(0, 80);
      element.append(chip);
    }
  } else if (block.kind === 'code') {
    const fence = /^\s*?(?<![ \t]{4})(`{3,}|~{3,})([^\r\n]*)(\r?)/.exec(block.src);
    element.dataset.rpInfo = fence ? fence[2] : '';
    // Undo keeps the page as HTML, which has no such character.
    if (fence?.[3]) element.dataset.rpCr = '';
    if (fence) setFence(element, fence[1]);
  } else if (element.tagName === 'DIV' && block.kind !== 'table') {
    // Markup this version of the app does not know stays as it is.
    element.dataset.rpMd = block.src;
    element.contentEditable = 'false';
  }
  prepare(element, block.src);
  markSpaces(element);
  return element;
}

/** Mark the hard spaces that the file has, as browsers make others. */
function markSpaces(element) {
  if (!element.textContent.includes(NBSP)) return;
  const walker = page.createTreeWalker(element, 4);
  while (walker.nextNode()) {
    const text = walker.currentNode;
    if (text.data.includes(NBSP) && !text.parentElement?.closest('pre, [data-rp-md], [data-rp-chrome], [data-rp-text]')) text.data = text.data.replace(/\xa0\u{fe0d}?/gu, NBSP + KEPT);
  }
}

/** Let people type the title and the like of a component where they see them. */
function bindTexts(element, block) {
  const fields = componentOf(block.name)?.fields ?? [];
  const leaves = [element, ...element.querySelectorAll('*')].filter((node) => !node.children.length && node.textContent.trim() && node.namespaceURI === page.documentElement.namespaceURI);
  for (const [name, value] of Object.entries(block.attrs)) {
    const field = fields.find((one) => one.name === name);
    if (field?.kind !== 'text' || typeof value !== 'string' || !value.trim()) continue;
    // Words that show up twice could be either field.
    const found = leaves.filter((node) => node.textContent === value);
    if (found.length !== 1 || found[0] === element || found[0].closest('button, script, style, pre') || Object.values(block.attrs).filter((other) => other === value).length > 1) continue;
    // A text of its own only starts inside something that cannot be edited.
    const text = page.createElement('span');
    text.append(...found[0].childNodes);
    found[0].append(text);
    found[0].contentEditable = 'false';
    text.dataset.rpText = name;
    text.setAttribute('contenteditable', 'plaintext-only');
    text.setAttribute('role', 'textbox');
    text.setAttribute('aria-label', field.label);
  }
}

/** Make the parts of a rendered block that need it editable. Code in a list or quote gets its first line from `src`. */
function prepare(element, src) {
  const codes = isCode(element) ? [element] : [...element.querySelectorAll('pre, figure.code-frame')].filter((code) => !code.parentElement.closest('figure.code-frame'));
  const fences = codes.some((code) => code.dataset.rpInfo === undefined) && src !== undefined ? fencesIn(src, codes) : null;
  for (const [i, code] of codes.entries()) {
    if (code.closest('[data-rp-md]')) continue;
    code.contentEditable = 'false';
    const inner = codeOf(code);
    inner.setAttribute('contenteditable', 'plaintext-only');
    inner.spellcheck = false;
    if (code.dataset.rpInfo === undefined) {
      if (fences) {
        const { fence, info, line, bare } = fences[i];
        Object.assign(code.dataset, { rpInfo: info, rpFrom: info, rpLine: line });
        setFence(code, fence);
        if (bare) code.dataset.rpBare = '';
      } else {
        const language = /language-(\S+)/.exec((code.querySelector('code') ?? inner).className)?.[1] ?? '';
        const title = code.querySelector('figcaption')?.textContent;
        code.dataset.rpInfo = [language, title && 'title=' + quoted(title)].filter(Boolean).join(' ');
        code.dataset.rpGuess = '';
      }
    }
  }
  for (const box of element.querySelectorAll('input[type="checkbox"]')) box.disabled = false;
  for (const image of element.querySelectorAll('img')) image.draggable = false;
}

function emptyParagraph() {
  const p = page.createElement('p');
  p.append(page.createElement('br'));
  return p;
}

/** Keep somewhere to type, and show the hint in an empty paragraph. */
function settle() {
  if (!root) return;
  for (const host of [root, ...root.querySelectorAll('[data-rp-host]')]) {
    if (![...host.children].some((child) => child.dataset.rpChrome === undefined)) host.append(emptyParagraph());
  }
  // Somewhere to write below a block that takes no text, or keeps its own, but above the footnotes at the end.
  const last = [...root.children].findLast((element) => element.dataset.rpNote === undefined);
  if (!last) root.prepend(emptyParagraph());
  else if (takesNoText(last)) last.after(emptyParagraph());
}

/** What counts although it has no text. */
const THINGS = 'img, video, audio, iframe, svg, hr, [data-rp-md], [data-rp-open]';
const hasThings = (node) => node.nodeType !== 3 && node.querySelector(THINGS) !== null;
/** Whether there is nothing to see here but line breaks. */
const isBare = (node) => !node.textContent.replace(HOLDERS, '').trim() && !hasThings(node);
const isEmpty = (element) => element.tagName === 'P' && isBare(element) && !element.querySelector('input');

function hint() {
  const block = caretBlock();
  for (const old of root.querySelectorAll('.rp-hint')) if (old !== block) { old.classList.remove('rp-hint'); if (!old.className) old.removeAttribute('class'); }
  if (block?.tagName === 'P') {
    block.classList.toggle('rp-hint', isEmpty(block));
    if (!block.className) block.removeAttribute('class');
  }
}

// ---- Title and lead ------------------------------------------------------

/** Edit the title and description where the theme shows them. `known` has what they can be on the page. */
function bindTitles(known) {
  const free = [...page.querySelectorAll('h1, p, h2')].filter((node) => !root.contains(node) && !node.closest('nav, footer, aside, li'));
  const same = (node, field) => node.textContent.trim() && known.some((one) => plainLine(one[field]) === plainLine(node.textContent));
  const title = free.find((node) => node.tagName === 'H1' && same(node, 'title')) ?? free.find((node) => same(node, 'title'));
  const lead = free.find((node) => node.tagName === 'P' && same(node, 'description'));
  for (const [node, field, label] of [[title, 'title', 'Untitled'], [lead, 'description', 'Description']]) {
    if (!node) continue;
    node.dataset.rpTitle = label;
    // The name of the file is no title. What says so goes as soon as someone writes.
    if (field === 'title' && isUntitled(app.doc)) node.textContent = '';
    node.dataset.rpField = field;
    node.setAttribute('contenteditable', 'plaintext-only');
    node.setAttribute('role', 'textbox');
    node.setAttribute('aria-label', field === 'title' ? 'Title' : 'Description');
  }
}

/** Show a field that changed elsewhere, such as in the details. */
function showField(field, text) {
  const node = page?.querySelector('[data-rp-field="' + field + '"]');
  if (node && node.textContent !== text && page.activeElement !== node) node.textContent = text;
}

/** The same, also for someone who is in the field: it changed in the file, and their next letter saves all of it. */
function forceField(field, text) {
  const node = page?.querySelector('[data-rp-field="' + field + '"]');
  if (!node || node.textContent === text) return;
  const inside = page.activeElement === node;
  node.textContent = text;
  if (inside) { selection().selectAllChildren(node); selection().collapseToEnd(); }
}

/** A short name for what the server drew. It is on the component itself, as undo puts the page back from HTML. */
const drawingOf = (html) => String([...html].reduce((sum, letter) => (Math.imul(sum, 31) + letter.codePointAt(0)) | 0, html.length));

/** Counts the questions, so that only the last one is heard. */
let redraws = 0;
/** Whether someone is in the middle of a letter, such as in Japanese. */
let composing = false;
/** Elements that can show what was made for another of them. */
const BOXES = /^(DIV|SECTION|ARTICLE|ASIDE|FIGURE|HEADER|FOOTER|NAV|P)$/;

/** Put a new drawing into the element of a component. */
function putDrawing(element, made) {
  const shine = ['rp-picked', 'rp-new'].filter((name) => element.classList.contains(name));
  for (const { name } of [...element.attributes]) if (name !== 'data-rp-id') element.removeAttribute(name);
  for (const { name, value } of made.attributes) element.setAttribute(name, value);
  if (shine.length) element.classList.add(...shine);
  element.replaceChildren(...made.childNodes);
}

/**
 * Draw the site's own components again whose templates changed, such as when a hook wrote them. Forms, menus and drags
 * hold on to the element of a component, so it stays and only what is in it changes. One that holds text of the page
 * keeps its drawing until the page is opened again, and so does one that this element can't show.
 */
async function redrawComponents() {
  const here = root;
  const turn = ++redraws;
  const inline = (element) => element.tagName === 'RP-INLINE';
  // Those inside the drawing of another one come with it, and a block of HTML stays as it is.
  const all = () => [...here.querySelectorAll('[data-rp-name][data-rp-md], rp-inline[data-rp-md]:not([data-rp-note], [data-rp-formula])')].filter((element) => (inline(element) || componentOf(element.dataset.rpName)?.custom) && !element.parentElement.closest('[data-rp-md]'));
  const sources = (wanted) => [...new Set(all().filter((element) => inline(element) === wanted).map((element) => element.dataset.rpMd))];
  // What is in a line stands in an item of a list, where HTML of every kind can be.
  const lines = sources(true).filter((md) => !md.includes('\n')).map((md) => '- x ' + md).join('\n');
  const alone = sources(false).join('\n\n');
  if (!lines && !alone) return;
  const { blocks } = await rendered(lines + '\n\n' + alone);
  if (turn !== redraws || root !== here || !here.isConnected || app.viewing || composing) return;
  const drawn = new Map(blocks.filter((block) => block.kind === 'shortcode' && block.open === undefined).map((block) => [block.src, block]));
  const pieces = new Map(blocks.filter((block) => block.kind !== 'shortcode').flatMap((block) => [...buildBlock(block).querySelectorAll('rp-inline')]).map((piece) => [piece.dataset.rpMd, piece]));
  let different = false;
  for (const element of all()) {
    const fresh = drawn.get(element.dataset.rpMd);
    const made = inline(element) ? pieces.get(element.dataset.rpMd)?.cloneNode(true) : fresh && buildBlock(fresh);
    // An empty piece in a line is one that the browser took apart, such as a box in a paragraph.
    if (!made || element.dataset.rpDrawing === made.dataset.rpDrawing || inline(element) && !(element.innerHTML && made.innerHTML)) continue;
    if (element.tagName !== made.tagName && !(BOXES.test(element.tagName) && BOXES.test(made.tagName))) continue;
    // Someone is typing in its title. It is drawn again with the next change.
    const caret = selection().anchorNode;
    if (element.contains(caret) && elementAt(caret).closest('[data-rp-text]')) continue;
    // Undo reads the page from HTML, where a box would fall out of a paragraph and become text of the page.
    let block = element;
    while (block.parentElement !== here) block = block.parentElement;
    const trial = block.cloneNode(true);
    putDrawing(block === element ? trial : trial.querySelectorAll('*')[[...block.querySelectorAll('*')].indexOf(element)], made.cloneNode(true));
    const again = page.createElement('template');
    again.innerHTML = trial.outerHTML;
    if (again.innerHTML !== trial.outerHTML) continue;
    putDrawing(element, made);
    different = true;
  }
  // The newest step of undo is the page as it is now.
  if (different && past.length) past[past.length - 1] = { ...past.at(-1), html: root.innerHTML };
}

/** The page as the site shows it now, or null when it can't. */
async function renderedPage(path) {
  const response = await fetch('/_redpen/edit/page?path=' + encodeURIComponent(path));
  const text = await response.text();
  return response.ok ? new DOMParser().parseFromString(text, 'text/html') : null;
}

const plainLine = (text) => text.trim().replace(/\s+/g, ' ');

/** What a page tells search engines in place of a description. Only its template knows. Empty when that is the description, one of those in `known`. */
function standIn(rendered, known) {
  const text = plainLine(rendered.querySelector('meta[name="description"]')?.content ?? '');
  return known.some((one) => plainLine(one.description) === text) ? '' : text;
}

/** Take over everything around the content from a new rendering: date, tags, contents and so on. */
function refreshAround(fresh, titles) {
  if (!root?.isConnected || app.viewing) return;
  let there = findMark(fresh);
  let here = root;
  if (!there) return;
  // The same element that `openPage` took for the content.
  if (there.parentElement !== fresh.body && isAlone(there)) there = there.parentElement;
  while (here !== page.body && there && there !== fresh.body) {
    const mine = here.parentElement;
    const theirs = there.parentElement;
    if (!theirs || mine.tagName !== theirs.tagName) return;
    const busy = [...mine.children].some((child) => child !== here && child.contains(page.activeElement) && page.activeElement !== page.body);
    if (!busy) {
      const before = [];
      const after = [];
      let side = before;
      for (const node of [...theirs.childNodes]) {
        if (node === there) side = after;
        else side.push(page.importNode(node, true));
      }
      for (const node of [...mine.childNodes]) if (node !== here) node.remove();
      here.before(...before);
      here.after(...after);
    }
    here = mine;
    there = theirs;
  }
  bindTitles(titles);
}

// ---- Selection -----------------------------------------------------------

const selection = () => page.getSelection();
const elementAt = (node) => node?.nodeType === 1 ? node : node?.parentElement;

/** The block a node is in: a child of the page content or of a container. */
function blockAt(node) {
  let element = elementAt(node);
  if (!element || !root.contains(element) || element === root) return null;
  while (element.parentElement && element.parentElement !== root && element.parentElement.dataset.rpHost === undefined) element = element.parentElement;
  return element.dataset.rpChrome !== undefined ? blockAt(element.parentElement) : element;
}

function caretBlock() {
  const range = caretRange();
  return range ? blockAt(range.startContainer) : null;
}

/** A range of its own. In Firefox, one from cloneRange can still delete up to where the selection ended. */
function copyOf({ startContainer, startOffset, endContainer, endOffset }) {
  const range = page.createRange();
  range.setStart(startContainer, startOffset);
  range.setEnd(endContainer, endOffset);
  return range;
}

function caretRange() {
  const current = page?.getSelection();
  if (!current?.rangeCount || !root.contains(current.anchorNode)) return null;
  const range = current.getRangeAt(0);
  if (current.rangeCount > 1) {
    // Firefox selects the cells of a table one by one.
    const cells = [0, current.rangeCount - 1].map((i) => { const one = current.getRangeAt(i); return elementAt(one.startContainer.childNodes[one.startOffset] ?? one.startContainer); });
    range.setStart(cells[0], 0);
    range.setEnd(cells[1], cells[1].childNodes.length);
    current.removeAllRanges();
    current.addRange(range);
  }
  return withinBlock(range);
}

const TEXT_BLOCKS = 'p, h1, h2, h3, h4, h5, h6, li, td, th, pre';

/**
 * A triple click selects up to the start of the next block, and so can dragging and Shift+Down. Nothing of that
 * block is selected, so nothing should happen to it: end the range where the last selected thing ends.
 */
function withinBlock(range) {
  if (range.collapsed) return range;
  const { startContainer, endContainer, endOffset } = range;
  const walker = page.createTreeWalker(root, 5);
  let node = endContainer;
  let to = endOffset;
  if (node.nodeType === 1) {
    const next = node.childNodes[endOffset];
    if (!next) while (node.lastChild) node = node.lastChild;
    walker.currentNode = node = next ?? node;
    to = next ? 0 : Infinity;
  } else walker.currentNode = node;
  const block = elementAt(node === root ? null : node)?.closest(TEXT_BLOCKS);
  const start = page.createRange();
  start.setStart(startContainer, range.startOffset);
  for (; node && node !== root; node = walker.previousNode(), to = Infinity) {
    const first = node === startContainer ? range.startOffset : 0;
    if (start.comparePoint(node, node.nodeType === 3 ? Math.min(to, node.length) : 0) < 0) break;
    const parent = elementAt(node);
    if (!root.contains(parent) || parent.closest('[data-rp-chrome]')) continue;
    if (node.nodeType === 3 ? !node.data.slice(first, to).replace(HOLDERS, '').trim() : !to || !node.matches('img, br, hr, rp-inline, [contenteditable="false"]')) continue;
    if (block && parent.closest(TEXT_BLOCKS) === block) return range;
    const own = copyOf(range);
    if (node.nodeType === 3) own.setEnd(node, Math.min(to, node.length));
    else if (node.tagName === 'BR') own.setEndBefore(node);
    else own.setEndAfter(node);
    return own;
  }
  // Only the line break after a text is selected, or an empty block.
  const from = elementAt(startContainer).closest(TEXT_BLOCKS);
  if (from && from !== block && isEmpty(from)) { const own = copyOf(range); own.collapse(true); return own; }
  return range;
}

/** Make the selection what `caretRange` says, before the browser itself changes what is selected. */
function trimSelection() {
  const range = caretRange();
  if (!range || range.collapsed && selection().isCollapsed) return;
  const real = selection().getRangeAt(0);
  if (real.endContainer === range.endContainer && real.endOffset === range.endOffset) return;
  const ends = [range.startContainer, range.startOffset, range.endContainer, range.endOffset];
  const backward = selection().anchorNode === real.endContainer && selection().anchorOffset === real.endOffset;
  selection().setBaseAndExtent(...(backward ? [ends[2], ends[3], ends[0], ends[1]] : ends));
}

/** A triple click takes the text it was on, and nothing of the block after it. */
function keepToBlock(event) {
  const block = event.detail >= 3 && root.contains(event.target) && event.target.closest(TEXT_BLOCKS);
  const current = selection();
  const own = event.detail >= 3 && event.target.closest?.('[data-rp-text]');
  if (own) return current.selectAllChildren(own);
  if (!block || !current.rangeCount) return;
  const range = current.getRangeAt(0);
  if (!block.contains(range.startContainer)) return;
  const list = [...block.children].find((child) => /^[UO]L$/.test(child.tagName));
  const end = list ? [...block.childNodes].indexOf(list) : block.childNodes.length;
  // Before a component that has a title, Chrome selects nothing at all.
  if (range.collapsed) { if (!block.matches('pre') && !isEmpty(block)) current.setBaseAndExtent(block, 0, block, end); return; }
  if (!block.contains(range.endContainer)) current.setBaseAndExtent(range.startContainer, range.startOffset, block, end);
}

function placeCaret(node, atEnd = false) {
  const host = elementAt(node)?.closest('[contenteditable="true"], [contenteditable="plaintext-only"]');
  host?.focus({ preventScroll: true });
  const range = page.createRange();
  range.selectNodeContents(node);
  range.collapse(!atEnd);
  selection().removeAllRanges();
  selection().addRange(range);
  // A space at the start of a line that was split has to be seen to stay.
  const first = !atEnd && node.nodeType === 1 && lineAt(node) === node && node.tagName !== 'PRE' && !checkboxOf(node) ? piecesOf(node)[0] : null;
  if (first?.nodeType === 3 && /^ \S/.test(first.data)) first.replaceData(0, 1, NBSP);
}

/** Put the caret where typing into this block makes sense. */
function enterBlock(element, atEnd = false) {
  const host = element.dataset.rpOpen !== undefined ? hostOf(element) : null;
  if (host) {
    const inner = blocksIn(host);
    return enterBlock(atEnd ? inner.at(-1) : inner[0], atEnd);
  }
  if (isCode(element)) return placeCaret(codeOf(element), atEnd);
  if (element.contentEditable === 'false' || element.tagName === 'HR') return pick(element);
  if (element.tagName === 'TABLE') return placeCaret(element.rows[0].cells[0], true);
  const text = deepText(element, atEnd);
  placeCaret(text ?? (element.matches(TEXT_BLOCKS) ? element : element.querySelector(TEXT_BLOCKS) ?? element), text ? atEnd : false);
  repairCaret();
}

function deepText(element, atEnd) {
  const walker = page.createTreeWalker(element, 4);
  let found = null;
  while (walker.nextNode()) {
    if (!walker.currentNode.data.trim()) continue;
    found = walker.currentNode;
    if (!atEnd) break;
  }
  return found;
}

const blocksIn = (parent) => [...parent.children].filter((child) => child.dataset.rpChrome === undefined);

/** Whether only empty space lies between the caret and the start (or end) of element. */
function caretAtEdge(range, element, end = false) {
  const probe = page.createRange();
  probe.selectNodeContents(element);
  if (end) probe.setStart(range.endContainer, range.endOffset);
  else probe.setEnd(range.startContainer, range.startOffset);
  const piece = probe.cloneContents();
  return !piece.textContent.replace(HOLDERS, '').trim() && !piece.querySelector('img, rp-inline');
}

/** The block picked as a whole, such as an image or a card. */
let picked = null;

function pick(element) {
  if (picked === element) return;
  picked?.classList.remove('rp-picked');
  if (picked && !picked.className) picked.removeAttribute('class');
  picked = element;
  if (picked) {
    picked.classList.add('rp-picked');
    selection().removeAllRanges();
    page.body.focus();
    root.blur();
  }
  canvas.onSelect(picked);
}

// ---- Undo ----------------------------------------------------------------

const past = [];
const future = [];
let typing = 0;
/** Reads and writes what else an undo step covers. */
const memory = { read: () => null, write: () => {}, fresh: () => {} };

function pathTo(node, offset) {
  // The page is written out as text and read again, which joins texts next to each other and drops empty ones.
  const spots = (parent, end) => {
    let count = 0;
    let length = 0;
    for (const child of [...parent.childNodes].slice(0, end)) {
      if (child.nodeType !== 3) { count += 1; length = 0; } else if (child.length) { if (!length) count += 1; length += child.length; }
    }
    return { count, length };
  };
  const path = [];
  let at = offset;
  if (node.nodeType === 3 || node.childNodes[offset - 1]?.nodeType === 3) {
    const text = node.nodeType === 3 ? node : node.childNodes[offset - 1];
    const parent = text.parentNode;
    const { count, length } = spots(parent, [...parent.childNodes].indexOf(text));
    const inside = text === node ? offset : text.length;
    if (length + inside || text.length) { path.unshift(length ? count - 1 : count); at = length + inside; } else at = count;
    node = parent;
  } else at = spots(node, offset).count;
  for (; node !== root; node = node.parentNode) path.unshift(spots(node.parentNode, [...node.parentNode.childNodes].indexOf(node)).count);
  return [path, at];
}

const nodeAt = (path) => path.reduce((node, index) => node?.childNodes[index], root);

function snapshot() {
  const range = caretRange();
  return {
    at: Date.now(),
    html: root.innerHTML,
    extra: memory.read(),
    caret: range && [pathTo(range.startContainer, range.startOffset), pathTo(range.endContainer, range.endOffset)],
  };
}

function resetHistory() {
  past.length = future.length = 0;
  past.push(snapshot());
  typing = 0;
}

/** Record a change. Runs of typing become one step. */
function remember(kind = 'change') {
  const now = Date.now();
  const step = snapshot();
  const merge = kind === 'typing' && typing > now - 700 && past.length > 1;
  typing = kind === 'typing' ? (merge ? typing : now) : 0;
  memory.fresh();
  if (merge) past[past.length - 1] = step;
  else past.push(step);
  if (past.length > 300) past.shift();
  future.length = 0;
}

/** Put the caret where `snapshot` found it. */
function putCaret(place) {
  if (!place || !root) return;
  const [[from, startAt], [to, endAt]] = place;
  const [start, end] = [nodeAt(from), nodeAt(to)];
  if (start && end) {
    elementAt(start).closest('[contenteditable="true"], [contenteditable="plaintext-only"]')?.focus({ preventScroll: true });
    try { selection().setBaseAndExtent(start, startAt, end, endAt); } catch { /* the caret is lost, the text is not */ }
  }
}

function restore(step) {
  picked = null;
  root.innerHTML = step.html;
  for (const node of root.querySelectorAll('.rp-picked, .rp-new')) node.classList.remove('rp-picked', 'rp-new');
  memory.write(step.extra);
  numberNotes();
  drawNotes();
  typing = 0;
  putCaret(step.caret);
  canvas.onSelect(null);
  canvas.onChange();
  // This step may be older than a template.
  redrawComponents().catch(() => {});
  redrawDiagrams();
}

function undo() {
  if (past.length < 2) return;
  future.push({ ...past.pop(), undone: Date.now() });
  restore(past.at(-1));
}

function redo() {
  if (!future.length) return;
  const step = future.pop();
  past.push({ ...step, at: Date.now() });
  restore(step);
}

/** After any change to the page: tidy up, record it, and tell the app. */
function changed(kind) {
  tidy();
  settle();
  numberNotes(true);
  hint();
  remember(kind);
  canvas.onChange();
}

/** Lists that began as the end of another one: they join it again when what came between is gone. */
const cutFrom = new WeakMap();
const originOf = (list) => { while (cutFrom.has(list)) list = cutFrom.get(list); return list; };

/** Undo what browsers add on their own when lines are joined. */
function tidy() {
  for (const span of root.querySelectorAll('span[style], font')) {
    if (span.closest('[data-rp-md], [data-rp-chrome], pre')) continue;
    // Chrome puts text in one where a whole code word was deleted, with the caret in it.
    keepCaret(() => span.replaceWith(...span.childNodes));
  }
  for (const node of root.querySelectorAll('p[style], li[style], h2[style], h3[style], h4[style], strong[style], em[style], code[style], a[style]')) {
    if (!node.closest('[data-rp-md], [data-rp-chrome]')) node.removeAttribute('style');
  }
  for (const list of root.querySelectorAll('ul, ol')) if (!list.closest('[data-rp-md]') && !listItems(list).length) list.replaceWith(...(isBare(list) ? [] : list.childNodes));
  for (const list of root.querySelectorAll('ul, ol')) {
    const above = list.previousElementSibling;
    if (above && cutFrom.has(list) && above.tagName === list.tagName && originOf(list) === originOf(above)) keepCaret(() => { above.append(...list.childNodes); list.remove(); });
  }
  for (const div of root.querySelectorAll(':scope > div:not([data-rp-id]):not([data-rp-md]):not([data-rp-open])')) {
    if ([...div.childNodes].some(isBlock)) div.replaceWith(...div.childNodes);
    else rename(div, 'p');
  }
}

function rename(element, tag) {
  const range = caretRange();
  const marks = range && element.contains(range.startContainer) ? [range.startContainer, range.startOffset] : null;
  const next = page.createElement(tag);
  next.append(...element.childNodes);
  element.replaceWith(next);
  if (marks) {
    const node = marks[0] === element ? next : marks[0];
    selection().collapse(node, Math.min(marks[1], node.nodeType === 3 ? node.length : node.childNodes.length));
  }
  return next;
}

// ---- Inline formatting ---------------------------------------------------

function textNodesIn(range) {
  const top = range.commonAncestorContainer;
  if (top.nodeType === 3) return [top];
  const walker = page.createTreeWalker(top, 4);
  const nodes = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (range.intersectsNode(node) && node.data && !node.parentElement.closest('[data-rp-md], [data-rp-chrome], pre')) nodes.push(node);
  }
  return nodes;
}

const TAG_GROUPS = { strong: 'strong, b', em: 'em, i', del: 'del, s, strike', code: 'code', kbd: 'kbd', a: 'a' };

/** Text nodes that are exactly the selected text, split where the selection begins and ends. */
function selectedText() {
  const range = caretRange();
  if (!range || range.collapsed) return [];
  let nodes = textNodesIn(range);
  const { startContainer, startOffset, endContainer, endOffset } = range;
  nodes = nodes.map((node) => {
    let from = node === startContainer ? startOffset : 0;
    const to = node === endContainer ? endOffset : node.length;
    if (from >= to) return null;
    if (to < node.length) node.splitText(to);
    return from > 0 ? node.splitText(from) : node;
  }).filter((node) => node && root.contains(node) && blockAt(node));
  if (nodes.length) selection().setBaseAndExtent(nodes[0], 0, nodes.at(-1), nodes.at(-1).length);
  return nodes;
}

function isMarked(tag) {
  const range = caretRange();
  if (!range) return false;
  const nodes = range.collapsed ? [range.startContainer] : textNodesIn(range).filter((node) => node.data.trim());
  return nodes.length > 0 && nodes.every((node) => elementAt(node).closest(TAG_GROUPS[tag]) && root.contains(elementAt(node).closest(TAG_GROUPS[tag])));
}

/** Lift node out of the nearest wrapper, splitting the wrapper around it. */
function liftOut(node, wrapper) {
  const range = page.createRange();
  range.setStartBefore(wrapper);
  range.setEndBefore(node);
  const before = range.extractContents().firstChild;
  wrapper.before(before);
  let inner = node;
  while (inner.parentNode !== wrapper) inner = inner.parentNode;
  wrapper.before(inner);
  // A mark around nothing goes; line breaks in it stay.
  for (const side of [before, wrapper]) if (!side.textContent && !hasThings(side)) side.replaceWith(...side.querySelectorAll('br'));
}

function toggleMark(tag, attributes = {}) {
  const range = caretRange();
  if (!range) return;
  if (range.collapsed) {
    const wrapper = elementAt(range.startContainer).closest(TAG_GROUPS[tag]);
    if (wrapper && root.contains(wrapper)) {
      const after = page.createTextNode('\u{200b}');
      wrapper.after(after);
      selection().collapse(after, 1);
    } else {
      const mark = page.createElement(tag);
      mark.append('\u{200b}');
      range.insertNode(mark);
      selection().collapse(mark.firstChild, 1);
    }
    return;
  }
  const on = isMarked(tag);
  const nodes = selectedText();
  for (const node of nodes) {
    let wrapper = elementAt(node).closest(TAG_GROUPS[tag]);
    while (wrapper && root.contains(wrapper)) {
      if (!on && tag !== 'a') break;
      liftOut(node, wrapper);
      wrapper = elementAt(node).closest(TAG_GROUPS[tag]);
    }
    if (!on && !(wrapper && root.contains(wrapper))) {
      const mark = page.createElement(tag);
      for (const [name, value] of Object.entries(attributes)) mark.setAttribute(name, value);
      node.replaceWith(mark);
      mark.append(node);
      const previous = mark.previousSibling;
      if (previous?.nodeType === 1 && previous.matches(TAG_GROUPS[tag]) && (tag !== 'a' || previous.getAttribute('href') === attributes.href)) {
        previous.append(...mark.childNodes);
        mark.remove();
      }
    }
  }
  if (nodes.length) selection().setBaseAndExtent(nodes[0], 0, nodes.at(-1), nodes.at(-1).length);
  changed();
}

function clearMarks() {
  const nodes = selectedText();
  for (const node of nodes) {
    let wrapper;
    while ((wrapper = elementAt(node).closest('strong, b, em, i, del, s, strike, code, kbd, a')) && root.contains(wrapper)) liftOut(node, wrapper);
  }
  if (nodes.length) selection().setBaseAndExtent(nodes[0], 0, nodes.at(-1), nodes.at(-1).length);
  changed();
}

// ---- Blocks --------------------------------------------------------------

/** The lines of text in a block, as fragments. */
function linesOf(element) {
  const take = (node) => {
    const piece = page.createDocumentFragment();
    piece.append(...[...node.childNodes].filter((child) => !(child.nodeType === 1 && (/^[UO]L$/.test(child.tagName) || child.tagName === 'INPUT'))));
    return piece;
  };
  if (element.tagName === 'UL' || element.tagName === 'OL') {
    return listItems(element).flatMap((item) => {
      const nested = [...item.children].filter((child) => /^[UO]L$/.test(child.tagName));
      const blocks = [...item.children].filter((child) => isBlock(child) && !nested.includes(child));
      return [...(blocks.length ? blocks.flatMap(linesOf) : [take(item)]), ...nested.flatMap(linesOf)];
    });
  }
  if (element.tagName === 'BLOCKQUOTE') return blocksIn(element).flatMap(linesOf);
  if (isCode(element)) return codeOf(element).textContent.replace(/\n$/, '').split('\n').map((line) => page.createTextNode(line));
  return [take(element)];
}

/** A line as the text of a code block, with pictures and components as their Markdown. */
function asCode(line) {
  if (line.nodeType === 3) return line.data;
  for (const thing of line.querySelectorAll(THINGS)) thing.replaceWith(inlineMarkdown([thing]));
  for (const gap of line.querySelectorAll('br')) gap.replaceWith(gap.nextSibling?.data?.startsWith('\n') ? '' : '\n');
  // In code, a hard space is a mistake that is not seen.
  return line.textContent.replaceAll(NBSP, ' ').replace(HOLDERS, '').replace(/\n$/, '');
}

const TURNABLE = 'p, h1, h2, h3, h4, h5, h6, ul, ol, blockquote, pre, figure.code-frame';

/** Change what kind of block this is, keeping its text. */
function turnInto(element, kind) {
  if (!element?.matches(TURNABLE)) return element;
  const inline = (line) => line.textContent || hasThings(line) || line.querySelector?.('br') ? [line] : [page.createElement('br')];
  const make = (tag, ...content) => {
    const node = page.createElement(tag);
    node.append(...content);
    return node;
  };
  if (kind === 'code') {
    const text = linesOf(element).map(asCode).join('\n');
    const code = newCode('', text);
    element.replaceWith(code);
    placeCaret(codeOf(code), true);
    changed();
    return code;
  }
  const lines = linesOf(element);
  let made;
  if (kind === 'ul' || kind === 'ol' || kind === 'todo') {
    const list = make(kind === 'ol' ? 'ol' : 'ul', ...lines.map((line) => {
      const item = make('li', ...inline(line));
      if (kind === 'todo') item.prepend(checkbox(), ' ');
      return item;
    }));
    made = [list];
  } else if (kind === 'quote') {
    made = [make('blockquote', ...lines.map((line) => make('p', ...inline(line))))];
  } else {
    made = lines.map((line) => make(kind, ...inline(line)));
  }
  element.replaceWith(...made);
  enterBlock(made[0], true);
  changed();
  return made[0];
}

function checkbox() {
  const box = page.createElement('input');
  box.type = 'checkbox';
  return box;
}

function newCode(info, text) {
  const pre = page.createElement('pre');
  const code = page.createElement('code');
  code.textContent = text + '\n';
  pre.append(code);
  pre.dataset.rpInfo = info;
  prepare(pre);
  return pre;
}

function newTable(columns = 3, rows = 2) {
  const table = page.createElement('table');
  const row = (tag) => '<tr>' + ('<' + tag + '><br></' + tag + '>').repeat(columns) + '</tr>';
  table.innerHTML = '<thead>' + row('th') + '</thead><tbody>' + row('td').repeat(rows) + '</tbody>';
  return table;
}

/** Insert elements at the caret: in place of an empty paragraph, else after the current block. The caret goes along, or stays. */
function insertBlocks(elements, near = caretBlock() ?? picked, stay = false) {
  if (!elements.length) return;
  if (near && isEmpty(near) && !(stay && near.contains(caretRange()?.startContainer))) near.replaceWith(...elements);
  else if (near) near.after(...elements);
  else root.append(...elements);
  for (const element of elements) element.classList.add('rp-new');
  settle();
  if (!stay) {
    enterBlock(elements[0]);
    elements[0].scrollIntoView({ block: 'nearest' });
  }
  changed();
  setTimeout(() => {
    for (const element of elements) {
      element.classList.remove('rp-new');
      if (!element.className) element.removeAttribute('class');
    }
  }, 250);
}

function removeBlock(element) {
  const next = sibling(element, 1) ?? sibling(element, -1);
  if (picked === element) picked = null;
  element.remove();
  settle();
  if (next?.isConnected) enterBlock(next, false);
  canvas.onSelect(picked);
  changed();
}

function sibling(element, step) {
  let node = element;
  do node = step > 0 ? node.nextElementSibling : node.previousElementSibling; while (node && node.dataset.rpChrome !== undefined);
  return node;
}

function moveBlock(element, step) {
  const other = sibling(element, step);
  if (!other) return;
  const range = caretRange();
  const keep = range && element.contains(range.startContainer) && [range.startContainer, range.startOffset, range.endContainer, range.endOffset];
  if (step > 0) other.after(element);
  else other.before(element);
  if (keep) selection().setBaseAndExtent(...keep);
  element.scrollIntoView({ block: 'nearest' });
  changed();
}

function duplicateBlock(element) {
  const copy = element.cloneNode(true);
  copy.classList.remove('rp-picked');
  if (!copy.className) copy.removeAttribute('class');
  element.after(copy);
  enterBlock(copy);
  changed();
}

// ---- Lists ---------------------------------------------------------------

function splitItem(item, range) {
  if (!range.collapsed) range.deleteContents();
  // A caret can be in a picture, and splitting there would make two of it.
  if (range.startContainer.nodeName === 'IMG') { range.setStartBefore(range.startContainer); range.collapse(true); }
  const rest = page.createRange();
  rest.selectNodeContents(item);
  rest.setStart(range.startContainer, range.startOffset);
  const next = page.createElement('li');
  next.append(rest.extractContents());
  if (checkboxOf(item)) next.prepend(checkbox(), ' ');
  const bare = (node) => isBare(node) && !node.querySelector('br, input');
  for (const side of [item, next]) {
    // The split leaves empty bold and links behind, which would count as text.
    for (const mark of [...side.querySelectorAll('strong, b, em, i, a, code, del, s, mark, sub, sup')].reverse()) if (mark.closest('li') === side && !mark.closest('pre') && bare(mark)) mark.remove();
    for (const p of side.querySelectorAll(':scope > p')) if (bare(p)) p.replaceChildren(page.createElement('br'));
    const lead = [...side.childNodes].filter((node) => !(node.nodeType === 1 && /^[UO]L$/.test(node.tagName)));
    if (!lead.some((node) => node.textContent.replace(HOLDERS, '').trim() || node.nodeType === 1 && node.tagName !== 'INPUT')) {
      const last = lead.at(-1);
      const inner = side.querySelector(':scope > ul, :scope > ol');
      // The empty line has to be above a list inside.
      if (inner) inner.before(page.createElement('br'));
      else if (last) last.after(page.createElement('br'));
      else side.prepend(page.createElement('br'));
    }
  }
  item.after(next);
  const first = next.querySelector(':scope > p') ?? next;
  // Not the empty text before a list inside: the browser would write into that list.
  const spot = [...first.childNodes].find((node) => node.nodeType === 3 ? node.data.includes(NBSP) || node.data.replace(HOLDERS, '').trim() : node.nodeType === 1 && node.tagName !== 'INPUT');
  if (spot?.nodeType === 3) selection().collapse(spot, 0);
  else if (spot && !/^(BR|IMG|RP-INLINE)$/.test(spot.tagName)) placeCaret(spot);
  else selection().collapse(first, spot ? [...first.childNodes].indexOf(spot) : 0);
}

function indentItem(item) {
  const previous = item.previousElementSibling;
  if (!previous) return false;
  let list = [...previous.children].find((child) => /^[UO]L$/.test(child.tagName));
  if (!list) {
    list = page.createElement(item.parentElement.tagName);
    previous.append(list);
  }
  keepCaret(() => list.append(item));
  return true;
}

/** Whether there is text among these parts of an item, or a picture, a line break, or the like. */
const holdsOwn = (nodes) => nodes.some((node) => node.nodeType === 1 ? !/^([UO]L|INPUT)$/.test(node.tagName) : node.textContent.replace(HOLDERS, '').trim());

function outdentItem(item) {
  const list = item.parentElement;
  const after = [...list.children].slice([...list.children].indexOf(item) + 1);
  const outer = list.parentElement.closest('li');
  const caret = caretRange();
  const before = caret?.startContainer === item && [...item.childNodes].slice(0, caret.startOffset);
  let first;
  keepCaret(() => {
    if (outer && root.contains(outer)) {
      if (after.length) {
        const rest = page.createElement(list.tagName);
        rest.append(...after);
        item.append(rest);
      }
      // An empty item needs a line above the list inside: the browser would write into that list.
      if (!holdsOwn([...item.childNodes])) item.insertBefore(page.createElement('br'), item.querySelector(':scope > ul, :scope > ol'));
      outer.after(item);
    } else {
      // Out of the list altogether.
      const nested = [...item.children].filter((child) => isBlock(child));
      const loose = [...item.childNodes].filter((child) => !nested.includes(child) && child.tagName !== 'INPUT');
      const made = [];
      if (holdsOwn(loose)) {
        const p = page.createElement('p');
        p.append(...loose);
        made.push(p);
      } else if (!holdsOwn(nested)) made.push(emptyParagraph());
      made.push(...nested);
      if (after.length) {
        const rest = list.cloneNode(false);
        rest.append(...after);
        made.push(rest);
        cutFrom.set(rest, list);
      }
      list.after(...made);
      item.remove();
      first = made[0];
    }
    if (!list.children.length) list.remove();
  });
  // The caret of an empty item is in the item itself, which is gone.
  if (first && before) selection().collapse(first, before.filter((node) => node.parentNode === first).length);
}

function keepCaret(work) {
  const range = caretRange();
  const spot = range && [range.startContainer, range.startOffset, range.endContainer, range.endOffset];
  work();
  if (!spot) return;
  if (spot[0].isConnected && spot[2].isConnected) selection().setBaseAndExtent(...spot);
  else settle();
}

// ---- Typing --------------------------------------------------------------

/** Text from the start of the block to the caret. */
function textBefore(block, range) {
  const probe = page.createRange();
  probe.selectNodeContents(block);
  probe.setEnd(range.startContainer, range.startOffset);
  return probe.toString().replace(HOLDERS, '');
}

/** Turn "## " and the like at the start of a paragraph into what they mean. */
function blockShortcut(block, range) {
  const typed = textBefore(block, range).replaceAll(NBSP, ' ');
  // After a picture it is no marker.
  const probe = page.createRange();
  probe.setStart(elementAt(range.startContainer).closest('li') ?? block, 0);
  probe.setEnd(range.startContainer, range.startOffset);
  if (hasThings(probe.cloneContents())) return false;
  const item = elementAt(range.startContainer).closest('li');
  if (item && block.contains(item)) {
    // The list goes on by itself, so a marker typed out of habit is dropped.
    const start = textBefore(item, range).replaceAll(NBSP, ' ').trimStart();
    const task = /^\[ ?\] $/.test(start);
    if (!task && !(block.tagName === 'UL' ? /^[-*+] $/ : /^\d+[.)] $/).test(start) || checkboxOf(item)) return false;
    const node = range.startContainer;
    if (node.nodeType !== 3 || range.startOffset < start.length) return false;
    node.deleteData(range.startOffset - start.length, start.length);
    if (task) item.prepend(checkbox(), ' ');
    if (!node.data) {
      const gap = page.createElement('br');
      node.replaceWith(gap);
      selection().collapse(gap.parentNode, [...gap.parentNode.childNodes].indexOf(gap));
    }
    changed();
    return true;
  }
  if (block.tagName !== 'P') return false;
  const kind = { '# ': 'h2', '## ': 'h2', '### ': 'h3', '#### ': 'h4', '- ': 'ul', '* ': 'ul', '+ ': 'ul', '> ': 'quote', '[] ': 'todo', '[ ] ': 'todo' }[typed] ?? (/^\d{1,3}[.)] $/.test(typed) ? 'ol' : null);
  if (!kind) return false;
  const start = page.createRange();
  start.selectNodeContents(block);
  start.setEnd(range.startContainer, range.startOffset);
  start.deleteContents();
  const list = turnInto(block, kind);
  if (kind === 'ol' && parseInt(typed, 10) > 1) list.setAttribute('start', parseInt(typed, 10));
  const target = list.querySelector('li, p') ?? list;
  if (!target.textContent.trim()) selection().collapse(target, kind === 'todo' ? 2 : 0);
  else placeCaret(deepText(target) ?? target);
  return true;
}

const INLINE_SHORTCUTS = [
  [/(?:^|[^*\w])\*\*([^*\s](?:[^*]*[^*\s])?)\*\*$/, 'strong', 2],
  [/(?:^|[^_\w])__([^_\s](?:[^_]*[^_\s])?)__$/, 'strong', 2],
  [/(?:^|[^*\w])\*([^*\s](?:[^*]*[^*\s])?)\*$/, 'em', 1],
  [/(?:^|[^_\w])_([^_\s](?:[^_]*[^_\s])?)_$/, 'em', 1],
  [/(?:^|[^~])~~([^~\s](?:[^~]*[^~\s])?)~~$/, 'del', 2],
  [/(?:^|[^`])`([^`]+)`$/, 'code', 1],
];

/** Turn **bold** and the like into formatting when the last mark is typed. */
function inlineShortcut(range) {
  const node = range.startContainer;
  if (node.nodeType !== 3 || elementAt(node).closest('code, pre')) return false;
  const text = node.data.slice(0, range.startOffset);
  const make = (from, to, element, content) => {
    const part = page.createRange();
    part.setStart(node, from);
    part.setEnd(node, to);
    part.deleteContents();
    element.textContent = content;
    part.insertNode(element);
    const after = page.createTextNode('\u{200b}');
    element.after(after);
    selection().collapse(after, 1);
    return true;
  };
  for (const [pattern, tag, size] of INLINE_SHORTCUTS) {
    const match = pattern.exec(text);
    if (match) return make(text.length - match[1].length - size * 2, text.length, page.createElement(tag), match[1]);
  }
  const formula = hasFormulas() && /(?:^|[^$\\])\$([^\s$`](?:[^$`]*[^\s$`\\])?)\$$/.exec(text);
  if (formula) {
    const source = '$' + formula[1] + '$';
    const mark = page.createElement('rp-inline');
    make(text.length - source.length, text.length, mark, '');
    const piece = newFormula(source);
    mark.replaceWith(piece);
    drawFormula(piece).catch(canvas.onNotDrawn);
    return true;
  }
  const note = /\[\^([^\s[\]]+)\]$/.exec(text);
  if (note) {
    // A pattern such as [^a-z] is text, unless a footnote has that name.
    if (!/^\d+$/.test(note[1]) && !noteNames().some((name) => noteKey(name) === noteKey(note[1]))) return false;
    const piece = newPiece(note[1]);
    make(text.length - note[0].length, text.length, piece, '');
    piece.replaceWith(newPiece(note[1]));
    return true;
  }
  const link = /(!?)\[([^\]]*)\]\(([^()\s]+)\)$/.exec(text);
  if (link) {
    const element = page.createElement(link[1] ? 'img' : 'a');
    element.setAttribute(link[1] ? 'src' : 'href', link[3]);
    if (link[1]) element.setAttribute('alt', link[2]);
    return make(text.length - link[0].length, text.length, element, link[1] ? '' : link[2] || link[3]);
  }
  return false;
}

function onInput(event) {
  if (clearing) return;
  const field = event.target.closest?.('[data-rp-field]');
  // Browsers leave a line break behind in an emptied line, which hides the hint.
  if (field && !field.textContent.trim()) field.replaceChildren();
  if (field) return canvas.onTitle(field.dataset.rpField, field.textContent.replace(/\s*\n\s*/g, ' '));
  const own = event.target.closest?.('[data-rp-text]');
  if (own) return onOwnText(own);
  const range = caretRange();
  if (!range) return changed('typing');
  if (event.inputType === 'insertText') easeSpaces();
  const block = blockAt(range.startContainer);
  if (event.inputType === 'insertText' && block && !isCode(block)) {
    const before = event.data === ' ' && blockShortcut(block, range);
    if (before) return;
    if (/[*_~`)\]$]/.test(event.data ?? '') && inlineShortcut(range)) return changed();
    if (event.data === '/' && /(^|\s)\/$/.test(textBefore(block, range)) && !elementAt(range.startContainer).closest('code, a')) {
      changed('typing');
      return canvas.onSlash(block, range);
    }
  }
  changed(event.inputType?.startsWith('insertText') || event.inputType?.startsWith('deleteContent') || event.inputType === 'insertCompositionText' ? 'typing' : 'change');
}

/** The title and the like of a component changed on the page: its tag says so too. */
function onOwnText(node) {
  const element = node.closest('[data-rp-name]');
  // Browsers leave a line break behind in an emptied line.
  if (!node.textContent) node.replaceChildren();
  const attributes = { ...attributesOf(element), [node.dataset.rpText]: node.textContent.replace(/\s*\n\s*/g, ' ').trim() };
  element.dataset.rpAttrs = JSON.stringify(attributes);
  element.dataset[element.dataset.rpOpen === undefined ? 'rpMd' : 'rpOpen'] = openTag(element.dataset.rpName, attributes);
  canvas.onOwnText(element, node.dataset.rpText, attributes[node.dataset.rpText]);
  changed('typing');
}

function onOwnTextKey(event, node) {
  const element = node.closest('[data-rp-name]');
  const range = caretRange();
  if (event.key === 'Enter' || event.key === 'ArrowDown' && !event.shiftKey && !event.metaKey && caretAtEdge(range, node, true)) {
    event.preventDefault();
    // On to the text of the component, or to what stands below it.
    if (element.dataset.rpOpen !== undefined && blocksIn(hostOf(element))[0].compareDocumentPosition(node) & 2) return enterBlock(element);
    if (event.key === 'ArrowDown' && sibling(element, 1)) return enterBlock(sibling(element, 1));
    return writeAfter(element);
  }
  if (event.key === 'ArrowUp' && !event.shiftKey && !event.metaKey && caretAtEdge(range, node)) {
    const previous = sibling(element, -1);
    if (previous) { event.preventDefault(); enterBlock(previous, true); }
  } else if (event.key === 'Escape') {
    event.preventDefault();
    pick(element);
  } else if (event.key === ' ' && node.closest('summary')) {
    // A space would open and close it.
    event.preventDefault();
    page.execCommand('insertText', false, ' ');
  }
  return undefined;
}

/** Put the caret behind a block that takes no text: in the empty paragraph there, or in a new one. */
function writeAfter(element) {
  const block = blockAt(element) ?? element;
  if (picked) pick(null);
  if (block !== element && block.textContent.replace(HOLDERS, '').trim()) {
    // It stands in the middle of a text.
    const range = page.createRange();
    range.setStartAfter(element);
    elementAt(range.startContainer).closest('[contenteditable="true"]').focus({ preventScroll: true });
    selection().removeAllRanges();
    selection().addRange(range);
    return;
  }
  const next = sibling(block, 1);
  const p = next && isEmpty(next) ? next : emptyParagraph();
  if (p !== next) { block.after(p); placeCaret(p); changed(); } else placeCaret(p);
}

/** Whether the next Tab leaves the text, after Escape. */
let leaving = false;

/** Tab belongs to lists, tables, and code, so Escape first tells it to go to the next part of the window. */
function onLeave(event) {
  if (leaving && event.key === 'Tab') {
    leaving = false;
    event.preventDefault();
    canvas.onLeave(event.shiftKey);
    return true;
  }
  if (event.key !== 'Shift') leaving = false;
  return false;
}

function onKey(event) {
  const field = event.target.closest?.('[data-rp-field]');
  if (field) {
    if (event.key === 'Enter' || event.key === 'ArrowDown' && field.dataset.rpField === 'description') {
      event.preventDefault();
      const next = field.dataset.rpField === 'title' && page.querySelector('[data-rp-field="description"]');
      if (next) placeCaret(next, true);
      else enterBlock(blocksIn(root)[0]);
    }
    return;
  }
  if (onLeave(event)) return;
  if (picked) return onPickedKey(event);
  if (event.isComposing) return;
  const own = event.target.closest?.('[data-rp-text]');
  if (own) return onOwnTextKey(event, own);
  let range = caretRange();
  let cleared = false;
  if (!range) return;
  if (/^(Backspace|Delete)$/.test(event.key)) return onDelete(event, event.key === 'Delete');
  if (event.key.length === 1 || event.key === 'Enter') range = repairCaret() ?? range;
  const within = elementAt(range.startContainer).closest('td, th');
  // In a cell, Enter only goes to the one below.
  const moves = within && root.contains(within) && within.contains(range.endContainer) && !event.shiftKey && !event.metaKey && !event.ctrlKey;
  if (event.key === 'Enter' && !range.collapsed && !moves) {
    const apart = staysInParts(range);
    clearSelection();
    // The two texts are apart as it is.
    if (apart) { event.preventDefault(); return changed(); }
    range = caretRange();
    if (!range) return;
    cleared = true;
  }
  const block = blockAt(range.startContainer);
  if (!block) return;
  const item = elementAt(range.startContainer).closest('li');
  const cell = elementAt(range.startContainer).closest('td, th');
  const inside = (node) => node && root.contains(node) && (block === node || block.contains(node));

  if (isCode(block) || elementAt(range.startContainer).closest('pre')) return onCodeKey(event, block, range);

  if (event.key === 'Escape') {
    leaving = true;
    return canvas.onLeaving();
  }
  if (event.key === 'Tab') {
    event.preventDefault();
    if (inside(cell)) return moveCell(cell, event.shiftKey ? -1 : 1);
    if (inside(item)) {
      if (event.shiftKey) outdentItem(item);
      else if (!indentItem(item)) return;
      changed();
    }
    return;
  }
  if (event.key === 'Enter' && !event.shiftKey && !event.metaKey && !event.ctrlKey) {
    if (inside(cell)) {
      event.preventDefault();
      const row = cell.parentElement;
      const table = cell.closest('table');
      const next = table.rows[row.rowIndex + 1];
      if (next) placeCaret(next.cells[cell.cellIndex], true);
      else { changeTable(table, 'row-after', cell); }
      return;
    }
    if (inside(item)) {
      event.preventDefault();
      const own = [...item.childNodes].filter((node) => !(node.nodeType === 1 && /^[UO]L$/.test(node.tagName)));
      // An empty item leaves its list, but not one that was emptied just now.
      if (!cleared && !own.some((node) => !isBare(node) || node.nodeType === 1 && node.matches(THINGS)) && !item.querySelector(':scope > ul, :scope > ol')) outdentItem(item);
      else splitItem(item, range);
      return changed();
    }
    if (block.tagName === 'P' && !hasThings(block)) {
      const text = block.textContent.replace(HOLDERS, '').trim();
      const fence = /^(?:`{3}|~{3})\s*([\w+#.-]*)$/.exec(text);
      if (fence) {
        event.preventDefault();
        const code = newCode(fence[1], '');
        block.replaceWith(code);
        placeCaret(codeOf(code));
        return changed();
      }
      if (/^(-{3,}|\*{3,}|_{3,})$/.test(text)) {
        event.preventDefault();
        const rule = page.createElement('hr');
        block.replaceWith(rule);
        const after = emptyParagraph();
        rule.after(after);
        placeCaret(after);
        return changed();
      }
    }
    // An empty last line leaves the quote or container.
    const line = elementAt(range.startContainer).closest('p');
    const quote = line?.parentElement;
    if (line && isEmpty(line) && quote !== root && (quote.tagName === 'BLOCKQUOTE' || quote.dataset.rpHost !== undefined) && !sibling(line, 1) && sibling(line, -1)) {
      event.preventDefault();
      const outer = quote.tagName === 'BLOCKQUOTE' ? quote : quote.closest('[data-rp-open]');
      outer.after(line);
      placeCaret(line);
      return changed();
    }
    if (/^H[1-6]$/.test(block.tagName)) {
      event.preventDefault();
      if (!root.contains(block) || !block.contains(range.startContainer)) return changed();
      if (cleared && isBare(block)) {
        // Nothing of the heading is left to begin a new line after.
        const line = emptyParagraph();
        block.replaceWith(line);
        placeCaret(line);
        return changed();
      }
      const rest = page.createRange();
      rest.selectNodeContents(block);
      rest.setStart(range.startContainer, range.startOffset);
      const p = page.createElement('p');
      const tail = rest.extractContents();
      p.append(tail);
      dropMarks(p);
      dropMarks(block);
      if (isBare(p)) p.replaceChildren(page.createElement('br'));
      if (isBare(block)) {
        // Enter before a heading makes room above it.
        block.append(...p.childNodes);
        block.before(emptyParagraph());
        placeCaret(block);
      } else {
        block.after(p);
        placeCaret(p);
      }
      return changed();
    }
  }
  if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && range.collapsed && !event.shiftKey && !event.altKey) {
    const step = event.key === 'ArrowDown' ? 1 : -1;
    const near = sibling(block, step);
    if (near && takesNoText(near) && caretAtEdge(range, block, step > 0) && !inside(cell)) {
      event.preventDefault();
      enterBlock(near, step < 0);
    }
  }
}

/** Text from outside never joins these: pictures, rules, tables, and components, which have a text of their own. */
const takesNoText = (element) => element.contentEditable === 'false' || element.dataset.rpOpen !== undefined || element.tagName === 'HR' || element.tagName === 'TABLE';

function onCodeKey(event, block, range) {
  const code = elementAt(range.startContainer).closest('pre')?.querySelector('code') ?? codeOf(block);
  if (event.key.toLowerCase() === 'a' && (event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey) {
    // First the code, and with the next press the page.
    event.preventDefault();
    const all = !code.textContent.trim() || range.toString().trim() === code.textContent.trim();
    selection().selectAllChildren(all ? root : code);
  } else if (event.key === 'Tab') {
    event.preventDefault();
    page.execCommand('insertText', false, '  ');
  } else if (event.key === 'Escape') {
    leaving = true;
    canvas.onLeaving();
  } else if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
    event.preventDefault();
    leaveCode(block);
  } else if (event.key === 'ArrowDown' && range.collapsed && caretAtEdge(range, code, true) && !textAfter(code, range).includes('\n\n')) {
    event.preventDefault();
    leaveCode(block);
  } else if (event.key === 'ArrowRight' && range.collapsed && !event.shiftKey && !textAfter(code, range).trim() && !textAfter(code, range).includes('\n\n')) {
    event.preventDefault();
    leaveCode(block);
  } else if ((event.key === 'ArrowUp' && !textBefore(code, range).includes('\n') || event.key === 'ArrowLeft' && !event.shiftKey && !textBefore(code, range)) && range.collapsed) {
    const previous = sibling(block, -1);
    if (previous) {
      event.preventDefault();
      enterBlock(previous, true);
    }
  }
}

function textAfter(element, range) {
  const probe = page.createRange();
  probe.selectNodeContents(element);
  probe.setStart(range.endContainer, range.endOffset);
  return probe.toString();
}

function leaveCode(block) {
  let next = sibling(block, 1);
  if (!next) {
    next = emptyParagraph();
    block.after(next);
  }
  enterBlock(next);
}

function onPickedKey(event) {
  const element = picked;
  if (event.metaKey || event.ctrlKey) return;
  // Typing goes on after it, so that nothing typed is lost.
  if (event.key.length === 1 || event.key === 'Process' || event.key === 'Dead') return writeAfter(element);
  if (event.key === 'Tab') {
    event.preventDefault();
    return canvas.onLeave(event.shiftKey);
  }
  if (event.key === 'Backspace' || event.key === 'Delete') {
    event.preventDefault();
    removeBlock(element);
  } else if (event.key === 'Enter') {
    event.preventDefault();
    if (element.matches('rp-inline[data-rp-note]')) return canvas.onNote(element);
    if (element.matches('rp-inline[data-rp-formula]')) return canvas.onFormula(element);
    const block = blockAt(element) ?? element;
    if (block !== element && block.textContent.replace(HOLDERS, '').trim()) return writeAfter(element);
    const p = emptyParagraph();
    block.after(p);
    pick(null);
    placeCaret(p);
    changed();
  } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    if (event.altKey) return;
    event.preventDefault();
    const step = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : -1;
    const next = sibling(blockAt(element) ?? element, step);
    if (next) {
      pick(null);
      enterBlock(next, step < 0);
    }
  } else if (event.key === 'Escape') {
    leaving = true;
    canvas.onLeaving();
  }
}

// ---- Tables --------------------------------------------------------------

function moveCell(cell, step) {
  const table = cell.closest('table');
  const cells = [...table.querySelectorAll('th, td')];
  const next = cells[cells.indexOf(cell) + step];
  if (next) placeCaret(next, true);
  else if (step > 0) changeTable(table, 'row-after', cell);
}

function changeTable(table, action, cell) {
  const row = cell.parentElement;
  const at = cell.cellIndex;
  const blank = (tag, like) => {
    const made = page.createElement(tag);
    made.append(page.createElement('br'));
    if (like?.style.textAlign) made.style.textAlign = like.style.textAlign;
    return made;
  };
  let focus = cell;
  if (action === 'row-after' || action === 'row-before') {
    const made = page.createElement('tr');
    made.append(...[...row.cells].map((like) => blank('td', like)));
    if (row.parentElement.tagName === 'THEAD') {
      const body = table.tBodies[0] ?? table.createTBody();
      body.prepend(made);
    } else if (action === 'row-after') row.after(made);
    else row.before(made);
    focus = made.cells[action === 'row-after' && at === row.cells.length - 1 ? 0 : at];
  } else if (action === 'row-delete') {
    if (row.parentElement.tagName === 'THEAD' || table.rows.length < 3) return;
    focus = (row.nextElementSibling ?? row.previousElementSibling ?? table.rows[0]).cells[at];
    row.remove();
  } else if (action === 'column-after' || action === 'column-before') {
    for (const each of table.rows) {
      const like = each.cells[at];
      like[action === 'column-after' ? 'after' : 'before'](blank(like.tagName));
    }
    focus = row.cells[action === 'column-after' ? at + 1 : at];
  } else if (action === 'column-delete') {
    if (row.cells.length < 2) return;
    for (const each of table.rows) each.cells[at]?.remove();
    focus = row.cells[Math.min(at, row.cells.length - 1)];
  } else {
    for (const each of table.rows) {
      const one = each.cells[at];
      one?.removeAttribute('align');
      if (one) one.style.textAlign = action === 'left' && one.style.textAlign === 'left' ? '' : action;
      if (one && !one.getAttribute('style')) one.removeAttribute('style');
    }
  }
  placeCaret(focus, true);
  changed();
}

/** The server's blocks for some Markdown, with raw HTML where this page allows it. */
const rendered = (markdown, more = {}) => api('render', { markdown, raw_html: app.doc?.fields.raw_html === true, notes: noteNames(), ...more });

/** Replace a block by new Markdown for it. */
async function replaceBlock(element, markdown) {
  const body = await rendered(markdown);
  if (!element.isConnected) return null;
  const made = buildBlocks(body.blocks);
  const elements = made.length ? made : [emptyParagraph()];
  if (picked === element) picked = null;
  element.replaceWith(...elements);
  return elements;
}

// ---- Events --------------------------------------------------------------

function onClick(event) {
  const target = event.target;
  const link = target.closest?.('a[href]');
  if (link) {
    event.preventDefault();
    if (event.metaKey || event.ctrlKey || !root.contains(link)) {
      const fragment = link.getAttribute('href');
      if (fragment.startsWith('#')) page.getElementById(decodeURIComponent(fragment.slice(1)))?.scrollIntoView();
      else canvas.onOpenLink(link.href);
      return;
    }
  }
  const own = target.closest('[data-rp-text]');
  if (own) {
    event.preventDefault();
    pick(null);
    if (own.closest('a')) caretInLink(own, event);
    return;
  }
  if (!root.contains(target)) {
    if (!target.closest?.('[data-rp-field], a, button, input, select, summary')) pick(null);
    return;
  }
  if (target.matches('input[type="checkbox"]') && !target.closest('[data-rp-md]')) {
    target.toggleAttribute('checked', target.checked);
    return changed();
  }
  const image = target.closest('img');
  if (image && !image.closest('[data-rp-md], [data-rp-chrome]')) return pick(image);
  const piece = target.closest('rp-inline');
  const waiting = event.target.closest('section[data-rp-pending]');
  if (waiting && !piece) return drawNote(waiting).then(() => { if (hostOf(waiting).isContentEditable) placeCaret(hostOf(waiting).lastElementChild, true); }).catch((error) => canvas.onNotDrawn(error));
  if (piece?.dataset.rpNote !== undefined) { pick(piece); return canvas.onNote(piece); }
  if (piece?.dataset.rpFormula !== undefined) { pick(piece); return canvas.onFormula(piece); }
  if (piece) return pick(piece);
  const beside = titleBeside(event);
  if (beside) {
    event.preventDefault();
    pick(null);
    placeCaret(beside, true);
    return;
  }
  const fixed = target.closest('[data-rp-md]');
  if (fixed) {
    event.preventDefault();
    return pick(fixed);
  }
  const diagram = target.closest('pre[data-rp-diagram] > [data-rp-chrome]');
  if (diagram) {
    pick(null);
    return placeCaret(codeOf(diagram.parentElement), true);
  }
  if (target.closest('[data-rp-chrome]')) {
    if (target.closest('summary')) event.preventDefault();
    return pick(target.closest('[data-rp-open]'));
  }
  const rule = target.closest('hr');
  if (rule) return pick(rule);
  if (target.dataset.rpOpen !== undefined) return pick(target);
  if (picked) pick(null);
}

/** Firefox does not put the caret where a title inside a link is clicked, and does not select it with three clicks. */
function caretInLink(title, event) {
  if (event.detail >= 3) { selection().selectAllChildren(title); return; }
  if (event.detail !== 1 || event.shiftKey || !selection().isCollapsed) return;
  const spot = page.caretPositionFromPoint?.(event.clientX, event.clientY);
  if (spot && title.contains(spot.offsetNode)) selection().collapse(spot.offsetNode, spot.offset);
}

/** The title of a component on the line that was clicked beside it, or null. */
function titleBeside(event) {
  const open = event.target.closest('[data-rp-chrome], [data-rp-open], [data-rp-md]')?.closest('[data-rp-open], [data-rp-md]');
  const control = event.target.closest('a, button, input, select');
  if (!open) return null;
  return [...open.querySelectorAll('[data-rp-text]')].find((title) => {
    // A link beside the title is not part of it, but a card can be a link as a whole.
    if (title.closest('[data-rp-open], [data-rp-md]') !== open || control && !control.contains(title)) return false;
    const { top, bottom, right } = title.getBoundingClientRect();
    return event.clientY >= top && event.clientY <= bottom && event.clientX >= right;
  }) ?? null;
}

let refreshCode = null;

function listen() {
  page.execCommand('defaultParagraphSeparator', false, 'p');
  // `inert` does not reach into a frame that already has the keyboard.
  for (const type of ['keydown', 'beforeinput', 'cut', 'paste', 'drop']) {
    page.addEventListener(type, (event) => {
      if (!app.blocked) return;
      event.stopImmediatePropagation();
      if (type !== 'keydown') event.preventDefault();
    }, true);
  }
  for (const type of ['keydown', 'beforeinput', 'copy', 'cut', 'paste', 'mouseup']) {
    page.addEventListener(type, (event) => {
      if (root?.isConnected && !(type === 'keydown' && /^(Shift|Control|Alt|Meta|CapsLock|Escape|Arrow.*|Home|End|Page.*)$/.test(event.key))) trimSelection();
    }, true);
  }
  page.addEventListener('mouseup', keepToBlock, true);
  composing = false;
  for (const type of ['compositionstart', 'compositionend']) page.addEventListener(type, () => { composing = type === 'compositionstart'; }, true);
  page.addEventListener('compositionstart', (event) => { if (!isOwnText(event) && (caretRange()?.collapsed ? repairCaret() : clearSelection(true))) remember(); }, true);
  page.addEventListener('input', onInput);
  page.addEventListener('input', () => {
    const pre = elementAt(caretRange()?.startContainer ?? root).closest('pre');
    if (pre && (isDiagram(pre) || pre.dataset.rpDiagram)) drawDiagram(pre);
  });
  page.addEventListener('keydown', (event) => {
    if (!canvas.onShortcut(event)) onKey(event);
  });
  page.addEventListener('click', onClick);
  page.addEventListener('copy', onCopy);
  page.addEventListener('cut', onCopy);
  page.addEventListener('keydown', onPasteKey, true);
  page.addEventListener('paste', onPaste);
  page.addEventListener('beforeinput', onBeforeInput);
  page.addEventListener('selectionchange', () => {
    if (!root?.isConnected) return;
    if (picked && caretRange()) pick(null);
    hint();
    canvas.onCaret();
  });
  page.addEventListener('dragstart', onDragStart);
  page.addEventListener('dragend', () => { dragged = null; });
  page.addEventListener('dragover', (event) => { if (event.dataTransfer.types.includes('Files')) event.preventDefault(); });
  page.addEventListener('drop', (event) => {
    const files = [...event.dataTransfer.files].filter((file) => file.type.startsWith('image/'));
    if (!files.length) return onDropText(event);
    event.preventDefault();
    const spot = page.caretPositionFromPoint?.(event.clientX, event.clientY)?.offsetNode ?? page.elementFromPoint(event.clientX, event.clientY);
    const block = blockAt(spot);
    if (block) enterBlock(block, true);
    canvas.onFiles(files);
  });
  // Color the code again once the caret leaves it.
  page.addEventListener('focusout', (event) => {
    if (event.target.dataset?.rpField === 'title') setTimeout(canvas.onTitleLeft);
    const code = event.target.closest?.('pre, figure.code-frame');
    if (code && root.contains(code)) refreshCode?.(code.closest('figure.code-frame') ?? code);
  });
  page.defaultView.addEventListener('scroll', () => canvas.onScroll(), { passive: true });
  page.addEventListener('mousemove', (event) => canvas.onHover(event));
}
