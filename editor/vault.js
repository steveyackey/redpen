// What people copy from Obsidian and other apps for notes that link with [[double brackets]].
//
// Their clipboard has the text as it was typed. Its own marks become what they mean here: a link to the page of that
// name, a picture, a callout. A private comment is never put on the page. What can't be found is said.

/** Code, where these marks are only examples: between the same number of backticks, or from ~~~ to ~~~. */
const CODE = /(?<!`)(?<ticks>`{1,2})(?!`)(?:(?!\n\s*\n)[^])*?(?<!`)\k<ticks>(?!`)|(?<!`)(?<fence>`{3,})(?!`)[^]*?(?:(?<!`)\k<fence>(?!`)|$)|(?<=^|\n)[ >]*~~~[^]*?(?:\n[ >]*~~~|$)/;
// A comment between two empty lines goes with one of them.
const COMMENT = /(?<=^|\n[ \t]*\n)[ \t]*%%[^]*?%%[ \t]*(?:\n(?:[ \t]*\n)*|$)|(?<=^|\n)[ \t]*%%[^]*?%%[ \t]*(?:\n|$)|[ \t]*%%[^]*?%%/;
const WIKI = /(?<embed>!?)\[\[(?<name>[^[\]|\n\\]*)(?:\\?\|(?<words>[^[\]\n]*))?\]\]/;
const VAULT = new RegExp([CODE, COMMENT, WIKI].map((one) => one.source).join('|'), 'g');
const PICTURE = /\.(png|jpe?g|gif|webp|avif|svg|bmp|heic|tiff?)$/i;

/** Obsidian's and GitHub's names for callouts that the component calls something else. */
const CALLOUTS = { abstract: 'info', summary: 'info', tldr: 'info', todo: 'info', question: 'info', help: 'info', faq: 'info', example: 'info', hint: 'tip', success: 'tip', check: 'tip', done: 'tip', attention: 'warning', failure: 'danger', fail: 'danger', missing: 'danger', error: 'danger', bug: 'danger' };

/** Whether a text has marks outside of code that only such an app knows. */
const isVault = (text) => [...text.matchAll(VAULT)].some(({ 0: all, groups }) => all.includes('%%') && !groups.ticks && !groups.fence && !all.trim().startsWith('~~~') || groups.name !== undefined) || /(^|\n)> ?\[!\w+\]/.test(text) || isOpen(text);

/** Whether a comment begins outside of code and does not end, as when only a part of it was copied. */
const isOpen = (text) => /(^|\s)%%/.test(text.replace(VAULT, (all) => all.includes('\n') ? '\n' : ''));

/** The pages that go by a name in someone's notes: by their title, or else by their file. */
function pagesCalled(name) {
  const wanted = fold(name.split('/').at(-1).replace(/\.md$/i, '')).trim();
  const docs = app.site.docs.filter((doc) => doc.url);
  const titled = docs.filter((doc) => fold(doc.title).trim() === wanted);
  return titled.length ? titled : docs.filter((doc) => wordsOf(doc.path.split('/').at(-1).replace(/\.md$/, '').replace(/^\d{4}-\d\d-\d\d-/, '')) === wordsOf(wanted));
}

/** A text from such an app as the Markdown of this site, and what there is to say about it. */
function fromVault(text) {
  const told = { comments: 0, lost: [], several: [], pictures: [], open: isOpen(text) };
  const label = (words) => words.replace(/[[\]]/g, '\\$&');
  const markdown = text.replace(VAULT, (all, ...rest) => {
    const { name, words = '', embed } = rest.at(-1);
    if (name === undefined) {
      if (!/^\s*%%/.test(all)) return all;
      told.comments += 1;
      return '';
    }
    const [target, heading = ''] = name.trim().split(/#\^?/);
    if (embed && PICTURE.test(target)) {
      const file = target.split('/').at(-1);
      const there = app.site.images.find((url) => fold(fileName(url)) === fold(file));
      // A number is a width in those apps.
      const alt = words && !/^\d+(x\d+)?$/.test(words.trim()) ? words.trim() : nameToAlt(file);
      if (!there) told.pictures.push(file);
      return '![' + label(alt) + '](' + (there ?? '/images/' + encodeURIComponent(file)) + ')';
    }
    const shown = (words || (target && heading ? target + ', ' + heading : target || heading)).trim();
    const found = target ? pagesCalled(target) : [app.doc];
    if (found.length !== 1) {
      (found.length ? told.several : told.lost).push(target);
      return shown;
    }
    const id = heading.startsWith('^') || /#\^/.test(name) ? '' : heading.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
    return '[' + label(shown) + '](' + (target ? linkTo(found[0]) : '') + (id || !target ? '#' + id : '') + ')';
  });
  return { markdown: app.site.components.some((one) => one.name === 'callout') ? calloutsFrom(markdown) : markdown, told };
}

/** Quotes that begin with [!note], as GitHub and Obsidian write callouts. */
const calloutsFrom = (markdown) => markdown.replace(/(?<=^|\n)> ?\[!(\w+)\][+-]?[ \t]*(.*)((?:\n>.*)*)/g, (all, type, title, lines) => {
  const kinds = ['note', 'tip', 'info', 'warning', 'caution', 'important', 'danger'];
  const kind = kinds.find((one) => one === type.toLowerCase()) ?? CALLOUTS[type.toLowerCase()];
  if (!kind) return all;
  const name = (title.trim() || type[0].toUpperCase() + type.slice(1).toLowerCase()).replaceAll('"', '”');
  return '{{< callout type="' + kind + '" title="' + name + '" >}}' + lines.replace(/\n> ?/g, '\n') + '\n{{< /callout >}}';
});

/** Say what became of a text from such an app, where it is not what somebody would expect. */
function tellVault({ comments = 0, lost = [], several = [], pictures = [], open = false }, path) {
  const names = (list) => '“' + [...new Set(list)].join('”, “') + '”';
  const said = [];
  if (comments) said.push('Left out ' + plural(comments, 'private comment') + '.');
  if (open) said.push('A comment begins with %% and does not end, so it is still in the text.');
  if (lost.length) said.push('No page here is called ' + names(lost) + ', so there is no link.');
  if (several.length) said.push('More than one page is called ' + names(several) + ', so there is no link.');
  if (pictures.length) said.push('Still in your notes: ' + names(pictures) + '.');
  if (said.length) toast(said.join(' '), pictures.length ? { label: pictures.length === 1 ? 'Add the picture' : 'Add the pictures', run: () => bringPictures(pictures, path) } : undefined, pictures.length > 0);
}

/** Let somebody choose the pictures of a text that was pasted, and put each where the text has it. */
function bringPictures(pictures, path) {
  const input = h('input', { type: 'file', accept: 'image/*', multiple: true, onchange: async () => {
    const left = new Set(pictures);
    const other = [];
    for (const file of input.files) {
      const name = [...left].find((one) => fold(one) === fold(file.name));
      if (!name) { other.push(file.name); continue; }
      const url = await app.upload(file);
      if (!url) continue;
      if (app.doc?.path !== path || app.mode !== 'visual' || app.opening) { toast('Saved as static' + url + ', but not put on a page: you left the page before the upload finished.'); return; }
      for (const image of root.querySelectorAll('img')) if (image.getAttribute('src') === '/images/' + encodeURIComponent(name)) image.setAttribute('src', url);
      left.delete(name);
      changed();
    }
    if (other.length) toast('The text has no picture called “' + other.join('”, “') + '”.');
    if (left.size) tellVault({ pictures: [...left] }, path);
  } });
  input.click();
}
