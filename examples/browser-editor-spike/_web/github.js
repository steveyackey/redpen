// What the editor needs of GitHub, through its REST API. It never forces a branch.

export class GitHub {
  constructor({ api = 'https://api.github.com', repo, token }) { Object.assign(this, { base: api + '/repos/' + repo, repo, token, requests: 0 }); }

  async call(path, { method = 'GET', body, raw } = {}) {
    this.requests++;
    const headers = { Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json' };
    if (this.token) headers.Authorization = 'Bearer ' + this.token;
    let response;
    try { response = await fetch(this.base + path, { method, headers, body: body && JSON.stringify(body), cache: 'no-store', signal: AbortSignal.timeout(30000) }); } catch { throw new Error('GitHub does not answer. Check the connection.'); }
    if (response.ok) return raw ? new Uint8Array(await response.arrayBuffer()) : response.json();
    const { message = '' } = await response.json().catch(() => ({}));
    const why = { 401: 'GitHub does not accept the token.', 403: 'GitHub refused this: ' + message, 404: 'GitHub has no such repository or branch, or the token can’t see it.' }[response.status] ?? 'GitHub says: ' + message;
    throw Object.assign(new Error(why), { status: response.status });
  }

  async mainBranch() { return (await this.call('')).default_branch; }
  async branches() { return (await this.call('/branches?per_page=100')).map((one) => one.name); }
  async head(branch) { return (await this.call('/git/ref/heads/' + branch.split('/').map(encodeURIComponent).join('/'))).object.sha; }

  /** The files of a commit: `{ tree, files: Map(path → { sha, mode }) }`, only those below `dir`. */
  async files(commit, dir) {
    this.at = commit;
    const { tree } = await this.call('/git/commits/' + commit);
    const all = await this.call('/git/trees/' + tree.sha + '?recursive=1');
    if (all.truncated) throw new Error('This repository has more files than GitHub lists at once.');
    const at = dir ? dir + '/' : '';
    return { tree: tree.sha, files: new Map(all.tree.filter((one) => one.type === 'blob' && one.path.startsWith(at)).map((one) => [one.path.slice(at.length), { sha: one.sha, mode: one.mode }])) };
  }

  /** The bytes of a file. Without a token, GitHub's API answers only 60 times an hour, so public files come from where GitHub serves them raw. */
  async blob(sha, path) {
    if (this.token || this.base !== 'https://api.github.com/repos/' + this.repo) return this.call('/git/blobs/' + sha, { raw: true });
    const response = await fetch(`https://raw.githubusercontent.com/${this.repo}/${this.at}/${path.split('/').map(encodeURIComponent).join('/')}`, { signal: AbortSignal.timeout(30000) }).catch(() => null);
    if (!response?.ok) throw new Error('GitHub does not hand out ' + path + '.');
    return new Uint8Array(await response.arrayBuffer());
  }

  /** Commit `changes` (path → bytes, or null for a removed file) on top of `head`. Returns the new commit, or null when the branch moved on. */
  async commit({ branch, head, tree, dir, changes, files, message }) {
    const at = dir ? dir + '/' : '';
    const entries = await Promise.all([...changes].map(async ([path, bytes]) => {
      const mode = files.get(path)?.mode ?? '100644';
      if (!bytes) return { path: at + path, mode, type: 'blob', sha: null };
      const { sha } = await this.call('/git/blobs', { method: 'POST', body: { content: bytes.toBase64(), encoding: 'base64' } });
      return { path: at + path, mode, type: 'blob', sha };
    }));
    const made = await this.call('/git/trees', { method: 'POST', body: { base_tree: tree, tree: entries } });
    const commit = await this.call('/git/commits', { method: 'POST', body: { message, tree: made.sha, parents: [head] } });
    try { await this.call('/git/refs/heads/' + branch.split('/').map(encodeURIComponent).join('/'), { method: 'PATCH', body: { sha: commit.sha, force: false } }); } catch (error) { if (error.status === 422) return null; throw error; }
    return commit.sha;
  }
}
