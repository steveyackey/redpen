// "Try it" on the page of an endpoint: sends the request that the form describes, straight to the server in it.
(() => {
  const box = document.querySelector(".api-play");
  const open = document.querySelector(".api-try");
  if (!box?.showModal || !open) return;
  const one = (what) => box.querySelector(what);
  const all = (what) => [...box.querySelectorAll(what)];
  const server = one(".play-server");
  const choice = one(".play-choice");
  const say = one(".play-state");
  const out = one(".play-answer");
  const secrets = all("[data-secret]");
  const words = box.dataset;
  const tell = (text, tone = "") => {
    say.textContent = text;
    say.className = `play-state ${tone}`;
  };

  // Keys stay in this tab, each for one API and one server. What is in the fields is always what is kept for
  // the server in the form, so a key never goes to another one.
  const KEPT = "redpen-api";
  let memory = "{}";
  const kept = () => {
    try { return JSON.parse(sessionStorage.getItem(KEPT) || "{}"); } catch { return JSON.parse(memory); }
  };
  const origin = () => {
    try { return new URL(server.value).origin; } catch { return ""; }
  };
  const slot = () => `${one(".play-api").pathname} ${origin()}`;
  const pick = () => {
    const shown = choice?.value.split(" ");
    for (const part of all("[data-scheme]")) {
      part.hidden = shown && !shown.includes(part.dataset.scheme);
      for (const field of part.querySelectorAll("input")) field.disabled = part.hidden;
    }
  };
  const recall = () => {
    const mine = kept()[slot()] || {};
    for (const field of secrets) field.value = mine[field.dataset.secret] || "";
    for (const it of choice?.options || []) if (it.text === mine[""]) choice.value = it.value;
    pick();
  };
  const remember = () => {
    const now = kept();
    now[slot()] = Object.fromEntries(secrets.map((field) => [field.dataset.secret, field.value]));
    if (choice) now[slot()][""] = choice.selectedOptions[0].text;
    memory = JSON.stringify(now);
    try { sessionStorage.setItem(KEPT, memory); } catch {}
  };

  // The values of a field that has one in each line, as `[key, value]`.
  const rows = ({ value, dataset }) => {
    const lines = value.split("\n").filter(Boolean);
    if (dataset.kind === "list") return lines.map((line) => ["", line]);
    // A parameter can be an object or a plain value.
    if (dataset.in === "query" && lines.length === 1 && !value.includes("=")) return [["", lines[0]]];
    return lines.map((line) => {
      const at = line.indexOf("=");
      if (at < 1) throw new Error(words.pairs);
      return [line.slice(0, at), line.slice(at + 1)];
    });
  };

  const request = () => {
    let { method, path } = open.dataset;
    let body;
    let name;
    const query = [];
    const headers = new Headers();
    const code = encodeURIComponent;
    for (const field of all("[data-in]:enabled")) {
      const { value, files, dataset } = field;
      const { in: place, kind, join, media } = dataset;
      if (place === "parts") body ||= new FormData();
      if (!value) continue;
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
    if (!all("input,textarea,select").every((field) => field.reportValidity())) return;
    stop?.abort();
    const mine = (stop = new AbortController());
    out.hidden = true;
    let wanted;
    try { wanted = request(); } catch (error) { return tell(error.message, "api-bad"); }
    const to = origin();
    tell(words.wait.replace("{server}", to));
    const from = performance.now();
    try {
      const answer = await fetch(wanted, { signal: mine.signal });
      const data = await answer.blob();
      const time = Math.round(performance.now() - from);
      const type = answer.headers.get("Content-Type") || "";
      const size = (data.size / 1000).toLocaleString(document.documentElement.lang, { style: "unit", unit: "kilobyte", maximumFractionDigits: 1 });
      const readable = !type || /text|json|xml|yaml|script|urlencoded/i.test(type);
      let text = readable ? await data.slice(0, 2e6).text() : "";
      if (mine.signal.aborted) return;
      text = pretty(text);
      const cut = readable && (data.size > 2e6 || text.length > 2e5);
      tell([`${answer.status} ${answer.statusText}`.trim(), `${time} ms`, size, readable ? "" : type, cut ? words.cut : ""].filter(Boolean).join(" · "), answer.ok ? "api-ok" : "api-bad");
      out.textContent = text.slice(0, 2e5);
      out.hidden = !text;
      // On a phone, the answer is below the form.
      say.scrollIntoView({ block: "nearest" });
    } catch {
      if (mine.signal.aborted) return;
      tell(words.fail.replace("{server}", to).replace("{site}", location.origin), "api-bad");
      say.scrollIntoView({ block: "nearest" });
    }
  };

  open.hidden = false;
  open.addEventListener("click", () => {
    recall();
    box.showModal();
  });
  server.addEventListener("input", recall);
  for (const field of secrets) field.addEventListener("input", remember);
  choice?.addEventListener("change", () => {
    pick();
    remember();
  });
  box.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && event.target.matches("input:not([type=file])") && !event.isComposing) send();
  });
  one(".play-send").addEventListener("click", send);
  one(".play-close").addEventListener("click", () => box.close());
  box.addEventListener("close", () => stop?.abort());
})();
