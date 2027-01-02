import { createWorker } from "./blood-worker.min.js";
import { git } from "./git.js";
import wasm from "./signin.wasm";
// Workers share their outgoing addresses, and GitHub refuses some of them for what others did. A request that goes through
// Cloudflare's cache leaves from another one. Nothing is cached: these are POST requests, and may be kept for 0 seconds.
// GitHub did nothing with a refused request, so a code or a token that works only once still works.
const direct = globalThis.fetch;
globalThis.fetch = async (address, options) => {
  let answer = await direct(address, options);
  for (let tries = 0; answer.status === 429 && tries < 2; tries++) {
    await answer.body?.cancel();
    answer = await direct(address, { ...options, cf: { cacheEverything: true, cacheTtl: 0 } });
  }
  return answer;
};
const signin = createWorker(wasm, { envKeys: ["CLIENT_ID", "CLIENT_SECRET", "APP", "GITHUB"] });
// The sign-in reads and answers in one piece, and files from GitHub have to flow through.
export default { fetch: (request, env, context) => new URL(request.url).pathname.startsWith("/auth/git/") ? git(request, env) : signin.fetch(request, env, context) };
