import { forwardScript, forwardedSections } from "@/lib/fragment-forward";

export function FragmentForward({ landing }: { landing: string }) {
  if (Object.keys(forwardedSections(landing)).length === 0) return null;
  return <script dangerouslySetInnerHTML={{ __html: forwardScript(landing) }} />;
}
