import { textError, textLength, tidyText, type FriendCardError } from "./friend-card";

export const QUESTIONS_PATH = "/minicorner/questions";
export const QUESTION_TITLE_MAX = 100;
export const QUESTION_BODY_MAX = 1000;

export type QuestionError = FriendCardError | "title" | "titleLong" | "body" | "bodyLong";
export type QuestionField = "title" | "body";
export type TextCheck = { ok: true; text: string } | { ok: false; error: QuestionError };
export type QuestionCheck =
  | { ok: true; title: string; body: string }
  | { ok: false; field: QuestionField; error: QuestionError };

export function tidyBody(value: string): string {
  const lines = value
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => tidyText(line));
  const kept: string[] = [];
  for (const line of lines) {
    if (line || (kept.length > 0 && kept[kept.length - 1])) kept.push(line);
  }
  while (kept.length > 0 && !kept[kept.length - 1]) kept.pop();
  return kept.join("\n");
}

export function checkBody(value: string): TextCheck {
  const text = tidyBody(value);
  if (!text) return { ok: false, error: "body" };
  if (textLength(text) > QUESTION_BODY_MAX) return { ok: false, error: "bodyLong" };
  for (const line of text.split("\n")) {
    const wrong = textError(line, QUESTION_BODY_MAX, "noteLong");
    if (wrong) return { ok: false, error: wrong === "noteLong" ? "bodyLong" : wrong };
  }
  return { ok: true, text };
}

export function checkQuestion(title: string, body: string): QuestionCheck {
  const name = tidyText(title);
  if (!name) return { ok: false, field: "title", error: "title" };
  const wrong = textError(name, QUESTION_TITLE_MAX, "nameLong");
  if (wrong) return { ok: false, field: "title", error: wrong === "nameLong" ? "titleLong" : wrong };
  const details = checkBody(body);
  if (!details.ok) return { ok: false, field: "body", error: details.error };
  return { ok: true, title: name, body: details.text };
}

export function questionHref(id: string): string {
  return `${QUESTIONS_PATH}/${id}`;
}
