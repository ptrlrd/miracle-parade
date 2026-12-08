import type { Banner } from "@/types/game-data";
import { base, ref } from "./_helpers";

export const banners: Banner[] = [
  {
    ...base("banner", "lantern-tide", {
      name: "Lantern Tide",
      jpn: "ランタンのしお",
      description: "A seaside pool of lanterns and breezy summer outfits.",
    }),
    currencies: [ref("currency", "tide-token")],
    tables: [
      { table: "starsea-call-pools", section: "pool-lantern-tide" },
      { table: "starsea-call-pools", section: "exchange-lantern-tide" },
    ],
    featured: [ref("furniture", "seaside-lantern"), ref("clothing", "moonbeam-cap")],
    status: "current",
  },
  {
    ...base("banner", "quiet-harbor", {
      name: "Quiet Harbor",
      description: "The standing pool that never leaves the harbor.",
    }),
    currencies: [ref("currency", "moon-coin")],
    tables: [],
    featured: [ref("furniture", "stargazer-telescope")],
    status: "permanent",
  },
];
