const IRREGULAR: Readonly<Record<string, string>> = {
  Bamboo: "Bamboo",
  Cactus: "Cacti",
  "Cactus Fruit": "Cactus Fruit",
  Mango: "Mangoes",
};
const HISSING = /(?:s|x|z|ch|sh)$/i;
const CONSONANT_Y = /[^aeiou]y$/i;
const PAIRED = /(?:[^s]s|glasses)$/i;
const UNCOUNTED: ReadonlySet<string> = new Set(["Dough", "Yarn", "Curio Cloth", "Kudos Jelly"]);

export function pluralOf(name: string): string {
  if (Object.hasOwn(IRREGULAR, name)) return IRREGULAR[name];
  if (CONSONANT_Y.test(name)) return `${name.slice(0, -1)}ies`;
  return HISSING.test(name) ? `${name}es` : `${name}s`;
}

export function isPlural(name: string): boolean {
  return PAIRED.test(name.trim());
}

export function counted(currency: string): string {
  return UNCOUNTED.has(currency) ? currency : pluralOf(currency);
}
