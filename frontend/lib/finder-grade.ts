export type FinderGrade = 2 | 3;

const GRADE_SUFFIX = /#([23])$/;
const GRADE_WORD = /\(\s*(rare|stellar)\s*\)/i;
const GRADE_BY_WORD = { rare: 2, stellar: 3 } as const;
const TRAILING_NOTE = /\s*[(\uFF08][^()\uFF08\uFF09]*[)\uFF09]\s*$/;

export function gradeOfGroups(groups: readonly string[] | undefined): FinderGrade | undefined {
  let best: FinderGrade | undefined;
  for (const group of groups ?? []) {
    const found = GRADE_SUFFIX.exec(group);
    if (found && (best === undefined || Number(found[1]) > best)) best = Number(found[1]) as FinderGrade;
  }
  return best;
}

export function gradeOfName(name: string): FinderGrade | undefined {
  const word = GRADE_WORD.exec(name)?.[1].toLowerCase() as keyof typeof GRADE_BY_WORD | undefined;
  return word ? GRADE_BY_WORD[word] : undefined;
}

export function gradeOfNeed(need: { options: readonly string[]; accepts?: readonly string[] }): FinderGrade | undefined {
  const fromClasses = gradeOfGroups(need.accepts);
  if (fromClasses) return fromClasses;
  for (const option of need.options) {
    const named = gradeOfName(option);
    if (named) return named;
  }
  return undefined;
}

export function withoutGradeNote(name: string): string {
  return name.replace(TRAILING_NOTE, "").trim() || name;
}
