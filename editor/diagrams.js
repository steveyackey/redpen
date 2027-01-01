// Diagrams: code in the language `mermaid`, which the server draws. In the text it is a code block that shows its drawing,
// and its code while the caret is in it.

/** Whether the site has diagrams. */
const hasDiagrams = () => !!app.site?.diagrams;

const isDiagram = (code) => hasDiagrams() && /^\s*mermaid(?![\w-])/i.test(code.closest('[data-rp-info]')?.dataset.rpInfo ?? '');

/** Put what the server made of the code of `pre` below the code: a drawing, or what is wrong with it. */
function putDiagram(pre, html) {
  const box = page.createElement('div');
  box.dataset.rpChrome = '';
  box.contentEditable = 'false';
  const mistake = /^<!--redpen:diagram-error (.*)-->$/s.exec(html)?.[1];
  if (mistake === undefined) box.innerHTML = html;
  else {
    box.className = 'rp-mistake';
    box.setAttribute('role', 'status');
    box.textContent = 'This diagram can\u2019t be drawn: ' + new DOMParser().parseFromString(mistake, 'text/html').body.textContent.replace(' of the diagram:', ':');
  }
  pre.querySelector(':scope > [data-rp-chrome]')?.remove();
  pre.append(box);
  pre.dataset.rpDiagram = mistake === undefined ? 'drawn' : 'wrong';
  pre.dataset.rpDiagramOf = codeOf(pre).textContent;
}

/** Show the diagrams in a block from the server. */
function showDiagrams(element) {
  for (const pre of [element, ...element.querySelectorAll('pre')]) if (pre.tagName === 'PRE' && pre.dataset.rpDiagram) putDiagram(pre, pre.dataset.rpDiagram);
}

const diagramTimers = new WeakMap();
/** Draw a diagram again after a pause, or take its drawing away when it is no diagram any more. */
function drawDiagram(pre, wait = 400) {
  clearTimeout(diagramTimers.get(pre));
  if (!isDiagram(pre)) {
    pre.querySelector(':scope > [data-rp-chrome]')?.remove();
    delete pre.dataset.rpDiagram;
    delete pre.dataset.rpDiagramOf;
    return;
  }
  diagramTimers.set(pre, setTimeout(async () => {
    const text = codeOf(pre).textContent;
    if (!pre.isConnected || !isDiagram(pre)) return;
    try {
      const { blocks } = await rendered(codeMarkdown(pre.closest('figure.code-frame') ?? pre));
      // An answer that comes after the next change is too late.
      if (!pre.isConnected || !isDiagram(pre) || codeOf(pre).textContent !== text) return;
      const template = page.createElement('template');
      template.innerHTML = blocks[0]?.html ?? '';
      const html = template.content.querySelector('pre')?.dataset.rpDiagram;
      if (!html) return;
      putDiagram(pre, html);
      if (past.length) past[past.length - 1] = snapshot();
    } catch (error) { toast('The diagram could not be shown yet. Its text is kept. ' + error.message); }
  }, wait));
}

/**
 * After Undo, the page can have a drawing from before the last words, or none yet. And someone may have turned the
 * setting on or off.
 */
function redrawDiagrams() {
  for (const pre of root.querySelectorAll('pre')) if (!pre.closest('[data-rp-md]') && (isDiagram(pre) ? pre.dataset.rpDiagramOf !== codeOf(pre).textContent : pre.dataset.rpDiagram)) drawDiagram(pre, 0);
}

/** A diagram to start from. */
function insertDiagram() {
  const pre = newCode('mermaid', 'flowchart LR\n  A[Start] --> B[End]');
  insertBlocks([pre]);
  drawDiagram(pre, 0);
}
