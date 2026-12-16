"use client";

import { useCallback, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";

const ProfileLook = dynamic(() => import("./ProfileLook"), {
  ssr: false,
  loading: () => <div aria-hidden className="h-full w-full motion-safe:animate-pulse" />,
});

export function ProfileCharacter({
  wearing,
  body,
  name,
  crumb,
  plain,
  beside,
}: {
  wearing: string[];
  body: unknown;
  name: string;
  crumb: ReactNode;
  plain: ReactNode;
  beside: ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  const fail = useCallback(() => setFailed(true), []);
  if (failed) return <>{plain}</>;
  return (
    <>
      {crumb}
      <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_2fr]">
        <div className="infobox-pic section-clothing h-72 w-full overflow-hidden sm:h-80 md:h-[26rem]">
          <ProfileLook wearing={wearing} body={body} name={name} onUnavailable={fail} />
        </div>
        <div className="flex min-w-0 flex-col gap-3">{beside}</div>
      </div>
    </>
  );
}
