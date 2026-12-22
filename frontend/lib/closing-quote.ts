const WORD_JOINER = "\u2060";
const CLOSING = /[\s\u00a0]*([\u201c\u201d\u2019\u00bb\u203a"'])$/u;

export function keepClosingQuote(text: string): string {
  return text.replace(CLOSING, `${WORD_JOINER}$1`);
}
