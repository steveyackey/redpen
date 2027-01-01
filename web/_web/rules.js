// Which files `.gitignore` and `.gitattributes` are about, by Git's own rules.

const escape = (text) => text.replace(/[.+^${}()|\\/]/g, '\\$&');

/** A pattern of Git as a regular expression for a path from the folder of its file. */
function expression(pattern) {
  const anywhere = !pattern.includes('/');
  let out = '', i = pattern.startsWith('/') ? 1 : 0;
  if (anywhere) out = '(?:.*/)?';
  while (i < pattern.length) {
    const rest = pattern.slice(i), c = pattern[i], start = i === 0 || pattern[i - 1] === '/';
    if (start && rest.startsWith('**/')) { out += '(?:.*/)?'; i += 3; continue; }
    if (start && i > 0 && rest === '**') { out += '.+'; break; }
    if (c === '*') { while (pattern[i] === '*') i++; out += '[^/]*'; continue; }
    const set = c === '[' && /^\[([!^]?)(\]?(?:\\.|[^\]\\])*)\]/.exec(rest);
    if (set) { out += '(?!/)[' + (set[1] && '^') + set[2].replace(/\[|^\]/g, '\\$&') + ']'; i += set[0].length; continue; }
    if (c === '?') out += '[^/]'; else if (c === '\\' && i + 1 < pattern.length) out += escape(pattern[++i]); else out += escape(c);
    i++;
  }
  try { return new RegExp('^' + out + '$', 's'); } catch { return /^(?!)/; }
}

const folderOf = (path) => path.slice(0, path.lastIndexOf('/') + 1);

/** `files` maps the path of each rules file in the repository to its text. Those of outer folders come first. */
const inOrder = (files, name) => [...files].filter(([path]) => path === name || path.endsWith('/' + name)).sort(([a], [b]) => folderOf(a).length - folderOf(b).length);

/** Returns whether Git ignores a file that it does not have yet. */
export function ignoring(files) {
  const rules = inOrder(files, '.gitignore').flatMap(([path, text]) => text.replace(/^\ufeff/, '').split(/\r?\n/).map((line) => {
    line = line.replace(/(\\ )?[ \t]*$/, '$1');
    if (!line || line.startsWith('#')) return null;
    const keep = line.startsWith('!');
    if (keep) line = line.slice(1);
    const folder = line.endsWith('/');
    return { at: folderOf(path), keep, folder, match: expression(folder ? line.slice(0, -1) : line) };
  }).filter(Boolean));
  const last = (path, folder) => rules.findLast((rule) => path.startsWith(rule.at) && (folder || !rule.folder) && rule.match.test(path.slice(rule.at.length)));
  // Nothing in a folder that is ignored can be taken out again.
  return (path) => path.split('/').some((_, i, parts) => { const rule = last(parts.slice(0, i + 1).join('/'), i + 1 < parts.length); return rule && !rule.keep; });
}

/** Returns the value of an attribute of a file: a text, true, false, or undefined. */
export function attributes(files) {
  const rules = inOrder(files, '.gitattributes').flatMap(([path, text]) => text.split(/\r?\n/).map((line) => {
    const found = /^\s*(?:"((?:\\.|[^"])*)"|([^\s#]\S*))\s+(.*)$/.exec(line);
    if (!found) return null;
    const values = new Map(found[3].trim().split(/\s+/).flatMap((word) => word === 'binary' ? [['binary', true], ['merge', false]] : [word.startsWith('-') ? [word.slice(1), false] : word.startsWith('!') ? [word.slice(1), undefined] : word.includes('=') ? [word.slice(0, word.indexOf('=')), word.slice(word.indexOf('=') + 1)] : [word, true]]));
    return { at: folderOf(path), values, match: expression(found[1] ?? found[2]) };
  }).filter(Boolean));
  return (path, name) => rules.findLast((rule) => rule.values.has(name) && path.startsWith(rule.at) && rule.match.test(path.slice(rule.at.length)))?.values.get(name);
}
