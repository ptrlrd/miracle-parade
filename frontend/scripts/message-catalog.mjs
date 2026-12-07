const BRANCHING = new Set(["plural", "select", "selectordinal"]);
const PLURAL_KEY = /^(?:zero|one|two|few|many|other|=\d+)$/;
const TAG = /^<(\/?)([A-Za-z][\w-]*)\s*(\/?)>/;

export function flatten(tree, prefix = "") {
  const out = {};
  for (const [key, value] of Object.entries(tree)) {
    if (typeof value === "string") out[`${prefix}${key}`] = value;
    else Object.assign(out, flatten(value, `${prefix}${key}.`));
  }
  return out;
}

export function messageShape(message) {
  const shape = { args: {}, branches: {}, tags: new Set(), errors: [] };
  const open = [];
  let at = 0;

  function fail(text) {
    shape.errors.push(text);
    at = message.length;
  }

  function until(stops) {
    const start = at;
    while (at < message.length && !stops.includes(message[at])) at += 1;
    return message.slice(start, at).trim();
  }

  function argument() {
    at += 1;
    const name = until(",}");
    if (!name || at >= message.length) return fail("unclosed {");
    if (message[at] === "}") {
      at += 1;
      shape.args[name] = "value";
      return;
    }
    at += 1;
    const type = until(",}");
    shape.args[name] = type;
    if (!BRANCHING.has(type)) {
      until("}");
      if (at >= message.length) return fail(`unclosed {${name}`);
      at += 1;
      return;
    }
    if (message[at] !== ",") return fail(`{${name}, ${type}} has no branches`);
    at += 1;
    const keys = (shape.branches[name] ??= new Set());
    for (;;) {
      const key = until("{}");
      if (at >= message.length) return fail(`unclosed {${name}, ${type}`);
      if (message[at] === "}") {
        at += 1;
        break;
      }
      if (!key) return fail(`{${name}, ${type}} has a branch with no name`);
      if (!key.startsWith("offset:")) keys.add(key);
      at += 1;
      text(true);
      if (message[at] !== "}") return fail(`unclosed branch ${key} of {${name}`);
      at += 1;
    }
    if (!keys.has("other")) shape.errors.push(`{${name}, ${type}} has no "other" branch`);
    if (type !== "select") {
      for (const key of keys) {
        if (!PLURAL_KEY.test(key)) shape.errors.push(`{${name}, ${type}} has a bad branch "${key}"`);
      }
    }
  }

  function text(nested) {
    const depth = open.length;
    while (at < message.length) {
      const char = message[at];
      if (char === "'" && "{}<".includes(message[at + 1] ?? " ")) {
        const end = message.indexOf("'", at + 2);
        at = end < 0 ? message.length : end + 1;
      } else if (char === "{") {
        argument();
      } else if (char === "}") {
        if (!nested) return fail("unexpected }");
        break;
      } else if (char === "<" && TAG.test(message.slice(at))) {
        const [whole, closing, name, selfClosing] = TAG.exec(message.slice(at));
        shape.tags.add(name);
        if (closing) {
          if (open.length <= depth || open.pop() !== name) return fail(`unexpected </${name}>`);
        } else if (!selfClosing) {
          open.push(name);
        }
        at += whole.length;
      } else {
        at += 1;
      }
    }
    if (open.length > depth && shape.errors.length === 0) fail(`unclosed <${open.at(-1)}>`);
  }

  text(false);
  return shape;
}

const sorted = (values) => [...values].sort().join(", ");

export function messageProblems(english, translated) {
  if (typeof translated !== "string" || !translated.trim()) return ["empty text"];
  const want = messageShape(english);
  const got = messageShape(translated);
  const problems = [...got.errors];
  const plainCount = (name) => want.args[name] === "plural" && got.args[name] === "value";
  const wantArgs = Object.entries(want.args).map(
    ([name, type]) => `{${name}: ${plainCount(name) ? "value" : type}}`,
  );
  const gotArgs = Object.entries(got.args).map(([name, type]) => `{${name}: ${type}}`);
  if (sorted(wantArgs) !== sorted(gotArgs)) {
    problems.push(`placeholders differ: English has ${sorted(wantArgs) || "none"}, this has ${sorted(gotArgs) || "none"}`);
  }
  if (sorted(want.tags) !== sorted(got.tags)) {
    problems.push(`tags differ: English has ${sorted(want.tags) || "none"}, this has ${sorted(got.tags) || "none"}`);
  }
  for (const [name, keys] of Object.entries(want.branches)) {
    if (want.args[name] !== "select" || got.args[name] !== "select") continue;
    if (sorted(keys) !== sorted(got.branches[name] ?? [])) {
      problems.push(`{${name}, select} must keep the branches ${sorted(keys)}`);
    }
  }
  return problems;
}

export function catalogProblems(english, catalog) {
  const source = flatten(english);
  const problems = [];
  for (const [key, value] of Object.entries(flatten(catalog))) {
    if (!(key in source)) problems.push(`${key}: English has no such key`);
    else for (const problem of messageProblems(source[key], value)) problems.push(`${key}: ${problem}`);
  }
  return problems;
}

export function missingEntries(english, catalog) {
  const have = flatten(catalog);
  return Object.fromEntries(Object.entries(flatten(english)).filter(([key]) => !(key in have)));
}

function inEnglishOrder(english, texts, prefix = "") {
  const out = {};
  for (const [key, value] of Object.entries(english)) {
    const path = `${prefix}${key}`;
    if (typeof value === "string") {
      if (path in texts) out[key] = texts[path];
    } else {
      const child = inEnglishOrder(value, texts, `${path}.`);
      if (Object.keys(child).length > 0) out[key] = child;
    }
  }
  return out;
}

export function mergeTranslated(english, catalog, translated, { replace = false } = {}) {
  const source = flatten(english);
  const texts = flatten(catalog);
  const report = { added: [], replaced: [], kept: [], refused: [] };
  for (const [key, value] of Object.entries(translated)) {
    if (!(key in source)) {
      report.refused.push(`${key}: English has no such key`);
      continue;
    }
    const problems = messageProblems(source[key], value);
    if (problems.length > 0) {
      report.refused.push(`${key}: ${problems.join("; ")}`);
    } else if (!(key in texts)) {
      texts[key] = value;
      report.added.push(key);
    } else if (replace && texts[key] !== value) {
      texts[key] = value;
      report.replaced.push(key);
    } else {
      report.kept.push(key);
    }
  }
  return { catalog: inEnglishOrder(english, texts), report };
}
