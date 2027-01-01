// The pages of an API: the language that a reader picks for the example requests is the one that opens on the
// other pages, and a button copies the prompt for an agent.
(() => {
  const group = document.querySelector(".api-code");
  const nameOf = (input) => input.labels[0]?.textContent;
  try {
    const last = localStorage.getItem("redpen-code");
    const same = last && [...group.querySelectorAll("input")].find((input) => nameOf(input) === last);
    if (same) same.checked = true;
  } catch {}
  group?.addEventListener("change", ({ target }) => {
    try { localStorage.setItem("redpen-code", nameOf(target)); } catch {}
  });

  const ask = document.querySelector(".api-ask");
  const prompt = document.querySelector(".api-prompt");
  // Browsers have no clipboard on pages without https. There the text stays, to select by hand.
  if (!ask || !prompt || !navigator.clipboard) return;
  const label = ask.textContent;
  ask.hidden = false;
  prompt.hidden = true;
  ask.addEventListener("click", async () => {
    const text = prompt.querySelector("code").cloneNode(true);
    for (const link of text.querySelectorAll("a")) link.textContent = link.href;
    try {
      await navigator.clipboard.writeText(text.textContent.trim());
      ask.textContent = ask.dataset.done;
      setTimeout(() => { ask.textContent = label; }, 2000);
    } catch {
      prompt.hidden = false;
      prompt.open = true;
    }
  });
})();
