"use client";

import dynamic from "next/dynamic";

const JapaneseFont = dynamic(() => import("./JapaneseFont"), { ssr: false });

export default function JapaneseFontLoader() {
  return <JapaneseFont />;
}
