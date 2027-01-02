// What the editor needs of GitHub, through its REST API, and GraphQL for many files at once. It never forces a branch.

import { renew } from './session.js';
import { get } from './store.js';

const API = 'https://api.github.com', encoder = new TextEncoder();
const SOON = 'GitHub allows no more requests for now. Try again in a few minutes.', HOUR = 'GitHub allows no more requests for now. Try again in an hour.', secondary = (said) => /secondary rate limit/i.test(said);
const branchPath = (branch) => branch.split('/').map(encodeURIComponent).join('/');

export class GitHub {
  /** `token` is one that was pasted for this repository. Without it, the sign-in counts. `api` is for tests. */
  constructor({ api = API, repo, token }) { Object.assign(this, { api, base: api + '/repos/' + repo, repo, token, requests: 0 }); }

  /** What GitHub knows this person by, or nothing. */
  async key() { return this.token || await get('session'); }

  async call(path, options = {}) {
    const key = await this.key();
    try { return await this.send(path, key, options); } catch (error) {
      if (error.status !== 401 || this.token || !key) throw error;
      // GitHub did nothing, so the same can be asked again.
      return this.send(path, await renew(key), options);
    }
  }

  /** The repositories that the person let redpen into, and why there may be more: `{ names, why }`. */
  async repositories() {
    const pages = async (path, name) => {
      const all = [];
      for (let page = 1; ; page++) { const some = (await this.call(`${path}?per_page=100&page=${page}`))[name]; all.push(...some); if (some.length < 100) return all; }
    };
    const why = [], lists = await Promise.all((await pages('/user/installations', 'installations')).map(({ id, account }) => pages(`/user/installations/${id}/repositories`, 'repositories').catch((error) => {
      // One that is closed to redpen, such as an organization that suspended it, says nothing about the others.
      if (error.status !== 403 && error.status !== 404) throw error;
      why.push(`GitHub does not show what ${account?.login} has: ${error.said || error.message}`);
      return [];
    })));
    const names = lists.flat().filter((one) => one.permissions?.push && !one.archived).map((one) => one.full_name).sort((a, b) => a.localeCompare(b));
    return { names, why: why.join(' ') };
  }

  async send(path, key, { method = 'GET', body, raw, wait = 60000 }) {
    this.requests++;
    const headers = { Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json' };
    if (key) headers.Authorization = 'Bearer ' + key;
    const lost = () => Object.assign(new Error('GitHub does not answer. Check the connection.'), { lost: true });
    const signal = AbortSignal.timeout(wait);
    let response;
    try {
      response = await fetch((/^\/(user\/|graphql$)/.test(path) ? this.api : this.base) + path, { method, headers, body: body && JSON.stringify(body), cache: 'no-store', signal });
      if (response.ok) return raw ? new Uint8Array(await response.arrayBuffer()) : await response.json();
    } catch { throw Object.assign(lost(), { slow: signal.aborted }); }
    if (response.status >= 500) throw Object.assign(lost(), { status: response.status });
    const { message = '' } = await response.json().catch(() => ({}));
    const soon = secondary(message), limit = soon || response.headers.get('x-ratelimit-remaining') === '0' || response.status === 429;
    const why = soon ? SOON : limit ? 'GitHub allows no more requests for now. ' + (key ? 'Try again in an hour.' : 'It allows many more when you are signed in.')
      : { 401: 'GitHub does not accept the access token. It may have ended. Open the site again with a new one: your changes are kept.', 404: 'GitHub has no such repository or branch, or you have not let redpen into it.' }[response.status] ?? 'GitHub refused this: ' + message;
    throw Object.assign(new Error(why), { status: response.status, said: message });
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
   * The texts of many files in one request, by their id. `null` is a file that has to be asked for with `blob`, because
   * GitHub gives no bytes and no long files here. One that is missing was too much for this request. An error with
   * `much` or `slow` says that fewer may work. Needs a token.
   */
  async texts(shas, wait) {
    const [owner, name] = this.repo.split('/');
    const query = `query($owner: String!, $name: String!) { repository(owner: $owner, name: $name) { ${shas.map((sha, i) => `f${i}: object(oid: "${sha}") { ... on Blob { text isBinary isTruncated } }`).join(' ')} } }`;
    let reply;
    try { reply = await this.call('/graphql', { method: 'POST', body: { query, variables: { owner, name } }, wait }); } catch (error) { throw Object.assign(error, { much: error.status >= 500 }); }
    // GitHub says here that it refuses, too, with the status of an answer.
    const { data, errors = [] } = reply, said = errors.map((one) => one.message ?? '').join(' ');
    if (secondary(said)) throw new Error(SOON);
    if (errors.some((one) => one.type === 'RATE_LIMITED') || /rate limit/i.test(said)) throw new Error(HOUR);
    const much = errors.some((one) => one.type === 'RESOURCE_LIMITS_EXCEEDED') || /timeout|timed out/i.test(said);
    if (!data?.repository || errors.length && !much) throw Object.assign(new Error('GitHub refused this: ' + (said || 'it gave no files.')), { much });
    const found = new Map();
    shas.forEach((sha, i) => { const one = data?.repository?.['f' + i]; if (one) found.set(sha, one.isBinary || one.isTruncated || one.text === null ? null : encoder.encode(one.text)); });
    if (!found.size && much) throw Object.assign(new Error('GitHub refused this: ' + (said || 'it was too much.')), { much });
    return found;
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
