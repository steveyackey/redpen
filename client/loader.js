// The only script on pages: shortcuts, copy buttons, and loading search when it is wanted.
(() => {
  const { search, index } = document.currentScript.dataset;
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
