// The search page. The list holds every page as built; it is shown for an empty
// query and searched when the index does not load.
const input = document.getElementById("search-input");
const list = document.getElementById("search-results");
const status = document.getElementById("search-status");
const catalog = [...list.children];
const names = list.dataset;
const limit = 50;
let pages = null;
let failed = false;
let reading = false;

// The index is much larger than the page, so it waits until the page is on the screen or someone types.
function read() {
  if (reading) return;
  reading = true;
  // The address of the index never changes, so ask whether the content did.
  readIndex("/search-index.json", { cache: "no-cache" }).then((loaded) => { pages = loaded; }, () => { failed = true; }).then(render);
}

function show(hit, result) {
  const { href, name, label, text } = describe(hit, result);
  const li = add(list, "li", names.item, "");
  add(li, "a", names.title, name).href = href;
  if (label) add(li, "span", names.tag, label);
  if (text) add(li, "p", names.text, text);
}

function render() {
  const query = input.value.trim();
  const note = failed ? "The full index did not load, so this searches the list of pages only. " : "";
  if (!query) {
    list.replaceChildren(...catalog);
    status.textContent = note + "All " + catalog.length + " pages.";
    return;
  }
  if (!pages && !failed) {
    status.textContent = "Loading the search index…";
    return;
  }
  let count;
  let partial = false;
  let corrected;
  if (failed) {
    const words = fold(query).trim().split(" ");
    const found = catalog.filter((li) => words.every((word) => fold(li.textContent).includes(word)));
    list.replaceChildren(...found);
    count = found.length;
  } else {
    const result = search(pages, query);
    list.replaceChildren();
    for (const hit of result.hits.slice(0, limit)) show(hit, result);
    count = result.hits.length;
    ({ partial, corrected } = result);
  }
  const name = "“" + query + "”";
  if (!count) status.textContent = note + "Nothing found for " + name + ". Check the spelling or try another word.";
  else if (corrected) status.textContent = "No page has " + name + ". Showing results for “" + corrected + "”.";
  else if (partial) status.textContent = "No page has every word of " + name + ". These have some of them.";
  else status.textContent = note + count + (count === 1 ? " result for " : " results for ") + name + (!failed && count > limit ? ", best " + limit + " shown." : ".");
}

function remember() {
  const query = input.value.trim();
  history.replaceState(null, "", location.pathname + (query ? "?q=" + encodeURIComponent(query) : ""));
}

input.addEventListener("input", () => { read(); render(); });
input.addEventListener("change", remember);
input.form.addEventListener("submit", (event) => {
  event.preventDefault();
  remember();
  render();
  // Closes the keyboard on phones, so the results are visible.
  input.blur();
});

input.value ||= new URLSearchParams(location.search).get("q") || "";
if (input.value) read();
else addEventListener("load", () => setTimeout(read, 500));
render();
