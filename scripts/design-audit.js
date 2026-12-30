// What scripts/check-design.mjs measures inside a page. The rules and their reasons are in docs/design.md.
(options) => {
  const found = new Set();
  const css = (element) => getComputedStyle(element);
  const name = (element) => {
    const label = (element.getAttribute("aria-label") || element.textContent || element.placeholder || "").trim().replace(/\s+/g, " ").slice(0, 28);
    return element.tagName.toLowerCase() + (element.id ? "#" + element.id : element.classList[0] ? "." + element.classList[0] : "") + (label ? ` "${label}"` : "");
  };
  const canvas = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true });
  /** Any CSS color as [red, green, blue, alpha]. */
  const seen = new Map();
  const rgba = (color) => {
    if (!seen.has(color)) {
      canvas.clearRect(0, 0, 1, 1);
      canvas.fillStyle = color;
      canvas.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data;
      seen.set(color, [r, g, b, a / 255]);
    }
    return seen.get(color);
  };
  const over = (top, below) => [0, 1, 2].map((i) => top[i] * top[3] + below[i] * (1 - top[3])).concat(1);
  const light = (color) => {
    const [r, g, b] = color.map((part) => { const v = part / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => { const [low, high] = [light(a), light(b)].sort((x, y) => x - y); return (high + 0.05) / (low + 0.05); };
  /** The color behind an element, or null where a picture or gradient decides. */
  const behind = (element) => {
    const layers = [];
    for (let at = element; at; at = at.parentElement) {
      const style = css(at);
      if (style.backgroundImage !== "none") return null;
      const color = rgba(style.backgroundColor);
      if (color[3] > 0) layers.push(color);
      if (color[3] === 1) break;
    }
    const page = rgba(css(document.documentElement).colorScheme.startsWith("dark") || (css(document.documentElement).colorScheme.includes("dark") && matchMedia("(prefers-color-scheme: dark)").matches) ? "#121212" : "#fff");
    return layers.reverse().reduce((below, top) => over(top, below), page);
  };
  const visible = (element) => element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true, contentVisibilityAuto: true }) && element.getBoundingClientRect().width > 1;
  // While a dialog is open the page behind it cannot be used.
  const top = document.querySelector("dialog[open], :popover-open") ?? document.body;
  const all = (selector) => [...top.querySelectorAll(selector)].filter(visible);

  // Nothing scrolls sideways except code and tables in their own boxes.
  if (document.documentElement.scrollWidth > innerWidth) {
    const wide = all("*").filter((e) => { for (let up = e.parentElement; up && up !== document.body; up = up.parentElement) if (css(up).overflowX !== "visible") return false; return e.getBoundingClientRect().right > innerWidth + 1; }).slice(0, 2).map(name).join(", ");
    found.add(`scrolls sideways: ${wide}`);
  }
  if (options.only === "overflow") {
    for (const element of all("a, button, h1, h2, p, label, summary")) {
      const style = css(element);
      if (style.overflowX === "visible" || style.textOverflow === "ellipsis") continue;
      if (element.scrollHeight > element.clientHeight + 2 || element.scrollWidth > element.clientWidth + 2) found.add("text is cut off: " + name(element));
    }
    return [...found];
  }

  // The end of the longest line of code can scroll out from under the Copy button.
  for (const button of all(".code-box > .copy")) {
    const pre = button.parentElement.querySelector("pre"), words = document.createRange(), box = button.getBoundingClientRect(), before = pre.scrollLeft;
    words.selectNodeContents(pre.querySelector("code"));
    pre.scrollLeft = pre.scrollWidth;
    if ([...words.getClientRects()].some((r) => r.width && r.right > box.left && r.left < box.right && r.bottom > box.top && r.top < box.bottom)) found.add("the Copy button covers the end of code: " + name(pre));
    pre.scrollLeft = before;
  }

  // Controls are at least 24 px, or far enough from others (WCAG 2.5.8). Links in sentences are exempt.
  const controls = all("a[href], button, input, select, textarea, summary, [role=option]").filter((e) => !e.closest(".skip-link") && e.type !== "file");
  const inText = (element) => css(element).display === "inline" && [...element.parentElement.childNodes].some((node) => node !== element && node.nodeType === 3 && node.data.trim().length > 1);
  const area = (element) => (element.type === "checkbox" && element.closest("label") ? element.closest("label") : element).getBoundingClientRect();
  const boxes = controls.map((element) => ({ element, box: area(element) }));
  const small = ({ box }) => box.width < 23.9 || box.height < 23.9;
  for (const one of boxes.filter(small)) {
    if (inText(one.element)) continue;
    const x = one.box.x + one.box.width / 2, y = one.box.y + one.box.height / 2;
    const near = boxes.find((other) => {
      if (other === one || one.element.contains(other.element) || other.element.contains(one.element)) return false;
      const b = other.box;
      if (small(other) && Math.hypot(b.x + b.width / 2 - x, b.y + b.height / 2 - y) < 24) return true;
      return Math.hypot(Math.max(b.x - x, 0, x - b.right), Math.max(b.y - y, 0, y - b.bottom)) < 12;
    });
    if (near) found.add(`too small to hit: ${name(one.element)} is ${Math.round(one.box.width)} x ${Math.round(one.box.height)} px`);
  }

  // Text: 4.5 to 1, large text 3 to 1 (WCAG 1.4.3).
  const words = document.createTreeWalker(top, NodeFilter.SHOW_TEXT);
  const checked = new Set();
  while (words.nextNode()) {
    const element = words.currentNode.parentElement;
    if (!words.currentNode.data.trim() || checked.has(element) || element.closest("script, style, :disabled, [aria-hidden=true], svg, datalist, option") || !visible(element)) continue;
    checked.add(element);
    const style = css(element), back = behind(element);
    if (!back) continue;
    const size = parseFloat(style.fontSize), need = size >= 24 || (size >= 18.66 && style.fontWeight >= 700) ? 3 : 4.5;
    const got = contrast(over(rgba(style.color), back), back);
    if (got < need) found.add(`low contrast ${got.toFixed(2)}: ${name(element)}`);
    if (size < 12) found.add(`text of ${size} px: ${name(element)}`);
  }

  // The edge of a field: 3 to 1 (WCAG 1.4.11). A field without an edge uses the box around it.
  for (const field of all("input:not([type=checkbox], [type=file], [type=color]), select, textarea")) {
    if (field.matches("#source")) continue;
    let box = field;
    while (box && parseFloat(css(box).borderBottomWidth) === 0) box = box.parentElement;
    if (!box) { found.add("field without an edge: " + name(field)); continue; }
    const back = behind(box.parentElement);
    const edge = rgba(css(box).borderBottomColor);
    if (back && contrast(over(edge, back), back) < 3) found.add(`faint edge ${contrast(over(edge, back), back).toFixed(2)}: ${name(field)}`);
  }

  // Running text has at most 85 characters in a line: the average of its full lines.
  let longest = 0, longestIn, paragraphs = 0;
  for (const text of all(".prose p, .prose li, .lead")) {
    const style = css(text), height = parseFloat(style.lineHeight), content = text.innerText.trim();
    if (content.length < 90 || text.querySelector("ul, ol, pre, p")) continue;
    if (height / parseFloat(style.fontSize) < 1.5) found.add("tight lines: " + name(text));
    if (content.length < 200 || paragraphs++ > 12) continue;
    // Count what is on each line, word by word; the last one is not full.
    const lines = [], range = document.createRange(), walk = document.createTreeWalker(text, NodeFilter.SHOW_TEXT);
    let bottom = -Infinity;
    while (walk.nextNode()) for (const word of walk.currentNode.data.matchAll(/\S+\s*/g)) {
      range.setStart(walk.currentNode, word.index);
      range.setEnd(walk.currentNode, word.index + word[0].trimEnd().length);
      const box = range.getBoundingClientRect();
      if (box.top > bottom - 4) { lines.push(0); bottom = box.bottom; }
      lines[lines.length - 1] += word[0].length;
    }
    lines.pop();
    const line = lines.reduce((sum, n) => sum + n, 0) / lines.length;
    if (line > longest) [longest, longestIn] = [line, text];
  }
  if (longest > 85.5) found.add(`lines of ${Math.round(longest)} characters: ${name(longestIn)}`);
  return [...found];
}
