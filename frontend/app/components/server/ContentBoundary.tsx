import { Suspense, type ReactNode } from "react";

export function ContentBoundary({
  inline,
  fallback,
  children,
}: {
  inline: boolean;
  fallback: ReactNode;
  children: ReactNode;
}) {
  if (inline) return children;
  return <Suspense fallback={fallback}>{children}</Suspense>;
}
