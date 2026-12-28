// Loading the index and showing results, for the search page and the search box.
const loadIndex = async () => {
  const response = await fetch("/search-index.json");
  if (!response.ok) throw new Error("search index unavailable");
  return (await response.json()).map(prepare);
};

const plain = (markdown) => (markdown || "")
  .replace(/^\s*```.*$|\{\{.*?\}\}|\]\([^)]*\)|^[#>\-\s]+|[*`[\]|]/gm, " ")
  .replace(/\s+/g, " ").trim();

// The description when it or the title has the words, else the text around them.
function excerpt(item, terms, phrase) {
  const summary = item.description || item.excerpt || "";
  const known = fold(item.title + " " + summary);
  if (terms.every((t) => quality(known, t) > 1)) return summary;
  const text = plain(item.text);
  const lower = text.toLowerCase();
  const at = [phrase.trim(), ...terms.map((t) => t.text)].map((word) => lower.indexOf(word)).find((i) => i >= 0);
  if (at === undefined) return summary;
  const start = at < 60 ? 0 : text.lastIndexOf(" ", at - 50) + 1;
  const end = text.length < start + 160 ? text.length : text.lastIndexOf(" ", start + 160);
  return (start ? "…" : "") + text.slice(start, end) + (end < text.length ? "…" : "");
}

function add(parent, tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  el.textContent = text;
  parent.append(el);
  return el;
}
