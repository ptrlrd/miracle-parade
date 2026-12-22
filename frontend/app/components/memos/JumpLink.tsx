"use client";

import type { ReactNode } from "react";
import { jumpTo } from "./memo-jump";

export function JumpLink({
  targets,
  className,
  onJump,
  children,
}: {
  targets: string[];
  className?: string;
  onJump?: () => void;
  children: ReactNode;
}) {
  return (
    <a
      href={`#${targets[0]}`}
      className={className}
      onClick={(event) => {
        event.preventDefault();
        if (onJump) onJump();
        else jumpTo(targets);
      }}
    >
      {children}
    </a>
  );
}
