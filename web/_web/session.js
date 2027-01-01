// The sign-in with GitHub. Its long-lived part is in a cookie that no script can read, and `web/signin` trades it for
// an access token, which ends after eight hours. Only that token is kept here, as `session`.
import { get, put, step } from './store.js';

/** One at a time: each renewal brings a new cookie, and none may come after somebody signed out. */
let last = Promise.resolve();
const alone = (job) => { const mine = last.then(job); last = mine.catch(() => {}); return mine; };
const ask = async (action, options) => {
  const response = await fetch('/auth/' + action, { headers: { 'X-Redpen-Edit': '1' }, cache: 'no-store', signal: AbortSignal.timeout(30000), ...options }).catch(() => null);
  if (!response) throw new Error('The sign-in does not answer. Check the connection, and try again.');
  if (response.status >= 500) throw new Error('The sign-in does not work now: ' + (await response.json().then(({ error }) => error, () => '') || 'error ' + response.status));
  return response;
};

/** A new access token in the place of `old`. */
export const renew = (old) => alone(async () => {
  const now = await get('session');
  if (now && now !== old) return now;
  const response = await ask('token', { method: 'POST' });
  if (!response.ok) throw Object.assign(new Error('Your sign-in with GitHub has ended. Sign in again on the page where you open a site: your changes are kept.'), { status: response.status });
  const { token } = await response.json();
  await put('session', token);
  return token;
});

/** `null` where this editor has no sign-in, or else `{ signed, install }`. */
export async function account() {
  const response = await ask('app');
  if (!response.ok || !response.headers.get('Content-Type')?.includes('json')) return null;
  const { signed, install } = await response.json();
  if (signed && !await get('session')) await renew().catch((error) => { if (error.status !== 401) throw error; });
  return { signed: signed && !!await get('session'), install };
}

/** Also before somebody signs in, who may be another person. */
export const signOut = () => alone(async () => {
  const response = await ask('out', { method: 'POST' });
  if (!response.ok) throw new Error('Signing out did not work. Try again.');
  await step(() => ({ gone: ['session'] }));
});
