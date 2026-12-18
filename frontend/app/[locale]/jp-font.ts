import { Zen_Maru_Gothic } from "next/font/google";

export const jp = Zen_Maru_Gothic({
  variable: "--font-jp",
  weight: ["500", "700", "900"],
  subsets: ["latin"],
  preload: false,
  display: "swap",
});
