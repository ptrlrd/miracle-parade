import { describe, expect, it } from "vitest";
import { hyphenateGerman, hyphenateWord } from "./hyphenate-de";

const SHY = "\u00ad";

const NAMES = [
  "Fangschwierigkeit", "Inoffizielles", "Entwicklungsvorschau", "Beispieldaten", "Marktzeitraum",
  "Heimatplaneten", "Registrierung", "Planetendaten", "Lieblingsnachbarn", "Sammelfortschritt",
  "Kleidungsstück", "Inneneinrichtung", "Alltagsdekoration", "Salzwasserfische", "Küstenlebewesen",
  "Herstellungsrechner", "Feldfruchtpreise", "Freundschaftsbelohnungen", "Nachbargeschichten", "Wachstumsdauer",
  "Geschenkvorlieben", "Standardreihenfolge",
];

describe("hyphenateWord", () => {
  it("breaks Fangschwierigkeit at the compound joints", () => {
    expect(hyphenateWord("Fangschwierigkeit")).toBe(`Fang${SHY}schwierig${SHY}keit`);
  });

  it("never cuts inside a longer word it knows", () => {
    expect(hyphenateWord("Nachbarkleidungsmünze")).toBe(`Nachbar${SHY}kleidungs${SHY}münze`);
  });

  it("keeps every piece at least four letters and loses no letter", () => {
    for (const name of NAMES) {
      const out = hyphenateWord(name);
      expect(out.replaceAll(SHY, "")).toBe(name);
      for (const piece of out.split(SHY)) expect(piece.length).toBeGreaterThanOrEqual(4);
    }
  });

  it("leaves short words alone", () => {
    expect(hyphenateWord("Haus")).toBe("Haus");
    expect(hyphenateWord("Gartenbau")).toBe("Gartenbau");
  });

  it("breaks most long names at least once", () => {
    const broken = NAMES.filter((name) => hyphenateWord(name).includes(SHY));
    expect(broken.length).toBeGreaterThanOrEqual(18);
  });
});

describe("hyphenateGerman", () => {
  it("only touches long words and keeps punctuation", () => {
    const out = hyphenateGerman("„Cotton Clouds\u201c Fangschwierigkeit");
    expect(out.startsWith("„Cotton Clouds\u201c ")).toBe(true);
    expect(out).toContain(SHY);
  });
});
