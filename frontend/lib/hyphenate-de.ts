const SHY = "\u00ad";
const MIN_SIDE = 4;
const MIN_WORD = 9;
const VOWELS = "aeiouäöüyAEIOUÄÖÜY";

const PARTS = [
  "schwierig", "wasser", "schaft", "fische", "fisch", "stein", "kopf", "haus", "insel", "wolke", "kleid",
  "fahrt", "reise", "stern", "garten", "baum", "blume", "tisch", "stuhl", "lampe", "ofen", "bett", "schrank",
  "regal", "teppich", "spiegel", "kuchen", "suppe", "salat", "tier", "vogel", "käfer", "falter", "pilz", "beere",
  "wurzel", "blatt", "holz", "erz", "sammel", "fänger", "meister", "stufe", "preis", "daten", "rechner",
  "planet", "nachbar", "münze", "geschenk", "freund", "herstellung", "verkauf", "wachstum", "dauer", "küsten", "lebewesen",
  "gegenstand", "dekoration", "einrichtung", "navigation", "ansicht", "änderung", "tabelle", "belohnung",
  "geschichte", "vorliebe", "fortschritt", "bereich", "zeitraum", "schalter", "reihenfolge", "adresse", "status",
  "keit", "heit", "ung", "lich", "isch", "chen", "lein",
];

const UNBROKEN = /kleidungs?/g;

function joints(word: string): number[] {
  const lower = word.toLowerCase();
  const at = new Set<number>();
  for (const part of PARTS) {
    let from = lower.indexOf(part);
    while (from !== -1) {
      for (const cut of [from, from + part.length]) {
        if (cut >= MIN_SIDE && word.length - cut >= MIN_SIDE) at.add(cut);
      }
      from = lower.indexOf(part, from + 1);
    }
  }
  for (const match of lower.matchAll(UNBROKEN)) {
    const end = match.index + match[0].length;
    for (let cut = match.index + 1; cut < end; cut += 1) at.delete(cut);
    if (end >= MIN_SIDE && word.length - end >= MIN_SIDE) at.add(end);
  }
  return [...at].sort((a, b) => a - b);
}

function syllables(word: string): number[] {
  const at: number[] = [];
  for (let i = MIN_SIDE; i <= word.length - MIN_SIDE; i += 1) {
    const prev = word[i - 1];
    const here = word[i];
    const next = word[i + 1];
    if (VOWELS.includes(prev) && !VOWELS.includes(here) && next && VOWELS.includes(next)) at.push(i);
  }
  return at;
}

function apart(cuts: number[], length: number): number[] {
  const kept: number[] = [];
  for (const cut of cuts) {
    const last = kept.at(-1) ?? 0;
    if (cut - last >= MIN_SIDE && length - cut >= MIN_SIDE) kept.push(cut);
  }
  return kept;
}

export function hyphenateWord(word: string): string {
  if (word.length < MIN_WORD) return word;
  const found = joints(word);
  const cuts = apart(found.length > 0 ? found : syllables(word), word.length);
  let out = "";
  let from = 0;
  for (const cut of cuts) {
    out += word.slice(from, cut) + SHY;
    from = cut;
  }
  return out + word.slice(from);
}

export function hyphenateGerman(text: string): string {
  return text.replace(/\p{L}{9,}/gu, hyphenateWord);
}
