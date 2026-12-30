// Results in the search panel. client/loader.js imports this when a reader is about to search.
export default (panel, index) => {
  const input = panel.querySelector("input");
  const list = panel.querySelector("#search-results");
  const status = panel.querySelector("[role=status]");
  const hint = status.textContent;
  let pages;
  let failed;

  function render() {
    const query = input.value.trim();
    list.replaceChildren();
    choose(null);
    if (!query || failed || !pages) {
      status.textContent = failed ? "Results did not load. Press Enter to open the search page." : query ? "Loading…" : hint;
      return;
    }
    const result = search(pages, query);
    const count = result.hits.length;
    for (const hit of result.hits.slice(0, 12)) {
      const { href, name, label, text } = describe(hit, result);
      const link = add(list, "a", "", "");
      link.href = href;
      link.id = "search-result-" + list.childElementCount;
      link.tabIndex = -1;
      link.setAttribute("role", "option");
      link.setAttribute("aria-selected", "false");
      add(link, "b", "", name);
      if (label) add(link, "small", "", " " + label);
      if (text) add(link, "span", "", " " + text);
    }
    choose(list.firstChild);
    status.textContent = !count ? "Nothing found. Check the spelling or try another word."
      : result.corrected ? "Showing results for “" + result.corrected + "”."
      : result.partial ? "No page has every word. These have some of them."
      : count > 12 ? "Best 12 of " + count + " results."
      : count + (count === 1 ? " result" : " results");
  }

  // The field keeps the focus; the chosen result is marked for screen readers and in the styles.
  function choose(option) {
    list.querySelector("[aria-selected=true]")?.setAttribute("aria-selected", "false");
    option?.setAttribute("aria-selected", "true");
    option?.scrollIntoView({ block: "nearest" });
    input.setAttribute("aria-activedescendant", option ? option.id : "");
    input.setAttribute("aria-expanded", String(!!option));
  }

  input.setAttribute("role", "combobox");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-controls", list.id);
  list.setAttribute("role", "listbox");
  input.addEventListener("input", render);
  input.addEventListener("keydown", (event) => {
    const chosen = list.querySelector("[aria-selected=true]");
    if (!chosen || event.isComposing) return;
    if (event.key === "ArrowDown") choose(chosen.nextSibling || list.firstChild);
    else if (event.key === "ArrowUp") choose(chosen.previousSibling || list.lastChild);
    else if (event.key === "Enter") chosen.click();
    else return;
    event.preventDefault();
  });
  // A link within the open page only scrolls, so close the panel for it.
  list.addEventListener("click", (event) => {
    if (event.target.closest("a")) panel.hidePopover();
  });

  // An open page can be older than the site. Its index is gone then, but the usual one is there.
  readIndex(index).catch(() => readIndex("/search-index.json", { cache: "no-cache" }))
    .then((loaded) => { pages = loaded; }, () => { failed = true; }).then(render);
};
