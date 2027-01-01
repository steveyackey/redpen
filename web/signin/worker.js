import { createWorker } from "./blood-worker.min.js";
import wasm from "./signin.wasm";
export default createWorker(wasm, { envKeys: ["CLIENT_ID", "CLIENT_SECRET", "APP", "GITHUB"] });
