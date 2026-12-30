// The only script on pages: shortcuts, copy buttons, and loading search when it is wanted.
(() => {
  const { search, index } = document.currentScript.dataset;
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
