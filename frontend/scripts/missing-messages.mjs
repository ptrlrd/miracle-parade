import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { flatten, mergeTranslated, missingEntries } from "./message-catalog.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = "eng";

const USAGE = `Usage:
  node scripts/missing-messages.mjs
      how many English keys each locale still lacks
  node scripts/missing-messages.mjs <locale> [--out <file>]
      the English text of every key the locale lacks, as { "dotted.key": "English text" }
  node scripts/missing-messages.mjs <locale> --merge <file> [--replace]
      merge { "dotted.key": "translated text" } into messages/<locale>.json in English key order;
      entries whose placeholders or tags differ from English are refused, and keys the locale
      already has are kept unless --replace is given`;

function locales() {
  const listed = /LOCALES = \[([^\]]*)\]/.exec(readFileSync(resolve(root, "i18n/locales.ts"), "utf8"));
  return [...(listed?.[1] ?? "").matchAll(/"([a-z]{3})"/g)].map((match) => match[1]);
}

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function catalogPath(locale) {
  return resolve(root, "messages", `${locale}.json`);
}

function catalogOf(locale) {
  return existsSync(catalogPath(locale)) ? readJson(catalogPath(locale)) : {};
}

function option(args, name) {
  const at = args.indexOf(name);
  if (at < 0) return undefined;
  const value = args[at + 1];
  if (!value || value.startsWith("--")) fail(`${name} needs a file path`);
  return value;
}

function fail(text) {
  console.error(text);
  process.exit(2);
}

function summary(english) {
  const total = Object.keys(flatten(english)).length;
  for (const locale of locales().filter((code) => code !== SOURCE)) {
    const missing = Object.keys(missingEntries(english, catalogOf(locale))).length;
    console.log(`${locale}  ${String(missing).padStart(5)} of ${total} keys fall back to English`);
  }
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) return console.log(USAGE);
  const english = readJson(catalogPath(SOURCE));
  const locale = args[0];
  if (!locale) return summary(english);
  if (locale === SOURCE || !locales().includes(locale)) {
    fail(`Unknown locale "${locale}". Expected one of: ${locales().filter((code) => code !== SOURCE).join(", ")}`);
  }
  const mergeFrom = option(args, "--merge");
  if (!mergeFrom) {
    const text = `${JSON.stringify(missingEntries(english, catalogOf(locale)), null, 2)}\n`;
    const out = option(args, "--out");
    if (out) writeFileSync(resolve(out), text);
    else process.stdout.write(text);
    return;
  }
  const translated = readJson(resolve(mergeFrom));
  if (typeof translated !== "object" || translated === null || Array.isArray(translated)) {
    fail(`${mergeFrom} must hold one flat object of dotted key -> text`);
  }
  const { catalog, report } = mergeTranslated(english, catalogOf(locale), translated, {
    replace: args.includes("--replace"),
  });
  writeFileSync(catalogPath(locale), `${JSON.stringify(catalog, null, 2)}\n`);
  console.log(
    `${locale}: added ${report.added.length}, replaced ${report.replaced.length}, kept ${report.kept.length}, refused ${report.refused.length}`,
  );
  for (const line of report.refused) console.error(`refused ${line}`);
  const left = Object.keys(missingEntries(english, catalog)).length;
  console.log(`${locale}: ${left} keys still fall back to English`);
  if (report.refused.length > 0) process.exitCode = 1;
}

main();
