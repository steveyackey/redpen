// Copies of images for phones in headless Chrome: which file a phone, a tablet, and a desktop load, and that the page looks the same.
// Usage: node scripts/check-phone-images.mjs path/to/redpen   (CHROME=path/to/chrome for another browser)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { openBrowser, workspace } from "./browser.mjs";

const redpen = path.resolve(process.argv[2] ?? "");
const { work, start, finish } = workspace("phone-images", 2);
const failures = [];
const expect = (what, got, wanted) => { const ok = JSON.stringify(got) === JSON.stringify(wanted); console.log(`${ok ? "ok" : "FAILED"}: ${what}${ok ? "" : `: got ${JSON.stringify(got)}, wanted ${JSON.stringify(wanted)}`}`); if (!ok) failures.push(what); };

try {
  const { send, run } = await openBrowser({ work, start });
  const site = path.join(work, "site");
  execFileSync(redpen, ["new", site], { stdio: "ignore" });
  // A picture like a photo, drawn by the browser: soft colors with a little noise.
  const draw = (type, width, height) => run(`const c = document.createElement("canvas"); c.width = ${width}; c.height = ${height}; const x = c.getContext("2d"), d = x.createImageData(${width}, ${height});
    for (let i = 0; i < d.data.length; i += 4) { const a = (i / 4) % ${width}, b = i / 4 / ${width}; d.data.set([90 + 90 * Math.sin(a / 90) + Math.random() * 9, 110 + 80 * Math.sin(b / 70) + Math.random() * 9, 128 + 60 * Math.sin((a + b) / 130) + Math.random() * 9, 255], i); }
    x.putImageData(d, 0, 0); return c.toDataURL(${JSON.stringify(type)}, .9).split(",")[1]`);
  const save = async (name, ...size) => fs.writeFileSync(path.join(site, "static", name), Buffer.from(await draw(...size), "base64"));
  await save("photo.jpg", "image/jpeg", 1600, 900);
  await save("offered.png", "image/png", 1600, 900);
  await save("offered.webp", "image/webp", 1600, 900);
  await save("wide.jpg", "image/jpeg", 2000, 200);
  await save("narrow.jpg", "image/jpeg", 800, 450);
  // As an owner's own, this one is larger than the copies, so that they are worth it.
  fs.writeFileSync(path.join(site, "static/offered.webp"), Buffer.from(await run(`const i = new Image(); i.src = "data:image/png;base64,${fs.readFileSync(path.join(site, "static/offered.png")).toString("base64")}"; await i.decode(); const c = document.createElement("canvas"); c.width = 1600; c.height = 900; c.getContext("2d").drawImage(i, 0, 0); return c.toDataURL("image/webp", 1).split(",")[1]`), "base64"));
  fs.writeFileSync(path.join(site, "content/pages/pic.md"), '---\ntitle: Pic\nraw_html: true\n---\n\n![Photo](/photo.jpg)\n\n![Offered](/offered.png)\n\n![Narrow](/narrow.jpg)\n\n{{< figure src="/photo.jpg?small" alt="Small" width="300" loading="eager" >}}\n\n<div style="overflow-x:auto"><img class="own" style="max-width:none" src="/wide.jpg" alt="Own"></div>\n');
  const yaml = fs.readFileSync(path.join(site, "site.yaml"), "utf8");
  execFileSync(redpen, ["build", site, "-o", path.join(work, "with")], { stdio: "ignore" });
  fs.writeFileSync(path.join(site, "site.yaml"), yaml + "\nphone_images: false\n");
  execFileSync(redpen, ["build", site, "-o", path.join(work, "without")], { stdio: "ignore" });

  const asked = [];
  const types = { html: "text/html", css: "text/css", jpg: "image/jpeg", png: "image/png", webp: "image/webp", svg: "image/svg+xml" };
  const server = http.createServer((request, response) => {
    const at = decodeURI(request.url.split("?")[0]);
    const file = path.join(work, at.endsWith("/") ? at + "index.html" : at);
    if (/\.(jpg|png|webp)$/.test(at)) asked.push(path.basename(at).replace(/\.[0-9a-f]{10}\./, "."));
    // The pages load from the top of a site, which is a folder here.
    const from = fs.existsSync(file) ? file : path.join(work, /\/without\//.test(request.headers.referer ?? "") ? "without" : "with", at);
    if (!fs.existsSync(from)) { response.writeHead(404); return response.end(); }
    response.writeHead(200, { "content-type": types[from.split(".").pop()] ?? "application/octet-stream", "cache-control": "no-store" });
    response.end(fs.readFileSync(from));
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  await send("Network.enable");
  await send("Network.setCacheDisabled", { cacheDisabled: true });

  /** What a screen loads from a build, and where the images are on the page. */
  const look = async (build, width, scale) => {
    await send("Emulation.setDeviceMetricsOverride", { width, height: 3000, deviceScaleFactor: scale, mobile: width < 700 });
    asked.length = 0;
    await send("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/${build}/pic/` });
    const boxes = await (async () => {
      for (let i = 0; i < 60; i++) {
        const found = await run(`if (!location.pathname.startsWith("/${build}/") || document.readyState !== "complete") return null; const all = [...document.querySelectorAll("main img")]; return all.length === 5 && all.every((i) => i.complete && i.naturalWidth) ? all.map((i) => { const r = i.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map((n) => Math.round(n)).join() }) : null`);
        if (found) return found;
        await new Promise((done) => setTimeout(done, 50));
      }
      throw new Error("the images did not load");
    })();
    return { boxes, files: [...new Set(asked)].sort() };
  };
  const full = ["narrow.jpg", "offered.webp", "photo.jpg", "wide.jpg"];
  const copies = (size) => ["narrow.jpg", `offered-${size}.jpg`, `photo-${size}.jpg`, "wide.jpg"];
  for (const [what, width, scale, files] of [
    ["a phone with two pixels per point", 375, 2, copies(828)], ["the phone that Lighthouse measures with", 412, 1.75, copies(828)],
    ["a phone with three", 393, 3, copies(1320)], ["an Android phone", 412, 2.625, copies(1320)], ["the widest phone", 440, 3, copies(1320)],
    ["a tablet", 768, 2, full], ["a laptop", 1280, 1, full], ["a sharp laptop", 1440, 2, full],
  ]) {
    const now = await look("with", width, scale), before = await look("without", width, scale);
    expect(`${what} loads the right files`, now.files, files);
    // Whole pixels make the shape of a copy a little different: less than a pixel on the page.
    const moved = Math.max(...now.boxes.flatMap((box, i) => box.split(",").map((n, k) => Math.abs(n - before.boxes[i].split(",")[k]))));
    expect(`${what} shows them where they were`, moved <= 1, true);
    expect(`without copies, ${what} loads the originals`, before.files, full);
  }
  server.close();
} catch (error) {
  console.error(error);
  failures.push("an error");
}
console.log(failures.length ? `${failures.length} failed` : "phone images: ok");
await finish(failures.length ? 1 : 0);
