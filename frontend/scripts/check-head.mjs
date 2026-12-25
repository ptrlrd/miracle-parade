import { problems, ROBOTS } from "./head-tags.mjs";

const [base, ...only] = process.argv.slice(2);
if (!base) {
  console.error("usage: node scripts/check-head.mjs http://127.0.0.1:3000 [path ...]");
  process.exit(2);
}

const AGENTS = {
  browser:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36",
  googlebot:
    "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
};

const PAGES = {
  browser: [
    "/furniture/simple-brazier-stand",
    "/gallery/baobab-tree",
    "/gallery/lilac-crown-garlic",
    "/guides/home-rating",
    "/recipes/mount-veggie-mash",
    "/recipes/miracle-feast-mega-skewer",
    "/neighbors/isaki",
    "/currencies/curio-cloth",
    "/furniture",
    "/recipes",
    "/redeemable-codes",
    "/images",
    "/fra/recipes/mount-veggie-mash",
  ],
  googlebot: [
    "/furniture/spring-bloom-round-chair",
    "/gallery/red-hind",
    "/furniture/baridi-woven-round-table",
    "/gallery/honeyhaze-crown-garlic",
    "/guides/star-anchors",
    "/recipes/miracle-feast-stew",
    "/neighbors/fella",
    "/islets/treelodge-islet",
    "/guides",
    "/islets",
    "/gallery",
    "/shops",
    "/developers/icons",
    "/jpn/redeemable-codes",
  ],
};

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function read(path, agent) {
  const started = performance.now();
  const response = await fetch(base + path, { headers: { "user-agent": AGENTS[agent] }, redirect: "manual" });
  const wait = Math.round(performance.now() - started);
  const html = await response.text();
  return { status: response.status, headers: response.headers, html, wait };
}

let failed = 0;
for (const agent of Object.keys(AGENTS)) {
  for (const path of only.length > 0 ? only : PAGES[agent]) {
    const first = await read(path, agent);
    await pause(1500);
    const second = await read(path, agent);
    const found = [...problems(path, first), ...problems(path, second).map((text) => `second request, ${text}`)];
    const cache = (response) => response.headers.get("x-nextjs-cache") ?? "none";
    if (cache(second) !== "HIT") found.push(`second request not cached (${cache(second)})`);
    const robots = first.html.match(ROBOTS)?.[0];
    if (found.length > 0) failed += 1;
    console.log(
      [
        found.length > 0 ? "FAIL" : "ok",
        agent,
        path,
        `cache ${cache(first)} then ${cache(second)}`,
        first.headers.get("cache-control"),
        `${first.wait} ms then ${second.wait} ms`,
        robots ? robots.slice(6) : "no robots tag",
        ...found,
      ].join(" | "),
    );
  }
}
console.log(failed === 0 ? "every page passed" : `${failed} pages failed`);
process.exit(failed === 0 ? 0 : 1);
