// Runs redpen's editor server as WebAssembly. Nothing here knows about GitHub or service workers.

const encoder = new TextEncoder(), decoder = new TextDecoder();

export class Engine {
  /** `module` is a compiled WebAssembly.Module of redpen. */
  static async start(module) {
    const engine = new Engine();
    const instance = await WebAssembly.instantiate(module, { env: {
      rp_take: (at, length) => { engine.taken = new Uint8Array(engine.wasm.memory.buffer, at >>> 0, length >>> 0).slice(); },
      rp_wall_ms: () => Date.now(),
      rp_zone_minutes: (at) => -new Date(at).getTimezoneOffset(),
    } });
    engine.wasm = instance.exports;
    engine.wasm.__wasm_call_ctors?.();
    engine.site = engine.wasm.rp_new();
    return engine;
  }

  /** Call an export with byte arrays, and return what it handed back. */
  call(name, ...parts) {
    const { blood_alloc, blood_free, memory } = this.wasm;
    const held = parts.map((part) => {
      const bytes = typeof part === 'string' ? encoder.encode(part) : part;
      if (!bytes.length) return [0, 0];
      const at = blood_alloc(bytes.length, 16) >>> 0;
      if (!at) throw new Error('out of memory');
      new Uint8Array(memory.buffer, at, bytes.length).set(bytes);
      return [at, bytes.length];
    });
    this.taken = new Uint8Array();
    let result;
    // After a crash its memory can't be trusted, and a new one starts from what is stored.
    try { result = this.wasm[name](this.site, ...held.flat()); } catch (error) { this.dead = true; throw new Error(`The editor stopped at this. What was saved before is still there. The cause: ${this.wasm[name] ? error.message : 'parts of two versions'} (${name}).`); }
    for (const [at, length] of held) if (length) blood_free(at, length);
    return result === undefined ? this.taken : result;
  }

  put(path, bytes) { if (this.call('rp_put', path, bytes)) throw new Error('could not store ' + path); }
  /** Returns why the site can't be opened, or an empty text. */
  open() { return decoder.decode(this.call('rp_open')); }
  /** Say when files were written before the site was opened: path → milliseconds. */
  written(times) { if (times.size) this.call('rp_written', [...times].map(([path, at]) => at + ' ' + path).join('\n')); }
  /** Returns why a site with this `site.yaml` can't be opened, or an empty text. */
  usable(config) { return decoder.decode(this.call('rp_usable', config)); }
  read(path) { return this.call('rp_read', path); }
  list() { return decoder.decode(this.call('rp_list')).split('\n').filter(Boolean); }

  /** The files in a pack of Git. */
  unpack(pack) {
    const all = this.call('rp_unpack', pack), files = [], sizes = new DataView(all.buffer, all.byteOffset, all.length);
    for (let at = 0; at < all.length;) { const size = sizes.getUint32(at, true); files.push(all.slice(at + 4, at + 4 + size)); at += 4 + size; }
    return files;
  }

  /** Two versions of a file together, or null when a person has to choose a `side`: `mine` or `theirs`. */
  merge(path, side, base, mine, theirs) { const both = this.call('rp_merge', path, side, base, mine, theirs); return both.length ? both.slice(1) : null; }

  /** `{ status, headers, body }` for a request as a browser would send it to `redpen edit`. */
  ask(method, target, headers = {}, body = new Uint8Array()) {
    const head = `${method} ${target} HTTP/1.1\r\nHost: localhost\r\n${Object.entries(headers).map(([name, value]) => `${name}: ${value}\r\n`).join('')}Content-Length: ${body.length}\r\n\r\n`;
    const reply = this.call('rp_ask', head, body);
    let end = 0;
    while (end < reply.length && !(reply[end] === 13 && reply[end + 1] === 10 && reply[end + 2] === 13 && reply[end + 3] === 10)) end++;
    const [status, ...lines] = decoder.decode(reply.subarray(0, end)).split('\r\n');
    const pairs = lines.map((line) => [line.slice(0, line.indexOf(':')), line.slice(line.indexOf(':') + 1).trim()]).filter(([name]) => !/^(connection|content-length)$/i.test(name));
    return { status: Number(status.split(' ')[1]), headers: pairs, body: reply.subarray(end + 4) };
  }
}
