// "Try it" on the page of an endpoint: sends the request that the form describes, straight to the server in it.
// "Authorize" on all pages of the API: keeps the keys for it.
(() => {
  const box = document.querySelector(".api-play:not(.api-auth)");
  const open = document.querySelector(".api-try");
  const auth = document.querySelector(".api-auth");
  if (!(auth || box)?.showModal) return;

  // Keys stay in this tab, or on this device when the reader wants that, each for one API and one server. What is
  // in the fields is always what is kept for the server beside them, so a key never goes to another one.
  const KEPT = "redpen-api";
  const memory = {};
  const read = (where) => {
    try { return JSON.parse(window[where].getItem(KEPT)) || {}; } catch { return JSON.parse(memory[where] || "{}"); }
  };
  const write = (where, all) => {
    memory[where] = "";
    try { window[where].setItem(KEPT, JSON.stringify(all)); } catch {
      // Without a storage, a key lasts as long as the page. It can't be remembered then.
      if (where === "localStorage") return false;
      memory[where] = JSON.stringify(all);
    }
    return true;
  };
  const here = () => read("sessionStorage");
  const lasting = () => read("localStorage");
  const all = () => ({ ...lasting(), ...here() });
  const api = `${(auth || box).querySelector(".play-api").pathname} `;
  const hasKey = (pairs) => pairs.some(([name, value]) => name && value);
  const signedIn = () => Object.entries(all()).filter(([slot, pairs]) => slot.startsWith(api) && hasKey(pairs)).map(([slot]) => slot.slice(api.length));
  const authorize = document.querySelector(".api-authorize");
  const name = authorize?.textContent;
  const show = () => {
    if (!authorize) return;
    const on = signedIn().length > 0;
    authorize.textContent = on ? `✓ ${authorize.dataset.on}` : name;
  };

  // The fields for keys in a dialog, and the server that they are for.
  const keysIn = (dialog) => {
    const server = dialog.querySelector(".play-server");
    const secrets = [...dialog.querySelectorAll("[data-secret]")];
    const origin = () => {
      try { return new URL(server.value).origin; } catch { return ""; }
    };
    const slot = () => api + origin();
    return {
      server, secrets, origin,
      lasts: () => slot() in lasting(),
      recall() {
        const mine = new Map(all()[slot()]);
        for (const field of secrets) field.value = mine.get(field.dataset.secret) || "";
        return mine;
      },
      save(more = [], lasts = slot() in lasting()) {
        const mine = new Map(all()[slot()]);
        for (const [key, value] of [...secrets.map((field) => [field.dataset.secret, field.value]), ...more]) value ? mine.set(key, value) : mine.delete(key);
        const [tab, device] = [here(), lasting()];
        delete tab[slot()];
        delete device[slot()];
        if (mine.size) (lasts ? device : tab)[slot()] = [...mine];
        let kept = write("localStorage", device);
        if (!kept && lasts && mine.size) tab[slot()] = [...mine];
        write("sessionStorage", tab);
        show();
        return kept || !lasts;
      },
    };
  };
  const closes = (dialog) => dialog.querySelector(".play-close").addEventListener("click", () => dialog.close());

  if (auth && authorize) {
    const keys = keysIn(auth);
    const { server } = keys;
    const lasts = auth.querySelector(".play-lasts");
    const recall = () => {
      keys.recall();
      lasts.checked = keys.lasts();
    };
    const save = () => { if (!keys.save([], lasts.checked)) lasts.checked = false; };
    show();
    authorize.hidden = false;
    authorize.addEventListener("click", () => {
      // Opens with the server that has a key, if there is one.
      const known = signedIn();
      if (known.length && !known.includes(keys.origin())) server.value = [...(server.list?.options || [])].map((it) => it.value).find((it) => it.startsWith(known[0])) || known[0];
      recall();
      auth.showModal();
    });
    server.addEventListener("input", recall);
    for (const field of [...keys.secrets, lasts]) field.addEventListener("input", save);
    auth.querySelector(".play-out").addEventListener("click", () => {
      for (const where of ["localStorage", "sessionStorage"]) write(where, Object.fromEntries(Object.entries(read(where)).filter(([slot]) => !slot.startsWith(api))));
      recall();
      show();
      auth.close();
    });
    auth.querySelector(".play-done").addEventListener("click", () => auth.close());
    auth.addEventListener("keydown", (event) => { if (event.key === "Enter" && event.target.matches("input:not([type=checkbox])") && !event.isComposing) auth.close(); });
    closes(auth);
    // Signed out, or in, in another tab.
    addEventListener("storage", () => {
      show();
      if (auth.open) recall();
    });
  }
  if (!box || !open) return;

  const one = (what) => box.querySelector(what);
  const every = (what) => [...box.querySelectorAll(what)];
  const keys = keysIn(box);
  const { server, origin } = keys;
  const choice = one(".play-choice");
  const say = one(".play-state");
  const out = one(".play-answer");
  const button = one(".play-send");
  const words = box.dataset;
  const tell = (text, tone = "") => {
    say.textContent = text;
    say.className = `play-state ${tone}`;
  };
  const pick = () => {
    const shown = choice?.value.split(" ");
    for (const part of every("[data-scheme]")) {
      part.hidden = shown && !shown.includes(part.dataset.scheme);
      for (const field of part.querySelectorAll("input")) field.disabled = part.hidden;
    }
  };
  const recall = () => {
    const mine = keys.recall();
    for (const it of choice?.options || []) if (it.text === mine.get("")) choice.value = it.value;
    pick();
  };
  const remember = () => keys.save(choice ? [["", choice.selectedOptions[0].text]] : []);

  // The values of a field that has one in each line, as `[key, value]`. Two spaces continue the line before.
  const rows = ({ value, dataset }) => {
    const whole = (line) => line.replaceAll("\0", "\n");
    const lines = value.replaceAll("\n  ", "\0").replace(/\n+$/, "").split("\n");
    if (dataset.kind === "list") return lines.map((line) => ["", whole(line)]);
    // A parameter can be an object or a plain value.
    if (dataset.in === "query" && lines.length === 1 && !value.includes("=")) return [["", whole(lines[0])]];
    return lines.filter(Boolean).map((line) => {
      const at = line.indexOf("=");
      if (at < 1) throw new Error(words.pairs);
      return [line.slice(0, at).replaceAll("%3D", "="), whole(line.slice(at + 1))];
    });
  };

  const request = () => {
    let { method, path } = open.dataset;
    let body;
    let name;
    const query = [];
    const headers = new Headers();
    const code = encodeURIComponent;
    for (const field of every("[data-in]:enabled")) {
      const { value, files, dataset } = field;
      const { in: place, kind, join, media } = dataset;
      if (!value) continue;
      if (place === "parts" || place === "file") body ||= new FormData();
      const values = kind ? rows(field) : [["", value]];
      const whole = values.flatMap(([key, text]) => (key ? [key, text] : [text])).join(join || ",");
      if (place === "path") path = path.split(`{${dataset.name}}`).join(code(whole));
      if (place === "header") headers.set(dataset.name, (dataset.prefix || "") + whole);
      if (place === "user") name = value;
      if (place === "password") name = `${name || ""}:${value}`;
      if (place === "querystring") query.push(value);
      if (place === "query" && join) query.push(`${code(dataset.name)}=${code(whole).replaceAll("%2C", ",")}`);
      else if (place === "query") {
        for (const [key, text] of values) query.push(`${code(!key ? dataset.name : dataset.deep ? `${dataset.name}[${key}]` : key)}=${code(text)}`);
      }
      if (place === "body") body = value;
      if (place === "form") body = new URLSearchParams(values);
      if (place === "raw") body = files[0];
      if (media && !headers.has("Content-Type")) headers.set("Content-Type", media);
      if (place === "parts") for (const [key, text] of values) body.append(key, text);
      if (place === "file") for (const file of files) body.append(dataset.name, file);
    }
    if (name !== undefined) {
      const bytes = new TextEncoder().encode(name.includes(":") ? name : `${name}:`);
      headers.set("Authorization", `Basic ${btoa(String.fromCharCode(...bytes))}`);
    }
    const address = server.value.trim().replace(/\/+$/, "") + path;
    const more = query.length ? (address.includes("?") ? "&" : "?") + query.join("&") : "";
    // A server and a path that run into each other, as `https://a.example` and `.b.example/`, name another server.
    if (new URL(address + more).origin !== origin()) throw new Error(address);
    // After a redirect, keys and values would go to a server that the reader did not choose.
    return new Request(address + more, { method, headers, body, credentials: "omit", cache: "no-store", redirect: "error" });
  };

  // JSON with line breaks, its values as they came: `JSON.parse` changes long numbers.
  const pretty = (text) => {
    try { JSON.parse(text); } catch { return text; }
    let depth = 0;
    const line = () => `\n${"  ".repeat(Math.min(depth, 40))}`;
    return text.replace(/"[^"\\]*(?:\\.[^"\\]*)*"|[[{]\s*[\]}]|[[\]{},:]|\s+/g, (it) => {
      if (/^\s/.test(it)) return "";
      if (it === ":") return ": ";
      if (it === ",") return it + line();
      if (it === "{" || it === "[") return depth++, it + line();
      if (it === "}" || it === "]") return depth--, line() + it;
      return it[0] === '"' ? it : it[0] + it.at(-1);
    });
  };

  let stop;
  const send = async () => {
    if (!button || !every("input,textarea,select").every((field) => field.reportValidity())) return;
    stop?.abort();
    const mine = (stop = new AbortController());
    out.hidden = true;
    let wanted;
    try { wanted = request(); } catch (error) { return tell(error.message, "api-bad"); }
    const to = origin();
    tell(words.wait.replace("{server}", to));
    const from = performance.now();
    let answer;
    let data;
    try {
      answer = await fetch(wanted, { signal: mine.signal });
      data = await answer.blob();
    } catch {
      if (mine.signal.aborted) return;
      tell(words.fail.replace("{server}", to).replace("{site}", location.origin), "api-bad");
      return say.scrollIntoView({ block: "nearest" });
    }
    const time = Math.round(performance.now() - from);
    const type = answer.headers.get("Content-Type") || "";
    const readable = !type || /text|json|xml|yaml|script|urlencoded/i.test(type);
    const text = pretty(readable ? await data.slice(0, 2e6).text() : "");
    if (mine.signal.aborted) return;
    const cut = readable && (data.size > 2e6 || text.length > 2e5);
    const facts = [`${answer.status} ${answer.statusText}`.trim(), `${time} ms`, `${Math.round(data.size / 100) / 10} kB`, readable ? "" : type, cut ? words.cut : ""];
    tell(facts.filter(Boolean).join(" · "), answer.ok ? "api-ok" : "api-bad");
    out.textContent = text.slice(0, 2e5);
    out.hidden = !text;
    // On a phone, the answer is below the form.
    say.scrollIntoView({ block: "nearest" });
  };

  open.hidden = false;
  open.addEventListener("click", () => {
    recall();
    box.showModal();
  });
  server.addEventListener("input", recall);
  for (const field of keys.secrets) field.addEventListener("input", remember);
  choice?.addEventListener("change", () => {
    pick();
    remember();
  });
  box.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && event.target.matches("input:not([type=file])") && !event.isComposing) send();
  });
  button?.addEventListener("click", send);
  closes(box);
  addEventListener("storage", () => { if (box.open) recall(); });
  box.addEventListener("close", () => stop?.abort());
})();
