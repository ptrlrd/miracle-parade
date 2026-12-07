export type MessageTree = { [key: string]: string | MessageTree };

export interface MessageShape {
  args: Record<string, string>;
  branches: Record<string, Set<string>>;
  tags: Set<string>;
  errors: string[];
}

export interface MergeReport {
  added: string[];
  replaced: string[];
  kept: string[];
  refused: string[];
}

export function flatten(tree: MessageTree, prefix?: string): Record<string, string>;
export function messageShape(message: string): MessageShape;
export function messageProblems(english: string, translated: unknown): string[];
export function catalogProblems(english: MessageTree, catalog: MessageTree): string[];
export function missingEntries(english: MessageTree, catalog: MessageTree): Record<string, string>;
export function mergeTranslated(
  english: MessageTree,
  catalog: MessageTree,
  translated: Record<string, unknown>,
  options?: { replace?: boolean },
): { catalog: MessageTree; report: MergeReport };
