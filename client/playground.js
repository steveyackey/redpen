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
  const SERVER = "@server";
  const memory = {};
  const read = (where) => {
    let found;
    try { found = JSON.parse(window[where].getItem(KEPT)); } catch { found = memory[where]; }
    // Somebody else may have written there.
    return Object.fromEntries(Object.entries(found || {}).filter(([, pairs]) => Array.isArray(pairs) && pairs.every(Array.isArray)));
  };
  const write = (where, all) => {
    memory[where] = undefined;
    try { window[where].setItem(KEPT, JSON.stringify(all)); } catch {
      // Without a storage, a key lasts as long as the page.
      if (where === "localStorage") return false;
      memory[where] = all;
    }
    return true;
  };
  const here = () => read("sessionStorage");
  const lasting = () => read("localStorage");
  const api = `${(auth || box).dataset.api} `;
  const hasKey = (pairs) => !!pairs?.some(([name, value]) => name && name !== SERVER && value);
  // A key of the tab goes before one of the device.
  const lastsAt = (slot) => hasKey(lasting()[slot]) && !hasKey(here()[slot]);
  const at = (slot) => new Map((lastsAt(slot) ? lasting() : here())[slot]);
  const originOf = (address) => {
    try { return new URL(address).origin; } catch { return ""; }
  };
  let show = () => {};

  // The fields for keys in a dialog, and the server that they are for.
  const keysIn = (dialog, shown, lasts) => {
    const server = dialog.querySelector(".play-server");
    const secrets = [...dialog.querySelectorAll("[data-secret]")];
    const origin = () => originOf(server.value);
    const slot = () => api + origin();
    // Whether the fields have keys that were typed before there was a server, and whether what they show is from the device.
    let waiting = false;
    let fromDevice = false;
    const keys = {
      server, origin,
      // The address of a server that has a key and that this page can use: the one in the field, one of the file, or,
      // where the page has no servers of its own, the one that the reader typed.
      known() {
        const all = { ...lasting(), ...here() };
        const signed = Object.keys(all).filter((it) => it.startsWith(api) && hasKey([...at(it)])).map((it) => it.slice(api.length));
        const offered = [server.value, server.defaultValue, ...[...(server.list?.options || [])].map((it) => it.value)];
        const match = offered.find((it) => it && signed.includes(originOf(it)));
        if (server.dataset.own || (match && originOf(match) === origin())) return match;
        return at(api + (match ? originOf(match) : signed[0])).get(SERVER) || match;
      },
      recall() {
        fromDevice = lastsAt(slot());
        waiting = false;
        const mine = at(slot());
        for (const field of secrets) field.value = mine.get(field.dataset.secret) || "";
        if (lasts) lasts.checked = fromDevice;
        shown(mine);
      },
      // Starts with a server that has a key, unless the reader chose another one.
      begin() {
        if (!origin() || server.value === server.defaultValue) server.value = keys.known() || server.defaultValue;
        keys.recall();
        dialog.showModal();
      },
      save(more = []) {
        if (!origin()) return void (waiting = true);
        const wanted = lasts ? lasts.checked : fromDevice;
        const [tab, device] = [here(), lasting()];
        // Fields that don't show what is kept take nothing away from it.
        const joins = waiting || (wanted && !fromDevice && slot() in device);
        const mine = new Map([...(joins && wanted && device[slot()] || []), ...((fromDevice ? device : tab)[slot()] || [])]);
        for (const [key, value] of [...secrets.map((field) => [field.dataset.secret, field.value]), ...more, [SERVER, server.value]]) if (value) mine.set(key, value); else if (!joins) mine.delete(key);
        if (wanted || fromDevice) delete device[slot()];
        delete tab[slot()];
        (wanted ? device : tab)[slot()] = [...mine];
        fromDevice = wanted;
        if (!write("localStorage", device) && wanted) {
          // Not even the old key stays there, or it would come back.
          delete device[slot()];
          write("localStorage", device);
          tab[slot()] = [...mine];
          fromDevice = false;
          if (lasts) lasts.checked = false;
        }
        write("sessionStorage", tab);
        if (joins) keys.recall();
        show();
      },
    };
    server.addEventListener("input", () => { if (!waiting) keys.recall(); });
    server.addEventListener("change", () => { if (secrets.some((field) => field.value)) keys.save(); else keys.recall(); });
    // A key that still waits for its server is gone then, and a device that has no key any more remembers no new one.
    dialog.addEventListener("close", () => {
      waiting = false;
      const device = lasting();
      if (!(slot() in device) || hasKey(device[slot()])) return;
      delete device[slot()];
      write("localStorage", device);
    });
    for (const field of [...secrets, ...(lasts ? [lasts] : [])]) field.addEventListener("input", () => keys.save());
    dialog.querySelector(".play-close").addEventListener("click", () => dialog.close());
    // Signed out, or in, in another tab.
    addEventListener("storage", () => {
      show();
      if (dialog.open && !waiting) keys.recall();
    });
    return keys;
  };

  const authorize = document.querySelector(".api-authorize");
  if (auth && authorize) {
    const name = authorize.textContent;
    const keys = keysIn(auth, () => {}, auth.querySelector(".play-lasts"));
    show = () => { authorize.textContent = keys.known() ? `✓ ${authorize.dataset.on}` : name; };
    show();
    authorize.hidden = false;
    authorize.addEventListener("click", keys.begin);
    const done = () => {
      // A key without a server is of no use.
      const typed = [...auth.querySelectorAll("[data-secret]")].some((field) => field.value);
      if (typed && !keys.server.reportValidity()) return;
      if (typed) keys.save();
      auth.close();
    };
    auth.querySelector(".play-done").addEventListener("click", done);
    auth.addEventListener("keydown", (event) => { if (event.key === "Enter" && event.target.matches("input:not([type=checkbox])") && !event.isComposing) done(); });
    auth.querySelector(".play-out").addEventListener("click", () => {
      for (const where of ["localStorage", "sessionStorage"]) write(where, Object.fromEntries(Object.entries(read(where)).filter(([slot]) => !slot.startsWith(api))));
      keys.recall();
      show();
      auth.close();
    });
  }
  if (!box || !open) return;

  const one = (what) => box.querySelector(what);
  const every = (what) => [...box.querySelectorAll(what)];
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
  // The way to sign in that was chosen last, or else the first that has its keys.
  const shown = (mine) => {
    const options = [...(choice?.options || [])];
    const filled = (it) => it.value.split(" ").every((part) => [...one(`[data-scheme="${part}"]`).querySelectorAll("input")].some((field) => field.value));
    const last = options.find((it) => it.text === mine.get(""));
    const best = last && filled(last) ? last : options.find(filled) || last;
    if (best) choice.value = best.value;
    pick();
  };
  const keys = keysIn(box, shown);
  const { server, origin } = keys;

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
  open.addEventListener("click", keys.begin);
  choice?.addEventListener("change", () => {
    pick();
    keys.save([["", choice.selectedOptions[0].text]]);
  });
  box.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && event.target.matches("input:not([type=file])") && !event.isComposing) send();
  });
  button?.addEventListener("click", send);
  box.addEventListener("close", () => stop?.abort());
})();
