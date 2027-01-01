// What the checks of the guide on components written in Blood share: its text, and its files put into a site.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const repo = join(import.meta.dirname, "..");
const guide = readFileSync(join(repo, "site/content/docs/guides/blood-components.md"), "utf8");

/** Every block of code in the guide that has a title, as [title, text]. */
export const blocks = [...guide.matchAll(/^( *)```\w+ title="([^"]+)"\n([^]*?)\n *```$/gm)].map(([, indent, title, text]) => [title, text.replaceAll(new RegExp(`^${indent}`, "gm"), "") + "\n"]);

export const inGuide = (title) => {
  const found = blocks.filter(([name]) => name === title);
  if (!found.length) throw new Error(`the guide has no ${title}`);
  return found.map(([, text]) => text).join("\n");
};

/** Run the command of the guide that copies the files, with this checkout in place of the download. */
export function copyFiles(site) {
  const work = mkdtempSync(join(tmpdir(), "blood-guide-"));
  const files = execFileSync("git", ["ls-files", "-co", "--exclude-standard", "site/blood"], { cwd: repo, encoding: "utf8" }).trim().split("\n");
  mkdirSync(join(work, "redpen-main"));
  execFileSync("cp", ["-R", "--parents", ...files, join(work, "redpen-main")], { cwd: repo });
  execFileSync("tar", ["-czf", "main.tar.gz", "redpen-main"], { cwd: work });
  const command = inGuide("terminal").replace(/https:\S+/, `file://${work}/main.tar.gz`);
  if (!command.includes("file://")) throw new Error("the guide has no command that downloads the files");
  execFileSync("bash", ["-euo", "pipefail", "-c", command], { cwd: site, stdio: ["ignore", "ignore", "pipe"] });
  rmSync(work, { recursive: true });
}
