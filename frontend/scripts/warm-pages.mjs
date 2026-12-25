import { problems } from "./head-tags.mjs";

const base = process.argv[2]?.replace(/\/+$/, "");
if (!base) {
  console.error("usage: node scripts/warm-pages.mjs https://miracleparade.com");
  process.exit(2);
}

const SITE = "https://miracleparade.com";
const HEADERS = { "user-agent": "mp-warm" };
const SETTLED_AFTER_MS = 8 * 60_000;
const UNKNOWN_BUILD_WAIT_MS = 5 * 60_000;
const GAP_MS = 500;
const TIMEOUT_MS = 60_000;
const FAILURES_IN_A_ROW = 3;
const REFUSED = new Set([403, 429]);

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const fresh = (path) => `${path}?warm=${Date.now()}`;

async function get(path) {
  const started = performance.now();
  const response = await fetch(base + path, {
    headers: HEADERS,
    redirect: "manual",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const html = await response.text();
  return { status: response.status, headers: response.headers, html, took: Math.round(performance.now() - started) };
}

async function builtAt() {
  const { html } = await get(fresh("/"));
  const id = /\\"b\\":\\"([\w-]+)\\"/.exec(html)?.[1];
  if (!id) return null;
  const { status, headers } = await get(`/_next/static/${id}/_buildManifest.js`);
  const time = Date.parse(headers.get("last-modified") ?? "");
  return status === 200 && Number.isFinite(time) ? time : null;
}

async function waitForBuildToSettle() {
  const built = await builtAt();
  const left = built === null ? UNKNOWN_BUILD_WAIT_MS : built + SETTLED_AFTER_MS - Date.now();
  console.log(built === null ? "build time unknown" : `built ${new Date(built).toLocaleString()}`);
  if (left <= 0) return;
  console.log(`waiting ${Math.ceil(left / 1000)} s for the build's own copies to expire`);
  await pause(left);
}

async function sitemapPaths() {
  const { status, html } = await get(fresh("/sitemap.xml"));
  const urls = [...html.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => new URL(match[1]));
  if (status !== 200 || !html.includes("<urlset") || urls.length === 0) {
    throw new Error(`the sitemap answered ${status} with ${urls.length} addresses`);
  }
  if (urls.some((url) => url.origin !== SITE)) throw new Error("the sitemap lists another site");
  return urls.map((url) => url.pathname);
}

async function warm(path) {
  try {
    const page = await get(path);
    return { path, status: page.status, headers: page.headers, took: page.took, found: problems(path, page) };
  } catch (error) {
    return { path, status: 0, headers: new Headers(), took: TIMEOUT_MS, found: [`no answer: ${error.message}`] };
  }
}

await waitForBuildToSettle();
const paths = await sitemapPaths();
console.log(`${paths.length} pages to request`);

const started = performance.now();
const done = [];
let failures = 0;
for (const path of paths) {
  const began = performance.now();
  const result = await warm(path);
  done.push(result);
  if (result.found.length > 0) console.log(`PROBLEM ${path} | ${result.found.join(" | ")}`);
  failures = result.status === 0 || result.status >= 500 || REFUSED.has(result.status) ? failures + 1 : 0;
  if (failures === FAILURES_IN_A_ROW) break;
  if (done.length % 100 === 0) console.log(`${done.length} done`);
  await pause(Math.max(0, GAP_MS - (performance.now() - began)));
}

const tally = (values) =>
  Object.entries(Object.groupBy(values, (value) => value))
    .map(([value, all]) => `${value} ${all.length}`)
    .join(", ");
const slowest = done.toSorted((a, b) => b.took - a.took).slice(0, 5);
const wrong = done.filter((result) => result.found.length > 0);
const stopped = failures === FAILURES_IN_A_ROW;

console.log("");
if (stopped) console.log(`STOPPED after ${FAILURES_IN_A_ROW} failed answers in a row`);
console.log(`requested ${done.length} of ${paths.length} in ${Math.round((performance.now() - started) / 1000)} s`);
console.log(`status: ${tally(done.map((result) => result.status))}`);
console.log(`site cache: ${tally(done.map((result) => result.headers.get("x-nextjs-cache") ?? "none"))}`);
console.log(`edge cache: ${tally(done.map((result) => result.headers.get("cf-cache-status") ?? "none"))}`);
console.log(`slowest: ${slowest.map((result) => `${result.path} ${result.took} ms`).join(", ")}`);
console.log(`pages with a problem in the head: ${wrong.length}`);
for (const result of wrong) console.log(`  ${result.path}: ${result.found.join(", ")}`);
process.exit(stopped || wrong.length > 0 ? 1 : 0);
