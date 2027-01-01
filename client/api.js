// The language that a reader picks for the example requests of an API is the one that opens on its other pages.
(() => {
  const group = document.querySelector(".api-code");
  if (!group) return;
  const nameOf = (input) => input.labels[0]?.textContent;
  try {
    const last = localStorage.getItem("redpen-code");
    const same = [...group.querySelectorAll("input")].find((input) => nameOf(input) === last);
    if (same) same.checked = true;
  } catch {}
  group.addEventListener("change", ({ target }) => {
    try { localStorage.setItem("redpen-code", nameOf(target)); } catch {}
  });
})();
