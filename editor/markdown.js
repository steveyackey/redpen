// Turns edited content back into Markdown.
//
// A block that did not change is saved as the exact text it came from. A changed block is written
// anew, and even then every line of it that still reads the same keeps its original text.

/** What each block was loaded from, by its data-rp-id. */
const blocksById = new Map();

const BLOCK_TAGS = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'BLOCKQUOTE', 'PRE', 'TABLE', 'HR',
  'FIGURE', 'DIV', 'DETAILS', 'SECTION', 'ASIDE', 'ARTICLE', 'HEADER', 'FOOTER', 'MAIN', 'NAV', 'DL', 'FORM', 'ADDRESS']);

/**
 * Browsers do not show a space at the edge of a line, or next to another one, so they and the editor put a hard one
 * there. All of those are saved as spaces. A hard space of the file, or one that was typed, has this mark after it: a
 * variation selector that nothing uses, which the caret and Backspace take as a part of the space.
 */
const KEPT = '\u{fe0d}';
const NBSP = '\xa0';
const plainSpaces = (text) => text.replace(/\xa0\u{fe0d}?| \u{fe0d}/gu, (space) => space.length > 1 ? NBSP : ' ');
/** What is in the text only for the editor: that mark, and zero-width spaces that hold the caret in empty marks. */
const HOLDERS = /[\u{200b}\u{fe0d}]/gu;

const isBlock = (node) => node.nodeType === 1 && (BLOCK_TAGS.has(node.tagName) || (node.dataset?.rpId !== undefined && node.tagName !== 'RP-INLINE'));
const isWord = (char) => /[\p{L}\p{N}]/u.test(char);
// Once the unmarked ones are plain, a hard space is a character like others, also at the edge of a line.
const isSpace = (char) => char === '' || /[^\S\xa0]/.test(char);
const cutStart = (text) => text.replace(/^[^\S\xa0]+/, '');
const cutEnd = (text) => text.replace(/[^\S\xa0]+$/, '');
/** In the page: without the spaces at the start that do not show, or that only the editor needs. */
const cutLead = (text) => text.replace(/^(?:\xa0(?!\u{fe0d})|[^\S\xa0])+/u, '');
const isPunctuation = (char) => char !== '' && !isSpace(char) && !isWord(char);
const lastChar = (text) => [...text.slice(-2)].at(-1) ?? '';
const firstChar = (text) => [...text.slice(0, 2)][0] ?? '';
const entity = (char) => '&#' + char.codePointAt(0) + ';';

function codeSpan(text, cell) {
  text = plainSpaces(text).replace(HOLDERS, '').replace(/\s*\n\s*/g, ' ');
  if (!text) return '';
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const fence = '`'.repeat(longest + 1);
  const pad = /^`|`$/.test(text) || (/^ .* $/.test(text) && text.trim()) ? ' ' : '';
  return fence + pad + (cell ? text.replace(/\|/g, '\\|') : text) + pad + fence;
}

