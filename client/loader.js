// The only script on pages: shortcuts, copy buttons, and loading search when it is wanted.
(() => {
  const { src, dataset: { search, index } } = document.currentScript;
  // The reader's own choice of light or dark, on sites that have the switch.
  const style = document.documentElement.style;
  const dark = matchMedia("(prefers-color-scheme: dark)");
  const switches = document.querySelectorAll(".scheme-switch");
  const mode = () => {
    const now = getComputedStyle(document.documentElement).colorScheme;
    return now.includes(" ") ? (dark.matches ? "dark" : "light") : now;
  };
  // The icon shows the mode; the name says what a press does. Older themes have no names here.
  const name = () => {
    for (const it of switches) if (it.dataset.dark) it.ariaLabel = it.title = it.dataset[mode()];
  };
  if (switches[0]) {
    try { style.colorScheme = localStorage.scheme || ""; } catch {}
    name();
    dark.onchange = name;
  }
  // Who comes from the editor edits this site, and gets a link back to it on each page from then on. Several
  // sites can share an address, so each keeps its own, with all its languages: the build adds their folder below.
  try {
    const key = "redpenEdit:" + src.split("_assets/")[0];
    const editor = "https://edit.use-redpen.dev/";
    const [, mine] = location.hash.split("#redpen-edit:");
    if (mine ? document.referrer.startsWith(editor) : mine === "") {
      localStorage[key] = mine;
      history.replaceState(null, "", location.pathname + location.search);
    }
    // In the address of a page that is open already.
    addEventListener("hashchange", () => location.hash === "#redpen-edit:" && location.reload());
    if (localStorage[key] && document.querySelector("link[type='text/markdown']")) {
      const words = "Edit this page";
      // The theme may have such a link for readers. Two with the same words would confuse.
      const link = [...document.querySelectorAll(".post-footer a")].find((it) => it.text === words) || document.createElement("a");
      link.textContent = words;
      link.style = "display:block;margin:.5rem 0 1rem";
      link.href = `${editor}_web/?${localStorage[key]}&page=${encodeURIComponent(location.pathname)}`;
      document.querySelector("h1").after(link);
    }
  } catch {}
  const panel = document.getElementById("search-panel");
  const button = document.querySelector("[popovertarget=search-panel]");
  const field = document.getElementById("search-input");
  let ready;
  // When this fails, the form in the panel still opens the search page.
  const load = () => (ready ||= import(search).then((it) => it.default(panel, index), () => {}));

  if (button && panel?.showPopover) {
    for (const name of ["pointerenter", "focus", "click"]) button.addEventListener(name, load, { once: true });
  }
  addEventListener("keydown", (event) => {
    const mod = event.metaKey || event.ctrlKey;
    const slash = event.key === "/" && !mod && !event.altKey && !event.target.closest("input,textarea,select,[contenteditable]");
    if (!slash && !(mod && event.key === "k")) return;
    if (field) field.focus();
    else if (panel?.showPopover) {
      load();
      panel.showPopover();
    } else return;
    event.preventDefault();
  });

  const say = (copy, text, label) => {
    copy.textContent = text;
    copy.ariaLabel = label;
  };
  let last;
  for (const box of document.querySelectorAll(".code-box,.code-frame")) {
    const copy = document.createElement("button");
    copy.type = "button";
    copy.className = "copy";
    copy.ariaLive = "polite";
    say(copy, "Copy", "Copy code");
    box.append(copy);
  }
  addEventListener("click", async ({ target }) => {
    if (target.closest(".scheme-switch")) {
      style.colorScheme = mode() === "dark" ? "light" : "dark";
      name();
      try { localStorage.scheme = style.colorScheme; } catch {}
    }
    const copy = target.closest(".copy");
    if (!copy) return;
    if (last) say(last, "Copy", "Copy code");
    last = copy;
    try {
      await navigator.clipboard.writeText(copy.parentNode.querySelector("code").textContent.trimEnd());
      say(copy, "Copied", "Copied");
    } catch {
      say(copy, "Not copied", "Not copied");
    }
  });
})();
