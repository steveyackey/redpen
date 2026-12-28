// Search ranking for the browser. src/search.blood holds the same rules for
// `redpen search`; scripts/check-search.mjs fails when the two disagree.
const fold = (text) => " " + (text || "").toLowerCase().replace(/[^\p{Alphabetic}\p{N}_]+/gu, " ").trim() + " ";

const lines = (items) => "\n" + (items || []).map((item) => fold(item) + "\n").join("");

// The same English word in singular or plural, or ending in -ing.
function forms(term) {
  if (!/^\w{3,}$/.test(term)) return [];
  const out = [term + "s", term + "es"];
  if (term.endsWith("y")) out.push(term.slice(0, -1) + "ies");
  if (term.endsWith("e")) out.push(term.slice(0, -1) + "ing");
  if (term.length < 4) return out;
  if (term.endsWith("ies")) out.push(term.slice(0, -3) + "y");
  if (term.endsWith("es")) out.push(term.slice(0, -2));
  if (term.endsWith("s")) out.push(term.slice(0, -1));
  return out;
}

// 4 for a whole word, 2 for the start of a word, 1 inside a word, 0 for none.
function quality(field, term) {
  const inside = field.includes(term.text);
  if (inside && field.includes(" " + term.text + " ")) return 4;
  if (term.forms.some((form) => field.includes(" " + form + " "))) return 4;
  return inside ? (field.includes(" " + term.text) ? 2 : 1) : 0;
}

// Points per quality step, bonus for the whole phrase, text.
const prepare = (item) => ({
  item,
  fields: [
    [60, 200, fold(item.title)],
    [12, 100, lines(item.headings)],
    [10, 40, lines(item.tags)],
    [6, 40, lines([item.description, item.excerpt])],
    [2, 20, fold(item.text)],
  ],
});

function score({ item, fields }, terms, phrase) {
  const title = fields[0][2];
  let points = 0;
  let matched = 0;
  for (const term of terms) {
    const before = points;
    for (const [weight, , text] of fields) points += weight * quality(text, term);
    if (points > before) matched++;
  }
  if (!matched) return null;
  const n = terms.length;
  if (n > 1) for (const [, bonus, text] of fields) if (text.includes(phrase)) points += bonus;
  if (title.startsWith(phrase)) points += 50;
  if (fields[1][2].includes("\n" + phrase + "\n")) points += 30;
  if (title === phrase) points += 2000 * n;
  else if (title.split(" ").length - 2 === n && terms.every((t) => quality(title, t) === 4)) points += 1000 * n;
  return { item, matched, score: points };
}

// Index of the heading to link to, or -1 when the title already answers.
function headingFor(item, terms, phrase) {
  const answers = (text) => terms.every((t) => quality(text, t) > 1);
  if (answers(fold(item.title))) return -1;
  const all = (item.headings || []).map(fold);
  const whole = all.findIndex((text) => text.includes(phrase));
  return whole < 0 ? all.findIndex(answers) : whole;
}

const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

function search(pages, query) {
  const phrase = fold(query);
  const terms = [...new Set(phrase.split(" ").filter(Boolean))].map((text) => ({ text, forms: forms(text) }));
  const hits = pages.map((page) => score(page, terms, phrase)).filter(Boolean);
  // Pages with every word; when there are none, those with the most words.
  const most = hits.reduce((max, hit) => Math.max(max, hit.matched), 0);
  return {
    terms,
    phrase,
    partial: most < terms.length,
    hits: hits
      .filter((hit) => hit.matched === most)
      .sort((a, b) => b.score - a.score || compare(a.item.title, b.item.title) || compare(a.item.url, b.item.url)),
  };
}