function linkTarget(url, title) {
  const target = url === '' || /[\s<>]/.test(url) || !balanced(url) ? '<' + url.replace(/[<>]/g, encodeURIComponent).replace(/\n/g, ' ') + '>' : url;
  return target + (title ? ' "' + title.replace(/["\\]/g, '\\$&') + '"' : '');
}

function balanced(url) {
  let depth = 0;
  for (const char of url) {
    if (char === '(') depth += 1;
    if (char === ')' && --depth < 0) return false;
  }
  return depth === 0;
}

/** Escape what Markdown would read as formatting, and nothing more. */
function escapeText(text, before, after, context) {
  let out = '';
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const prev = i > 0 ? text[i - 1] : before;
    const next = i + 1 < text.length ? text[i + 1] : after;
    const rest = text.slice(i);
    const starts = prev === '' || prev === '\n';
    if (starts) {
      const number = /^(\d{1,9})([.)])(?=\s|$)/.exec(rest);
      if (number) {
        out += number[1] + '\\' + number[2];
        i += number[0].length - 1;
        continue;
      }
      if (/^(#{1,6}(\s|$)|[-+*](\s|$)|[-=]+[ \t]*(\n|$)|\|?[ \t]*:?-+:?[ \t]*\||>|~~~)/.test(rest)) {
        out += '\\' + char;
        continue;
      }
    }
    let escape = false;
    if (char === '\\') escape = next === '' || next === '\n' || /[!-/:-@[-`{-~]/.test(next);
    else if (char === '`') escape = true;
    else if (char === '*') escape = !(isSpace(prev) && isSpace(next));
    else if (char === '_') escape = !(isSpace(prev) && isSpace(next)) && !(isWord(prev) && isWord(next));
    else if (char === '~') escape = text.indexOf('~') !== text.lastIndexOf('~');
    else if (char === '[') escape = context.definitions || /^\[\^/.test(rest) || (starts && /^\[[ xX]\](\s|$)/.test(rest));
    else if (char === ']') escape = /[([:]/.test(next);
    else if (char === '<') escape = /[A-Za-z/!?]/.test(next) || (prev === '{' && text[i - 2] === '{');
    else if (char === '&') escape = /^&(#\d+|#[xX][\da-fA-F]+|\w+);/.test(rest);
    else if (char === '|') escape = context.cell;
    else if (char === '$') escape = context.dollars && next !== '' && !isSpace(next);
    if (char === NBSP) out += '&nbsp;';
    else out += (escape ? '\\' : '') + char;
  }
  return out;
}

const MARKS = { STRONG: '**', B: '**', EM: '*', I: '*', DEL: '~~', S: '~~', STRIKE: '~~' };

/** Inline content as a list of {type, text}: text still to escape, raw Markdown, or a mark. */
function inlineTokens(nodes, context) {
  const out = [];
  for (const node of nodes) {
    if (node.nodeType === 3) {
      const text = (context.paste ? node.data.replace(/(?<=^|\s)\xa0|\xa0(?=\s|$)/g, ' ') : plainSpaces(node.data)).replace(HOLDERS, '').replace(/[ \t\r]*\n[ \t\r\n]*/g, '\n').replace(/[ \t]+/g, ' ');
      if (text) out.push({ type: 'text', text });
      continue;
    }
    if (node.nodeType === 8) {
      if (!context.paste) out.push({ type: 'raw', text: '<!--' + node.data + '-->' });
      continue;
    }
    if (node.nodeType !== 1) continue;
    const tag = node.tagName;
    if (node.dataset.rpMd !== undefined) {
      if (node.dataset.rpFormula === undefined || texOf(node.dataset.rpMd)) out.push({ type: 'raw', text: context.cell && node.dataset.rpFormula !== undefined ? node.dataset.rpMd.replace(/\|/g, '\\|') : node.dataset.rpMd, formula: node.dataset.rpFormula !== undefined });
    } else if (tag === 'BR') {
      out.push({ type: 'break' });
    } else if (tag === 'CODE' || tag === 'TT' || tag === 'SAMP') {
      const text = codeSpan(node.textContent, context.cell);
      if (text) out.push({ type: 'raw', text });
    } else if (tag === 'KBD') {
      const text = node.textContent.replace(HOLDERS, '').trim();
      if (text) out.push({ type: 'raw', text: '{{< kbd >}}' + text + '{{< /kbd >}}' });
    } else if (tag === 'IMG') {
      const source = node.getAttribute('src') ?? '';
      if (!context.paste || /^https?:/.test(source)) {
        const alt = (node.getAttribute('alt') ?? '').replace(/[[\]\\]/g, '\\$&').replace(/\s*\n\s*/g, ' ');
        out.push({ type: 'raw', text: '![' + alt + '](' + linkTarget(source, node.getAttribute('title')) + ')' });
      }
    } else if (tag === 'A' && node.hasAttribute('href') && !context.link) {
      const inner = trimmed(inlineTokens(node.childNodes, { ...context, link: true }));
      const url = node.getAttribute('href');
      const text = node.textContent;
      if (!inner.tokens.length) continue;
      if (inner.before) out.push({ type: 'text', text: inner.before });
      if (!node.title && (text === url || 'mailto:' + text === url) && /^[a-z][a-z\d+.-]+:[^\s<>]+$/i.test(url)) {
        out.push({ type: 'auto', text });
      } else {
        out.push({ type: 'open', text: '[' }, ...inner.tokens, { type: 'close', text: '](' + linkTarget(url, node.getAttribute('title')) + ')' });
      }
      if (inner.after) out.push({ type: 'text', text: inner.after });
    } else if (MARKS[tag] || (context.paste && pastedMark(node))) {
      const mark = MARKS[tag] ?? pastedMark(node);
      const inside = context.marks ?? [];
      const inner = trimmed(inlineTokens(node.childNodes, { ...context, marks: [...inside, mark] }));
      // Bold in bold is bold, and bold around a line break is only a line break.
      if (inside.includes(mark) || inner.tokens.every((token) => token.type === 'break')) {
        for (const text of [inner.before, inner.tokens, inner.after]) if (text.length) out.push(...(typeof text === 'string' ? [{ type: 'text', text }] : text));
        continue;
      }
      if (inner.before) out.push({ type: 'text', text: inner.before });
      if (inner.tokens.length) {
        const last = out.at(-1);
        // Neighbors with the same mark become one.
        if (last?.type === 'close' && last.mark === mark) out.pop();
        else out.push({ type: 'open', text: mark, mark });
        out.push(...inner.tokens, { type: 'close', text: mark, mark });
      }
      if (inner.after) out.push({ type: 'text', text: inner.after });
    } else if (!context.paste && /^(SCRIPT|STYLE|IFRAME|TEXTAREA|TITLE|XMP|NOEMBED|NOFRAMES)$/.test(tag)) {
      // On a page that allows HTML. What is inside is not Markdown.
      out.push({ type: 'raw', text: asWritten(node.outerHTML) });
    } else if (tag === 'INPUT' || tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEMPLATE') {
      continue;
    } else if (context.paste || tag === 'SPAN' || tag === 'FONT' || tag === 'LABEL' || tag === 'A' && context.link || isBlock(node)) {
      if (isBlock(node) && out.length) out.push({ type: 'text', text: '\n' });
      out.push(...inlineTokens(node.childNodes, context));
    } else {
      // HTML that is allowed on this page.
      const shell = asWritten(node.cloneNode(false).outerHTML);
      const end = '</' + tag.toLowerCase() + '>';
      const closes = shell.endsWith(end);
      out.push({ type: 'raw', text: closes ? shell.slice(0, -end.length) : shell });
      out.push(...inlineTokens(node.childNodes, context));
      if (closes) out.push({ type: 'raw', text: end });
    }
  }
  return out;
}

function pastedMark(node) {
  if (node.tagName !== 'SPAN') return null;
  const { fontWeight, fontStyle } = node.style;
  if (fontWeight === 'bold' || Number(fontWeight) >= 600) return '**';
  return fontStyle === 'italic' ? '*' : null;
}

/** Marks may not start or end with a space, so spaces move outside. */
function trimmed(tokens) {
  let before = '';
  let after = '';
  while (tokens[0]?.type === 'text') {
    const { text } = tokens[0];
    const rest = cutStart(text);
    before += text.slice(0, text.length - rest.length);
    if (rest) { tokens[0] = { type: 'text', text: rest }; break; }
    tokens.shift();
  }
  while (tokens.at(-1)?.type === 'text') {
    const { text } = tokens.at(-1);
    const rest = cutEnd(text);
    after = text.slice(rest.length) + after;
    if (rest) { tokens[tokens.length - 1] = { type: 'text', text: rest }; break; }
    tokens.pop();
  }
  return { before, tokens, after };
}

/** Index of the token that closes the mark opened at start. */
function closing(tokens, start) {
  let depth = 0;
  for (let i = start; i < tokens.length; i += 1) {
    if (tokens[i].mark !== tokens[start].mark) continue;
    depth += tokens[i].type === 'open' ? 1 : -1;
    if (depth === 0) return i;
  }
  return start;
}

/** A formula in a line. A digit right behind it would make it money. */
const isFormula = (token) => token?.type === 'raw' && token.formula;

const lastLine = (text) => text.slice(text.lastIndexOf('\n') + 1);

function inlineMarkdown(nodes, context = {}) {
  let { tokens } = trimmed(inlineTokens(nodes, context));
  while (tokens.at(-1)?.type === 'break') tokens = trimmed(tokens.slice(0, -1)).tokens;
  // Two dollar signs could be taken for a formula. One is money.
  const signs = hasFormulas() && tokens.reduce((n, token) => n + (token.type === 'text' ? token.text.split('$').length - 1 : isFormula(token) ? 2 : 0), 0);
  context = { ...context, dollars: signs > 1 };
  let out = '';
  let afterRaw = false;
  let encodeNext = false;
  tokens.forEach((token, i) => {
    const next = tokens[i + 1];
    if (token.type === 'text') {
      let text = context.oneLine ? token.text.replace(/\n/g, ' ') : token.text;
      if (tokens[i - 1]?.type === 'break') text = cutStart(text);
      if (!text) return;
      const after = !next ? '' : next.type === 'break' ? '\n' : next.type === 'text' ? firstChar(next.text) : '*';
      const before = i === 0 || tokens[i - 1].type === 'break' ? '' : afterRaw ? '*' : lastChar(out);
      const first = firstChar(text);
      let escaped = escapeText(text, before, after, context);
      // A mark that ends in punctuation only closes before something that is not a letter.
      if ((encodeNext && isWord(first)) || (/\d/.test(first) && isFormula(tokens[i - 1]))) escaped = entity(first) + escaped.slice(first.length);
      out += escaped;
      afterRaw = false;
      encodeNext = false;
      return;
    }
    if (token.type === 'break') {
      out = out.trimEnd() + (context.oneLine ? ' ' : '\\\n');
      afterRaw = encodeNext = false;
      return;
    }
    if (token.type === 'auto') {
      const alone = isSpace(lastChar(out)) && (!next || (next.type === 'text' && isSpace(firstChar(next.text))));
      out += alone && /^https?:\/\/[^\s<*_~`|]+[\w/]$/.test(token.text) ? token.text : '<' + token.text + '>';
      afterRaw = true;
      encodeNext = false;
      return;
    }
    if (token.type === 'open' && token.mark === '*') {
      // Next to other asterisks, or where the author writes it so, the underscore form is used.
      const end = closing(tokens, i);
      const outer = tokens[end + 1];
      const free = !isWord(lastChar(out)) && !(outer?.type === 'text' && isWord(firstChar(outer.text)));
      const crowded = lastChar(out) === '*' || next?.mark === '**' || tokens[end - 1]?.mark === '**' || outer?.mark === '**';
      if (free && (crowded || context.underscore)) token.text = tokens[end].text = '_';
    }
    if (token.type === 'open' && token.mark && !afterRaw) {
      const inside = next?.type === 'text' ? firstChar(next.text) : '*';
      const outside = lastChar(out);
      if (isPunctuation(inside) && isWord(outside)) out = out.slice(0, -outside.length) + entity(outside);
    }
    // Behind other text, a line of a formula could start a list. One that can't stays as it is.
    if (isFormula(token) && (context.oneLine ? token.text.includes('\n') : /\n\s*(?:[-+*>#<|_]|=+\s*$|\d+[.)]|~~~|\{\{<)/m.test(token.text)) && (context.oneLine || lastLine(out).trim())) token.text = formulaSource(texOf(token.text), isDisplay(token.text), true);
    encodeNext = token.type === 'close' && !!token.mark && isPunctuation(lastChar(out));
    out += token.text;
    afterRaw = true;
  });
  return out;
}

const listItems = (list) => [...list.children].filter((child) => child.tagName === 'LI');
const checkboxOf = (item) => item.querySelector(':scope > input[type="checkbox"], :scope > p:first-child > input[type="checkbox"], :scope > label > input[type="checkbox"]');

function listMarkdown(list, context) {
  const items = listItems(list);
  const loose = items.some((item) => [...item.children].some((child) => child.tagName === 'P'));
  const ordered = list.tagName === 'OL';
  let number = Number(list.getAttribute('start') ?? 1);
  const inner = { ...context, bullet: ordered ? undefined : context.varied ? (context.bullet === '+' ? '-' : '+') : context.bullet, delimiter: undefined, sameNumber: false };
  const written = items.map((item) => {
    const marker = ordered ? number + (context.delimiter ?? '.') : (context.bullet ?? '-');
    if (!context.sameNumber) number += 1;
    const box = checkboxOf(item);
    const parts = childBlocks(item, inner);
    let text = parts.map((part, i) => {
      if (i === 0) return part.text;
      return (loose || (!parts[i - 1].block && !part.block) ? '\n\n' : '\n') + part.text;
    }).join('');
    if (box) text = (box.hasAttribute('checked') ? '[x] ' : '[ ] ') + text;
    return (marker + ' ' + text.replace(/\n(?=[^\n])/g, '\n' + ' '.repeat(marker.length + 1))).trimEnd();
  });
  // Empty items inside each other would read as a line across the page. The lists inside get another marker, as this
  // one may stand next to a list that has it.
  if (!context.varied && written.some((text) => /^([-*])( \1){2,}$/m.test(text))) return listMarkdown(list, { ...context, varied: true });
  return written.join(loose ? '\n\n' : '\n');
}

/** Children as Markdown, with runs of inline content taken together. */
function childBlocks(parent, context) {
  const parts = [];
  let run = [];
  const flush = () => {
    const text = inlineMarkdown(run, context);
    if (text) parts.push({ text, block: false });
    run = [];
  };
  for (const child of parent.childNodes) {
    if (!isBlock(child)) { run.push(child); continue; }
    flush();
    const text = plainBlock(child, context);
    if (text !== null) parts.push({ text, block: true });
  }
  flush();
  return parts;
}

function tableMarkdown(table, context) {
  const rows = [...table.rows].map((row) => [...row.cells]);
  if (!rows.length) return null;
  const width = Math.max(...rows.map((row) => row.length));
  const line = (cells) => '| ' + Array.from({ length: width }, (_, i) => cells[i] ?? '').join(' | ') + ' |';
  const align = (cell) => {
    const side = cell?.style.textAlign || cell?.getAttribute('align');
    return { left: ':--', center: ':-:', right: '--:' }[side] ?? '---';
  };
  const text = rows.map((row) => line(row.map((cell) => inlineMarkdown(cell.childNodes, { ...context, cell: true, oneLine: true }))));
  text.splice(1, 0, line(Array.from({ length: width }, (_, i) => align(rows[0][i]))));
  return text.join('\n');
}

const isCode = (element) => element.tagName === 'PRE' || element.matches('figure.code-frame');
const codeOf = (element) => element.querySelector('pre code') ?? element.querySelector('pre, code') ?? element;

/** The lines of code that could end its block. */
const endLines = (text, mark) => text.split('\n').filter((line) => (mark === '~' ? /^\s*~{3,}\s*$/ : /^\s*`{3,}\s*$/).test(line));
/** Take the fence of a block from the file. */
function setFence(element, fence) {
  element.dataset.rpFence = fence;
  const known = endLines(codeOf(element).textContent, fence[0]);
  if (known.length) element.dataset.rpKnown = known.join('\n');
}

function codeMarkdown(element) {
  const text = codeOf(element).textContent.replace(HOLDERS, '').replace(/\n$/, '');
  const info = element.dataset.rpInfo ?? (/language-(\S+)/.exec(codeOf(element).className)?.[1] ?? '');
  const written = element.dataset.rpFence ?? '```';
  const mark = written[0];
  // Lines that the file has in this block did not end it. How far a new one may be indented depends on what is around it.
  const known = element.dataset.rpKnown?.split('\n') ?? [];
  const longest = Math.max(2, ...endLines(text, mark).filter((line) => !known.includes(line)).map((line) => line.trim().length));
  const fence = mark.repeat(Math.max(written.length, longest + 1));
  return fence + info + (element.dataset.rpCr === undefined ? '\n' : '\r\n') + text + (text ? '\n' : '') + fence;
}

/**
 * The first lines of the code blocks in a list or quote, in the order of `codes`: `{ fence, info, line, bare }`. Null when
 * they can't be told apart for sure, as with indented code. The site shows no title for a `bare` one.
 */
function fencesIn(src, codes) {
  const lines = src.split('\n');
  const found = [];
  const plain = (line) => line.replace(/^[ \t>]+/, '').trimEnd();
  for (let i = 0; i < lines.length; i += 1) {
    const open = /^((?:[ \t]*(?:>|(?:[-+*]|\d{1,9}[.)])(?=[ \t])))*[ \t]*)(`{3,}(?=[^`]*$)|~{3,})([^\r]*)\r?$/.exec(lines[i]);
    if (!open) continue;
    const [, lead, fence, info] = open;
    const start = i;
    const code = codes[found.length] && codeOf(codes[found.length]).textContent.replace(/\n$/, '').split('\n').map(plain).join('\n');
    const ends = new RegExp('^[ \\t>]*' + fence[0] + '{' + fence.length + ',}[ \\t\\r]*$');
    // A line that looks like the end may be code, so what is in between has to be the code.
    do i += 1; while (i < lines.length && !(ends.test(lines[i]) && lines.slice(start + 1, i).map(plain).join('\n') === code));
    if (code === undefined || (i === lines.length && lines.slice(start + 1).map(plain).join('\n') !== code)) return null;
    found.push({ fence, info, line: start, bare: !/^ {0,3}$/.test(lead) });
  }
  return found.length === codes.length ? found : null;
}

/** The source of a block in which only first lines of code changed: every other character stays. Null when more did. */
function withFirstLines(element, info, context) {
  const codes = [...element.querySelectorAll('[data-rp-line]')].filter((code) => code.dataset.rpInfo !== code.dataset.rpFrom);
  if (!codes.length) return null;
  const now = codes.map((code) => code.dataset.rpInfo);
  for (const code of codes) code.dataset.rpInfo = code.dataset.rpFrom;
  const before = plainBlock(element, context);
  codes.forEach((code, i) => { code.dataset.rpInfo = now[i]; });
  const lines = info.src.split('\n');
  if (before !== info.pristine || !codes.every(({ dataset }) => lines[dataset.rpLine]?.replace(/\r$/, '').endsWith(dataset.rpFence + dataset.rpFrom))) return null;
  codes.forEach(({ dataset }, i) => {
    const line = lines[dataset.rpLine];
    const end = /\r?$/.exec(line).index;
    lines[dataset.rpLine] = line.slice(0, end - dataset.rpFrom.length) + now[i] + line.slice(end);
  });
  return lines.join('\n');
}

const quoted = (text) => '"' + text.replace(/["\\]/g, '\\$&') + '"';

/** The element a container keeps its content in. */
const hostOf = (element) => element.matches('[data-rp-host]') ? element : element.querySelector('[data-rp-host]');

/** HTML as it is in the file. buildBlock renames an attribute that would lead the page away. */
const asWritten = (html) => html.replace(/\sdata-rp-(?=http-equiv=")/g, ' ');

/** One block from its content alone. Null when it is empty. */
function plainBlock(element, context = {}) {
  const tag = element.tagName;
  if (element.dataset.rpMd !== undefined) return element.dataset.rpMd;
  if (element.dataset.rpOpen !== undefined) {
    const info = blocksById.get(element.dataset.rpId) ?? {};
    // Below its first line, a footnote is indented.
    if (element.dataset.rpNote !== undefined) {
      const written = element.dataset.rpPending;
      const mark = element.dataset.rpOpen.trimEnd();
      const text = written === undefined ? regionMarkdown(hostOf(element), info.first ?? '', '', context) : written;
      return (written === undefined && info.first ? mark : mark + ' ') + text.replace(/\n(?=[^\r\n])/g, '\n    ');
    }
    return element.dataset.rpOpen + regionMarkdown(hostOf(element), info.first ?? '\n', info.tail ?? '\n', context) + element.dataset.rpClose;
  }
  if (isCode(element)) return codeMarkdown(element);
  if (/^H[1-6]$/.test(tag)) {
    const text = inlineMarkdown(element.childNodes, { ...context, oneLine: true });
    // The id that the author gave it does not show in the page.
    const anchor = !context.paste && element.dataset.rpAnchor ? ' {#' + element.dataset.rpAnchor + '}' : '';
    return text ? '#'.repeat(Number(tag[1])) + ' ' + (anchor ? text + anchor : text.replace(/(^|\s)(#+|\{#[^\s{}]+\})$/, '$1\\$2')) : null;
  }
  if (tag === 'UL' || tag === 'OL') return listItems(element).length ? listMarkdown(element, context) : null;
  if (tag === 'BLOCKQUOTE') {
    const text = regionMarkdown(element, '', '', context);
    return text ? text.split('\n').map((line) => line ? '> ' + line : '>').join('\n') : null;
  }
  if (tag === 'HR') return '---';
  if (tag === 'TABLE') return tableMarkdown(element, context);
  if (tag === 'P') return inlineMarkdown(element.childNodes, context) || null;
  if (context.paste || tag === 'DIV') return regionMarkdown(element, '', '', context) || null;
  return asWritten(element.outerHTML);
}

/** New text for a block, keeping the source line of every line that did not change. */
function patchedSource(info, next) {
  const source = info.src.split('\n');
  const old = info.pristine.split('\n');
  const now = next.split('\n');
  if (source.length !== old.length || source.length === 1) return next;
  const indent = (line) => /^[ \t]*/.exec(line)[0];
  const indents = new Map();
  for (let i = 0; i < old.length; i += 1) {
    if (!old[i].trim() && !source[i].trim()) continue;
    const seen = indents.get(indent(old[i])) ?? indent(source[i]);
    if (seen !== indent(source[i])) return next;
    indents.set(indent(old[i]), seen);
  }
  let head = 0;
  while (head < old.length && head < now.length && old[head] === now[head]) head += 1;
  let tail = 0;
  while (tail < old.length - head && tail < now.length - head && old.at(-1 - tail) === now.at(-1 - tail)) tail += 1;
  const middle = [];
  for (const line of now.slice(head, now.length - tail)) {
    if (line.trim() && !indents.has(indent(line))) return next;
    middle.push(line.trim() ? indents.get(indent(line)) + line.slice(indent(line).length) : line);
  }
  return [...source.slice(0, head), ...middle, ...source.slice(source.length - tail)].join('\n');
}

const styleOf = (info) => ({ ...info?.style, definitions: blocksById.definitions });

function blockMarkdown(element, context = {}) {
  const info = blocksById.get(element.dataset?.rpId);
  if (!info) return plainBlock(element, context);
  const next = plainBlock(element, { ...context, ...styleOf(info) });
  if (next === null) return null;
  if (next === info.pristine) return info.src;
  if (info.pristine === null) return next;
  // The content of a container already kept what it could.
  if (element.dataset.rpOpen !== undefined || element.tagName !== info.tag) return next;
  return withFirstLines(element, info, { ...context, ...styleOf(info) }) ?? patchedSource(info, next);
}

/** How the author writes lists and emphasis, read off the source. */
function writingStyle(source) {
  const list = /^\s*(?:([-+*])|(\d+)([.)]))\s/.exec(source);
  const second = list?.[2] ? /\n(\d+)[.)]\s/.exec(source) : null;
  return {
    bullet: list?.[1],
    delimiter: list?.[3],
    sameNumber: !!second && second[1] === list[2],
    underscore: /(^|[\s(])_[^\s_]/.test(source) && !/(^|[^*\\])\*[^\s*]/.test(source),
  };
}

function regionMarkdown(parent, first, tail, context = {}) {
  const parts = [];
  let run = [];
  const flush = () => {
    const text = run.length ? inlineMarkdown(run, context) : '';
    if (text) parts.push({ text, element: null });
    run = [];
  };
  for (const child of parent.childNodes) {
    if (child.nodeType === 1 && child.dataset.rpChrome !== undefined) continue;
    if (!isBlock(child)) { run.push(child); continue; }
    flush();
    let text = blockMarkdown(child, context);
    if (text === null) continue;
    const last = parts.at(-1);
    // Two lists in a row would run together, so the second gets another marker.
    if (last?.element && /^[UO]L$/.test(child.tagName) && child.tagName === last.element.tagName && !follows(child, last.element)) {
      const used = /^\s*(?:([-+*])|\d+([.)]))/.exec(last.text);
      const other = used?.[1] ? { bullet: used[1] === '-' ? '*' : '-' } : { delimiter: used?.[2] === '.' ? ')' : '.' };
      text = plainBlock(child, { ...context, ...styleOf(blocksById.get(child.dataset.rpId)), ...other });
    }
    parts.push({ text, element: child });
  }
  flush();
  if (!parts.length) return first && tail ? '\n' : '';
  let out = first;
  parts.forEach(({ text, element }, i) => {
    if (i > 0) {
      const last = parts[i - 1].element;
      const info = blocksById.get(element?.dataset.rpId);
      const kept = last && element && follows(element, last)
        && (/\n[ \t\r]*\n/.test(info.gap) || (element.tagName === info.tag && last.tagName === blocksById.get(last.dataset.rpId).tag));
      out += kept ? info.gap : '\n\n';
    }
    out += text;
  });
  return out + tail;
}

/** Whether element came right after last in the file as it was loaded. */
function follows(element, last) {
  const info = blocksById.get(element.dataset.rpId);
  return !!info && last.dataset.rpId !== undefined && info.previous === last.dataset.rpId;
}
