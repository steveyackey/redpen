// The demo site in the pictures and the clip of the editor: a new site with the content of scripts/hero/demo.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
// Its site.yaml values, and the post to show.
export const DEMO = {
  config: { title: "Cold Path", description: "Notes on databases, caching, and running servers.", author: "Cold Path" },
  post: "the-slow-query",
};

/** Make the demo site in an empty folder. */
export function demo(redpen, site) {
  fs.rmSync(site, { recursive: true, force: true });
  execFileSync(redpen, ["new", site], { stdio: "ignore" });
  fs.rmSync(path.join(site, "content"), { recursive: true });
  fs.cpSync(path.join(here, "demo"), site, { recursive: true });
  fs.appendFileSync(path.join(site, "static/style.css"), fs.readFileSync(path.join(here, "demo/demo.css")));
  const config = path.join(site, "site.yaml");
  let text = fs.readFileSync(config, "utf8");
  for (const [key, value] of Object.entries(DEMO.config)) text = text.replace(new RegExp(`^${key}: .*$`, "m"), () => `${key}: ${JSON.stringify(value)}`);
  fs.writeFileSync(config, text);
}
