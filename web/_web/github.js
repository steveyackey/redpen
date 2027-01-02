// What the editor needs of GitHub, through its REST API, and its GraphQL API for many files at once. It never forces a branch.

import { renew } from './session.js';
import { get } from './store.js';

const API = 'https://api.github.com', decoder = new TextDecoder(), encoder = new TextEncoder();
const lost = () => Object.assign(new Error('GitHub does not answer. Check the connection.'), { lost: true });
/**
 * What to say about a limit of GitHub, or null when `response` is about something else. There is one for an hour, and one
 * for many requests within a minute.
 */
function limited(response, message, key) {
  const { headers, status } = response, hour = headers.get('x-ratelimit-remaining') === '0' && (status === 429 || /rate limit/i.test(message));
  if (!hour && status !== 429 && !/secondary rate limit/i.test(message)) return null;
  if (hour && !key) return 'GitHub allows no more requests for now. It allows many more when you are signed in.';
  const wait = Number(headers.get('retry-after')) || 0, at = wait ? Date.now() + wait * 1000 : hour ? Number(headers.get('x-ratelimit-reset')) * 1000 : 0;
  const when = at ? `after ${new Date(Math.ceil(at / 60000) * 60000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : 'in a few minutes';
  return `${hour ? 'GitHub’s limit for one hour is reached.' : 'GitHub got too many requests within a short time.'} Try again ${when}.`;
}
const REFUSED = { 401: 'GitHub does not accept the access token. It may have ended. Open the site again with a new one: your changes are kept.', 404: 'GitHub has no such repository or branch, or you have not let redpen into it.' };
const branchPath = (branch) => branch.split('/').map(encodeURIComponent).join('/');

export class GitHub {
  /** `token` is one that was pasted for this repository. Without it, the sign-in counts. `api` is for tests. */
  constructor({ api = API, repo, token }) { Object.assign(this, { api, base: api + '/repos/' + repo, repo, token, requests: 0 }); }

  /** What GitHub knows this person by, or nothing. */
  async key() { return this.token || await get('session'); }

  call(path, options = {}) { return this.signed((key) => this.send(path, key, options)); }

  /** Run `ask` with the access token, and once more with a new one when GitHub says that it ended. */
  async signed(ask) {
    const key = await this.key();
    try { return await ask(key); } catch (error) {
      if (error.status !== 401 || this.token || !key) throw error;
      // GitHub did nothing, so the same can be asked again.
      return ask(await renew(key));
    }
  }

  /** Who is signed in, to show it. */
  async person() { const { login, avatar_url } = await this.call('/user'); return { name: login, picture: avatar_url }; }

  /** The repositories that the person let redpen into, the last changed first, and each reason why there may be more: `{ sites: [{ name, closed, pushed }], why: [] }`. */
  async repositories() {
    const pages = async (path, name) => {
      const all = [];
      for (let page = 1; ; page++) { const some = (await this.call(`${path}?per_page=100&page=${page}`))[name]; all.push(...some); if (some.length < 100) return all; }
    };
    const why = [], lists = await Promise.all((await pages('/user/installations', 'installations')).map(({ id, account }) => pages(`/user/installations/${id}/repositories`, 'repositories').catch((error) => {
      // One that is closed to redpen, such as an organization that suspended it, says nothing about the others.
      if (error.limit || error.status !== 403 && error.status !== 404) throw error;
      why.push(`GitHub does not show what ${account?.login} has: ${error.said || error.message}`);
      return [];
    })));
    const sites = lists.flat().filter((one) => one.permissions?.push && !one.archived).map((one) => ({ name: one.full_name, closed: !!one.private, pushed: one.pushed_at ?? '' }))
      .sort((a, b) => b.pushed.localeCompare(a.pushed) || a.name.localeCompare(b.name));
    return { sites, why };
  }

  async send(path, key, { method = 'GET', body, raw }) {
    this.requests++;
    const headers = { Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json' };
    if (key) headers.Authorization = 'Bearer ' + key;
    let response;
    try {
      response = await fetch((/^\/(user|graphql)/.test(path) ? this.api : this.base) + path, { method, headers, body: body && JSON.stringify(body), cache: 'no-store', signal: AbortSignal.timeout(60000) });
      if (response.ok) return raw ? new Uint8Array(await response.arrayBuffer()) : await response.json();
    } catch { throw lost(); }
    if (response.status >= 500) throw Object.assign(lost(), { status: response.status });
    const { message = '' } = await response.json().catch(() => ({}));
    const limit = limited(response, message, key), why = limit ?? REFUSED[response.status] ?? 'GitHub refused this: ' + message;
    throw Object.assign(new Error(why), { status: response.status, said: limit ?? message, limit: !!limit });
  }

  /**
   * The files with the names `shas` in one pack, which `rp_unpack` reads, asked for as Git does it. That goes through
   * the sign-in's server, because GitHub answers no web page in this language. Returns null where that is no way: the
   * editor has no server, or it does not work, GitHub refuses its address, or there is no token.
   */
  pack(shas) {
    return this.signed(async (key) => {
      if (!key) return null;
      this.requests++;
      const line = (text) => (text.length + 4).toString(16).padStart(4, '0') + text;
      const body = [line('command=fetch\n'), line('object-format=sha1\n'), '0001', line('no-progress\n'), line('ofs-delta\n'), ...shas.map((sha) => line(`want ${sha}\n`)), line('done\n'), '0000'].join('');
      // A slow connection may take as long as it needs, but something has to come.
      const stop = new AbortController(), parts = [];
      let timer, response;
      const wait = () => { clearTimeout(timer); timer = setTimeout(() => stop.abort(), 20000); };
      wait();
      try {
        response = await fetch('/auth/git/' + this.repo, { method: 'POST', headers: { 'X-Redpen-Edit': '1', Authorization: 'Bearer ' + key }, body, cache: 'no-store', signal: stop.signal });
        const reader = response.body.getReader();
        for (let part; !(part = await reader.read()).done;) { wait(); parts.push(part.value); }
      } catch { throw lost(); } finally { clearTimeout(timer); }
      const from = response.headers.get('X-Redpen-Git'), all = new Uint8Array(await new Blob(parts).arrayBuffer());
      if (!from || from === 'github' && response.status === 429) return null;
      if (from === 'refused') throw Object.assign(new Error(JSON.parse(decoder.decode(all)).error), { status: response.status });
      if (response.status >= 500) throw lost();
      if (!response.ok) throw Object.assign(new Error(REFUSED[response.status] ?? 'GitHub refused this: ' + decoder.decode(all).slice(0, 200)), { status: response.status });
      // Each piece begins with its length. One with files begins with 1, one with an error with 3.
      const pack = [], said = [];
      for (let at = 0; at < all.length;) {
        const size = parseInt(decoder.decode(all.subarray(at, at + 4)), 16), piece = all.subarray(at + 4, at + size);
        if (size > 4 && at + size > all.length || !(size >= 0)) throw lost();
        at += Math.max(size, 4);
        if (piece[0] === 1) pack.push(piece.subarray(1)); else if (piece[0] === 3) said.push(decoder.decode(piece.subarray(1))); else if (decoder.decode(piece.subarray(0, 4)) === 'ERR ') said.push(decoder.decode(piece.subarray(4)));
      }
      if (said.length) throw new Error('GitHub refused this: ' + said.join(' ').trim());
      return new Uint8Array(await new Blob(pack).arrayBuffer());
    });
  }

  /**
   * The texts of many files in one request that goes straight to GitHub, by their id. It gives no bytes and no long
   * files: those are missing in `found`, and `left` are the ones that were too much for this request. An error with
   * `much` says that fewer may work, and one with `soon` that GitHub wants no more requests now. Needs a token.
   */
  async texts(shas) {
    const [owner, name] = this.repo.split('/');
    const query = `query($owner: String!, $name: String!) { repository(owner: $owner, name: $name) { ${shas.map((sha, i) => `f${i}: object(oid: "${sha}") { ... on Blob { text isBinary isTruncated } }`).join(' ')} } }`;
    const { data, errors = [] } = await this.call('/graphql', { method: 'POST', body: { query, variables: { owner, name } } }).catch((error) => { throw Object.assign(error, { much: error.status >= 500, soon: error.limit }); });
    // GitHub refuses here with the status of an answer, too.
    const said = errors.map((one) => one.message ?? '').join(' ').trim(), much = errors.some((one) => one.type === 'RESOURCE_LIMITS_EXCEEDED') || /timeout|timed out/i.test(said);
    if (errors.some((one) => one.type === 'RATE_LIMITED') || /rate limit/i.test(said)) throw Object.assign(new Error(/secondary/i.test(said) ? 'GitHub got too many requests within a short time. Try again in a few minutes.' : 'GitHub’s limit for one hour is reached. Try again within the hour.'), { soon: /secondary/i.test(said) });
    if (!data?.repository || errors.length && !much) throw Object.assign(new Error('GitHub refused this: ' + (said || 'it gave no files.')), { much });
    const found = [], left = [];
    shas.forEach((sha, i) => { const one = data.repository['f' + i]; if (much && (!one || one.text === null && !one.isBinary)) left.push(sha); else if (one && !one.isBinary && !one.isTruncated && one.text !== null) found.push([sha, encoder.encode(one.text)]); });
    if (much && left.length === shas.length) throw Object.assign(new Error('GitHub refused this: ' + (said || 'it was too much.')), { much });
    return { found, left };
  }

  async mainBranch() { return (await this.call('')).default_branch; }

  async branches() {
    const all = [];
    for (let page = 1; ; page++) {
      const some = await this.call('/branches?per_page=100&page=' + page);
      all.push(...some.map((one) => one.name));
      if (some.length < 100) return all;
    }
  }

  /** A new branch at the commit `sha`. It never changes one that is there. */
  async make(name, sha) {
    if (!await this.key()) throw new Error('A new branch needs somebody who is signed in to GitHub.');
    // The rules of Git for names, so that the message is about the name.
    if (!name || /[\x00-\x20\x7f~^:?*[\\]|\.\.|@\{|\/\/|^[-/]|[/.]$|^@$|(^|\/)\.|\.lock(\/|$)/.test(name)) throw new Error(`“${name}” can’t be the name of a branch. Use letters, numbers, and hyphens, such as “new-look”.`);
    try { await this.call('/git/refs', { method: 'POST', body: { ref: 'refs/heads/' + name, sha } }); } catch (error) {
      if (!error.lost && error.status !== 422) throw error;
      // The browser may have asked twice, or the answer was lost. At the same commit, it is the branch that was asked for.
      const there = await this.head(name).catch((why) => { if (why.status === 404) return null; throw why; });
      if (there === sha) return;
      if (there) throw new Error(`There is already a branch “${name}”. Choose it in the list, or take another name.`);
      throw error.lost ? error : new Error(`GitHub does not take “${name}” as the name of a branch: ${error.said}`);
    }
  }

  async head(branch) { return (await this.call('/git/ref/heads/' + branchPath(branch))).object.sha; }

  /**
   * The files of a commit: `{ tree, files, rules, outside }`. `files` maps each path below `dir` to `{ sha, mode }`.
   * `rules` has the `.gitignore` and `.gitattributes` files that say something about them, by their path in the
   * repository, and `outside` the rest, where a link may lead to.
   */
  async files(commit, dir) {
    const { tree } = await this.call('/git/commits/' + commit);
    const all = await this.call('/git/trees/' + tree.sha + '?recursive=1');
    if (all.truncated) throw new Error('This repository has more files than GitHub lists at once, so it can’t be edited here.');
    const at = dir ? dir + '/' : '', files = new Map(), rules = new Map(), outside = new Map();
    for (const { type, path, sha, mode } of all.tree) {
      if (type !== 'blob') continue;
      if (path.startsWith(at)) files.set(path.slice(at.length), { sha, mode }); else outside.set(path, sha);
      const name = path.slice(path.lastIndexOf('/') + 1), folder = path.slice(0, -name.length);
      if ((name === '.gitignore' || name === '.gitattributes') && (folder.startsWith(at) || at.startsWith(folder))) rules.set(path, sha);
    }
    return { tree: tree.sha, files, rules, outside };
  }

  /**
   * The bytes of a file. Without a token, GitHub's API answers only 60 times an hour, so public files come from
   * where GitHub serves them raw: there by the commit `at` and their path.
   */
  async blob(sha, at, path) {
    if (!this.base.startsWith(API) || await this.key()) return this.call('/git/blobs/' + sha, { raw: true });
    const response = await fetch(`https://raw.githubusercontent.com/${this.repo}/${at}/${path.split('/').map(encodeURIComponent).join('/')}`, { signal: AbortSignal.timeout(60000) }).catch(() => null);
    if (!response?.ok) throw new Error('GitHub does not hand out ' + path + '.');
    return new Uint8Array(await response.arrayBuffer());
  }

  /**
   * Make a commit on top of `head`, which is on no branch yet. `changes` are `{ path, mode, bytes, sha }`: `bytes`
   * of a new text, or only `sha` for what GitHub has already, or neither for a file that goes.
   */
  async commit({ head, tree, changes, message }) {
    const entries = [], queue = changes.values();
    await Promise.all(Array.from({ length: 4 }, async () => {
      for (const { path, mode, bytes, sha } of queue) {
        const id = bytes ? (await this.call('/git/blobs', { method: 'POST', body: { content: bytes.toBase64(), encoding: 'base64' } })).sha : sha ?? null;
        // Another name for the same bytes would be another file than the one that was shown.
        if (bytes && id !== sha) throw new Error('GitHub stored something else than what was sent for ' + path + '.');
        entries.push({ path, mode, type: 'blob', sha: id });
      }
    }));
    const made = await this.call('/git/trees', { method: 'POST', body: { base_tree: tree, tree: entries } });
    const { sha } = await this.call('/git/commits', { method: 'POST', body: { message, tree: made.sha, parents: [head] } });
    return { sha, tree: made.sha };
  }

  /** Put the branch on a commit that follows the one it is on. Returns false when somebody else moved it. */
  async move(branch, sha) {
    try { await this.call('/git/refs/heads/' + branchPath(branch), { method: 'PATCH', body: { sha, force: false } }); } catch (error) {
      if (error.status === 422 && /fast.forward/i.test(error.said)) return false;
      throw error;
    }
    return true;
  }
}
