import { createWorker } from "./blood-worker.min.js";
import { git } from "./git.js";
import wasm from "./signin.wasm";
const signin = createWorker(wasm, { envKeys: ["CLIENT_ID", "CLIENT_SECRET", "APP", "GITHUB"] });
// The sign-in reads and answers in one piece, and files from GitHub have to flow through.
export default { fetch: (request, env, context) => new URL(request.url).pathname.startsWith("/auth/git/") ? git(request, env) : signin.fetch(request, env, context) };
