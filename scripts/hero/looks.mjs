// Makes the pictures of the four looks on the home page: one demo site, built with the settings that
// site/content/pages/index.md shows beside each picture, on a desktop and on a phone.
// Usage: scripts/hero/looks.sh (sets up the tools; see that file)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { freePort, openBrowser, sleep, workspace } from "../browser.mjs";

const repo = path.resolve(import.meta.dirname, "../..");
const [redpen, out] = process.argv.slice(2);
const page = fs.readFileSync(path.join(repo, "site/content/pages/index.md"), "utf8");
const looks = [...page.matchAll(/look picture="(\w+)"[\s\S]*?```yaml[^\n]*\n([\s\S]*?)```/g)].map((m) => [m[1], m[2]]);
if (!looks.length) throw new Error("No looks in site/content/pages/index.md");

const space = workspace("looks", 10);
try {
  const { send } = await openBrowser(space);
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] });
  await send("Emulation.setScrollbarsHidden", { hidden: true });
  const shoot = async (url, file, width, height, scale) => {
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile: false });
    await send("Page.navigate", { url });
    await sleep(900);
    const { data } = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(file, Buffer.from(data, "base64"));
  };
  for (const [name, theme] of looks) {
    const site = path.join(space.work, name), port = await freePort();
    execFileSync(redpen, ["new", site], { stdio: "ignore" });
    const config = path.join(site, "site.yaml");
    fs.writeFileSync(config, fs.readFileSync(config, "utf8").replace(/^theme:[\s\S]*$/m, "").replace(/^title:.*/m, "title: Lantern").replace("page_script: false", "page_script: true")
      + `\n${theme}\nlinks:\n  - {title: GitHub, url: "https://example.com/", icon: github}\n`);
    fs.copyFileSync(path.join(import.meta.dirname, "looks/index.md"), path.join(site, "content/pages/index.md"));
    space.start(redpen, ["serve", site, "-p", String(port)]);
    for (let i = 0; i < 100 && !await fetch(`http://127.0.0.1:${port}/`).catch(() => null); i++) await sleep(50);
    const files = [path.join(space.work, name + "-wide.png"), path.join(space.work, name + "-phone.png")];
    await shoot(`http://127.0.0.1:${port}/`, files[0], 1280, 842, 2);
    await shoot(`http://127.0.0.1:${port}/`, files[1], 390, 800, 2);
    const [wide, phone] = files.map((file) => `data:image/png;base64,${fs.readFileSync(file).toString("base64")}`);
    const both = path.join(space.work, name + ".html");
    fs.writeFileSync(both, `<style>body{margin:0}img{position:absolute;box-sizing:border-box;border:1px solid #34343b}</style>
      <img src="${wide}" style="left:0;top:0;width:1420px;border-radius:20px"><img src="${phone}" style="right:0;bottom:0;width:340px;border-radius:40px;border-width:6px;box-shadow:0 20px 60px #0009">`);
    await send("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });
    await shoot("file://" + both, path.join(out, name + ".png"), 1600, 1000, 1);
    await send("Emulation.setDefaultBackgroundColorOverride", {});
    console.log(name);
  }
} catch (error) {
  console.error(error);
  await space.finish(1);
}
// The pictures are what counts: a browser that is slow to close is no failure.
await space.finish(0).catch(() => process.exit(0));
