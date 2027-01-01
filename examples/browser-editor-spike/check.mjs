// The whole way in headless Chrome: open a repository, write, publish, and see what Git has then.
// GitHub is played by a small server over a bare repository here. Usage: node check.mjs [folder for pictures]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const here = import.meta.dirname, pictures = process.argv[2];
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'redpen-web-')), bare = path.join(work, 'online.git'), other = path.join(work, 'other');
const git = (dir, ...args) => execFileSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@t.example', '-c', 'commit.gpgsign=false', ...args], { cwd: dir, encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] }).trim();
git(work, 'init', '-q', '--bare', '-b', 'main', bare);
git(work, 'clone', '-q', bare, other);
fs.cpSync(path.join(here, '../../site'), path.join(other, 'site'), { recursive: true, filter: (name) => !name.endsWith('/public') });
fs.writeFileSync(path.join(other, 'README.md'), 'Not part of the site.\n');
git(other, 'checkout', '-q', '-b', 'main'); git(other, 'add', '-A'); git(other, 'commit', '-qm', 'start'); git(other, 'push', '-q', 'origin', 'main');
git(other, 'push', '-q', 'origin', 'main:refs/heads/new-look');

const calls = [];
const github = http.createServer(async (req, res) => {
  const send = (status, body, type = 'application/json') => { res.writeHead(status, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, PATCH', 'Content-Type': type }); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
  if (req.method === 'OPTIONS') return send(204, '');
  const parts = []; for await (const part of req) parts.push(part);
  const body = parts.length ? JSON.parse(Buffer.concat(parts)) : null;
  const url = new URL(req.url, 'http://x'), at = url.pathname.replace('/repos/me/site', '');
  calls.push(req.method + ' ' + at);
  if (req.headers.authorization !== 'Bearer good') return send(401, { message: 'Bad credentials' });
  const env = { ...process.env, GIT_INDEX_FILE: path.join(work, 'index' + calls.length), GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@t' };
  const run = (args, input) => execFileSync('git', args, { cwd: bare, env, input, maxBuffer: 1e9, stdio: ['pipe', 'pipe', 'ignore'] });
  const line = (...all) => run(...all).toString().trim();
  try {
    let m;
    if (at === '') return send(200, { default_branch: 'main' });
    if (at === '/branches') return send(200, line(['for-each-ref', '--format=%(refname:short)', 'refs/heads']).split('\n').map((name) => ({ name })));
    if (m = at.match(/^\/git\/ref\/heads\/(.+)$/)) return send(200, { object: { sha: line(['rev-parse', '--verify', 'refs/heads/' + m[1]]) } });
    if (m = at.match(/^\/git\/commits\/(\w+)$/)) return send(200, { tree: { sha: line(['rev-parse', m[1] + '^{tree}']) } });
    if ((m = at.match(/^\/git\/trees\/(\w+)$/)) && req.method === 'GET') return send(200, { truncated: false, tree: line(['ls-tree', '-r', '-z', m[1]]).split('\0').filter(Boolean).map((one) => { const [, mode, type, sha, name] = one.match(/^(\d+) (\w+) (\w+)\t(.*)$/s); return { mode, type, sha, path: name }; }) });
    if (m = at.match(/^\/git\/blobs\/(\w+)$/)) return send(200, run(['cat-file', 'blob', m[1]]), 'application/vnd.github.raw+json');
    if (at === '/git/blobs') return send(201, { sha: line(['hash-object', '-w', '--stdin'], Buffer.from(body.content, 'base64')) });
    if (at === '/git/trees') {
      run(['read-tree', body.base_tree]);
      for (const one of body.tree) if (one.sha) run(['update-index', '--add', '--cacheinfo', `${one.mode},${one.sha},${one.path}`]); else run(['update-index', '--force-remove', one.path]);
      return send(201, { sha: line(['write-tree']) });
    }
    if (at === '/git/commits') return send(201, { sha: line(['commit-tree', body.tree, '-p', body.parents[0], '-m', body.message]) });
    if (m = at.match(/^\/git\/refs\/heads\/(.+)$/)) {
      const old = line(['rev-parse', 'refs/heads/' + m[1]]);
      try { run(['merge-base', '--is-ancestor', old, body.sha]); } catch { return send(422, { message: 'Update is not a fast forward' }); }
      run(['update-ref', 'refs/heads/' + m[1], body.sha, old]);
      return send(200, {});
    }
  } catch { }
  send(404, { message: 'Not Found' });
});
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm' };
const host = http.createServer((req, res) => {
  const name = path.join(here, new URL(req.url, 'http://x').pathname.replace(/\/$/, '/index.html'));
  if (!fs.existsSync(name)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(name)] ?? 'text/plain' }); res.end(fs.readFileSync(name));
});
const listen = (server) => new Promise((done) => server.listen(0, '127.0.0.1', () => done('http://127.0.0.1:' + server.address().port)));
const api = await listen(github), app = await listen(host);

const browser = await chromium.launch();
let failed = 0;
const expect = (what, is, wanted) => { const ok = JSON.stringify(is) === JSON.stringify(wanted); if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : '\n     is     ' + JSON.stringify(is) + '\n     wanted ' + JSON.stringify(wanted)); };
try {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })).newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', (error) => { failed++; console.log('FAIL page error', error.message); });
  page.on('console', (one) => one.type() === 'error' && console.log('     console:', one.text().slice(0, 200)));
  const shot = (name) => pictures && page.screenshot({ path: path.join(pictures, name + '.png') });
  const sign = async (token) => {
    await page.goto(`${app}/_web/?api=${encodeURIComponent(api)}`);
    await page.fill('[name=repo]', 'me/site'); await page.fill('[name=dir]', 'site'); await page.fill('[name=token]', token);
    await page.click('button');
  };
  const body = () => page.frameLocator('#page');
  const openPage = async (name) => { await page.goto(`${app}/_redpen/edit`); await page.goto(`${app}/_redpen/edit#${encodeURIComponent(name)}`); await body().locator('main h1, article h1').first().waitFor(); };
  const saved = () => page.waitForFunction(() => document.querySelector('#status').textContent.trim() === 'Saved');
  const type = async (text) => { const p = body().locator('[contenteditable] p, p[contenteditable]').first(); await p.click(); await page.keyboard.press('End'); await page.keyboard.type(text); await page.waitForTimeout(100); await saved(); };
  const publish = async () => { await page.click('#publish'); await page.locator('#dialog button', { hasText: 'Put online' }).waitFor(); };

  await sign('bad');
  await page.getByText('GitHub does not accept the token.').waitFor();
  expect('a wrong token is refused', true, true);

  let from = Date.now();
  await sign('good');
  await page.waitForURL('**/_redpen/edit*'); await page.locator('#tree').getByText('Documentation').first().waitFor();
  console.log('     first opening took', Date.now() - from, 'ms and', calls.length, 'requests');
  await page.locator('#branch').waitFor();
  expect('the branch is shown', await page.locator('#branch option:checked').textContent(), '⎇ main');

  const file = 'content/docs/guides/components.md';
  await openPage(file);
  await shot('editor');
  await type(' Written in a browser.');
  expect('nothing is online before Publish', git(bare, 'log', '--format=%s', 'main'), 'start');

  // The browser may stop a service worker at any time.
  const cdp = await browser.newBrowserCDPSession();
  await page.goto('about:blank');
  const worker = (await cdp.send('Target.getTargets')).targetInfos.find((one) => one.type === 'service_worker');
  await cdp.send('Target.closeTarget', { targetId: worker.targetId });
  from = Date.now(); calls.length = 0;
  await openPage(file);
  console.log('     opening it again took', Date.now() - from, 'ms and', calls.length, 'requests');
  expect('the text is still there after the worker was stopped', await body().getByText('Written in a browser.').count(), 1);

  await publish();
  await shot('publish');
  expect('the list', (await page.locator('#dialog .rows li').allInnerTexts()).map((one) => one.replace(/\n+/g, ' | ')), ['Your own components | content/docs/guides/components.md | Changed']);
  await page.locator('#dialog button', { hasText: 'Put online' }).click();
  await page.getByText('It is on its way.').waitFor();
  expect('one commit with the sentence and the date', [git(bare, 'log', '--format=%s', 'main'), git(bare, 'show', '--name-only', '--format=', 'main'), git(bare, 'show', '--format=', 'main').split('\n').filter((one) => /^[+-][^+-]/.test(one)).length, git(bare, 'show', 'main:site/' + file).includes('Written in a browser.')], ['Update “Your own components”\nstart', 'site/' + file, 4, true]);

  // Somebody else publishes first: another page, and then the same one.
  const theirs = (name, words) => { git(other, 'pull', '-q', 'origin', 'main'); fs.appendFileSync(path.join(other, 'site', name), words); git(other, 'commit', '-qam', 'theirs'); git(other, 'push', '-q', 'origin', 'main'); };
  theirs('content/docs/index.md', '\nFrom somebody else.\n');
  await page.waitForTimeout(300);
  await type(' Again.');
  await publish();
  await page.locator('#dialog button', { hasText: 'Put online' }).click();
  await page.getByText('Somebody else put changes online meanwhile.').waitFor();
  await shot('joined');
  await page.locator('#dialog button', { hasText: 'Put online' }).click();
  await page.getByText('It is on its way.').last().waitFor(); await page.waitForTimeout(500);
  expect('both are online', [git(bare, 'log', '--format=%s', 'main'), git(bare, 'show', 'main:site/content/docs/index.md').includes('somebody else')], ['Update “Your own components”\ntheirs\nUpdate “Your own components”\nstart', true]);
  await openPage('content/docs/index.md');
  expect('their text is in the editor', await body().getByText('From somebody else.').count(), 1);

  await openPage(file);
  await type(' Mine.');
  theirs(file, '\nTheirs.\n');
  const head = git(bare, 'rev-parse', 'main');
  await publish();
  await page.locator('#dialog button', { hasText: 'Put online' }).click();
  await page.getByText('Somebody else changed the same text as you').waitFor();
  expect('a clash puts nothing online', [git(bare, 'rev-parse', 'main') === head, await body().getByText('Mine.').count()], [true, 1]);
  await page.keyboard.press('Escape');

  // A pasted picture is made smaller by redpen itself, and goes to Git with the rest.
  const added = await page.evaluate(async () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 2400, height: 1600 }), draw = canvas.getContext('2d');
    const all = draw.createImageData(2400, 1600);
    for (let i = 0; i < all.data.length; i += 4) { const x = i / 4 % 2400, y = i / 9600 | 0, noise = Math.random() * 24; all.data.set([x / 10 + noise, y / 8 + noise, 120 + 80 * Math.sin(x / 90) + noise, 255], i); }
    draw.putImageData(all, 0, 0);
    const blob = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', .95)), from = performance.now();
    const answer = await (await fetch('/_redpen/api/upload?name=Big%20one.jpg', { method: 'POST', body: blob, headers: { 'X-Redpen-Edit': '1' } })).json();
    const shown = await (await fetch(answer.url)).blob(), { width } = await createImageBitmap(shown);
    return { ...answer, ms: Math.round(performance.now() - from), width };
  });
  console.log('     a picture of', added.before, 'bytes became', added.after, 'in', added.ms, 'ms');
  expect('the picture is smaller and can be shown', [added.width, added.after < added.before], [1600, true]);

  // The branch can't change under unpublished text.
  const said = new Promise((done) => page.once('dialog', async (dialog) => { done(dialog.message()); await dialog.accept(); }));
  await page.selectOption('#branch', 'new-look');
  expect('another branch has to wait', await said, 'Publish your changes first. They belong to the branch main.');

  // A page of the site, with the site's own style and none of its scripts.
  const view = await page.context().newPage();
  await view.goto(app + '/docs/guides/components/');
  expect('View shows the page with the change', await view.getByText('Mine.').count(), 1);
  const picture = await view.evaluate(async () => { const all = await fetch('/'); const found = [...new DOMParser().parseFromString(await all.text(), 'text/html').images].map((one) => one.getAttribute('src')).find((src) => src?.startsWith('/')); const reply = await fetch(found); return [reply.status, (await reply.arrayBuffer()).byteLength > 1000]; }).catch((error) => error.message);
  expect('a picture comes from the repository when it is shown', picture, [200, true]);
} catch (error) { failed++; console.log('FAIL', error.message.slice(0, 600)); } finally {
  await browser.close(); github.close(); host.close(); github.closeAllConnections(); host.closeAllConnections(); fs.rmSync(work, { recursive: true, force: true });
}
console.log(failed ? failed + ' failed' : 'all ok');
process.exitCode = failed ? 1 : 0;
