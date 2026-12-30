export interface SectionMark {
  id: string;
  top: number;
  inBand: boolean;
  shown: boolean;
}

export function sectionInView(sections: SectionMark[], line: number): string | null {
  const near = sections.filter((section) => section.inBand);
  if (near.length > 0) return (near.filter((section) => section.top <= line).at(-1) ?? near[0]).id;
  return sections.filter((section) => section.shown && section.top <= line).at(-1)?.id ?? null;
}
