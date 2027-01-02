// Passes what Git asks GitHub on. GitHub lets no other website's pages talk to it in Git's own language, which gives
// any number of files in one answer. This keeps nothing and can only read: `git-upload-pack` is how Git fetches.
const refuse = (status, error) => Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store', 'X-Redpen-Git': 'refused' } });

/** Answers `POST /auth/git/OWNER/REPO`. `X-Redpen-Git` says whose answer it is: of `github`, or `refused` here. */
export async function git(request, env) {
  // Browsers let no other website send this header.
  if (request.method !== 'POST' || request.headers.get('X-Redpen-Edit') !== '1') return refuse(403, 'Only the editor may ask this.');
  const [, repo] = new URL(request.url).pathname.match(/^\/auth\/git\/([\w-]+\/[\w.-]+)$/) ?? [];
  if (!repo) return refuse(404, 'Not found.');
  // Nothing else of what the browser sent goes on: its cookie is the sign-in.
  const headers = { 'Git-Protocol': 'version=2', 'Content-Type': 'application/x-git-upload-pack-request', Accept: 'application/x-git-upload-pack-result', 'User-Agent': 'git/redpen-editor' };
  const [, key] = request.headers.get('Authorization')?.match(/^Bearer ([\w.-]+)$/) ?? [];
  // Whoever has no token needs none of this: public files are at an address of GitHub that every page may read.
  if (!key) return refuse(401, 'Sign in first.');
  headers.Authorization = 'Basic ' + btoa('x-access-token:' + key);
  // In one piece, because it may have to be sent again.
  const body = await request.arrayBuffer();
  let answer;
  try { answer = await fetch(`${env.GITHUB ?? 'https://github.com'}/${repo}.git/git-upload-pack`, { method: 'POST', headers, body, redirect: 'manual' }); } catch { return refuse(502, 'GitHub does not answer.'); }
  if (answer.status >= 300 && answer.status < 400) return refuse(502, 'The repository has another name or owner now. Open it by that one.');
  const wait = answer.headers.get('Retry-After');
  return new Response(answer.body, { status: answer.status, headers: { ...wait && { 'Retry-After': wait }, 'Content-Type': 'application/x-git-upload-pack-result', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store, no-transform', 'X-Redpen-Git': 'github' } });
}
