import type { Shop } from "@/types/game-data";
import { base, ref } from "./_helpers";

export const shops: Shop[] = [
  {
    ...base("shop", "corner-store", {
      name: "Corner Store",
      jpn: "かどのおみせ",
      description: "A little shop on the plaza corner with a bit of everything.",
    }),
    keeper: ref("neighbor", "mochi"),
    currencies: [ref("currency", "moon-coin")],
    stock: { table: "shops", prefix: "corner-" },
  },
  {
    ...base("shop", "fair-stall", {
      name: "Fair Stall",
      description: "A prize stall that opens when the seaside fair is in town.",
    }),
    currencies: [ref("currency", "tide-token"), ref("currency", "moon-coin")],
  },
];
