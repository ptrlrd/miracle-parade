import type { Crop } from "@/types/game-data";
import { base, corrected, known, unknown } from "./_helpers";

export const crops: Crop[] = [
  {
    ...base("crop", "sugar-turnip", {
      name: "Sugar Turnip",
      jpn: "さとうカブ",
      description: "A round, sweet turnip. Quick to grow and a good first crop.",
    }),
    seasons: ["spring"],
    growthDays: known(3),
    regrows: known(false),
    seedPrice: known(20),
    sellPrice: known(55),
  },
  {
    ...base("crop", "star-carrot", {
      name: "Star Carrot",
      description: "Slice it and every piece is a tiny star. Crunchy and bright.",
    }),
    seasons: ["spring", "autumn"],
    growthDays: known(4),
    regrows: known(false),
    seedPrice: known(30),
    sellPrice: known(75),
  },
  {
    ...base("crop", "moon-melon", {
      name: "Moon Melon",
      jpn: "つきメロン",
      description: "A pale melon that ripens only under clear night skies.",
    }),
    seasons: ["summer"],
    growthDays: corrected(8, 7),
    regrows: known(false),
    seedPrice: known(90),
    sellPrice: known(320),
  },
  {
    ...base("crop", "puff-wheat", {
      name: "Puff Wheat",
      description: "Soft, airy grain used in most baking recipes.",
    }),
    seasons: ["summer", "autumn"],
    growthDays: known(5),
    regrows: known(false),
    seedPrice: known(15),
    sellPrice: known(40),
  },
  {
    ...base("crop", "bramble-berry", {
      name: "Bramble Berry",
      description: "A tangle of deep purple berries. Keeps producing after the first harvest.",
    }),
    seasons: ["summer"],
    growthDays: known(6),
    regrows: known(true),
    seedPrice: known(60),
    sellPrice: known(45),
  },
  {
    ...base("crop", "sun-pumpkin", {
      name: "Sun Pumpkin",
      description: "A big golden pumpkin that seems to glow at dusk.",
    }),
    seasons: ["autumn"],
    growthDays: known(9),
    regrows: known(false),
    seedPrice: known(110),
    sellPrice: known(400),
  },
  {
    ...base("crop", "frost-radish", {
      name: "Frost Radish",
      description: "Grows under snow. Crisp, peppery and ice-cold to the touch.",
      patch: "0.2",
    }),
    seasons: ["winter"],
    growthDays: known(5),
    regrows: known(false),
    seedPrice: unknown(),
    sellPrice: known(130),
  },
  {
    ...base("crop", "honey-corn", {
      name: "Honey Corn",
      description: "Sweet corn with amber kernels. Regrows through the warm months.",
      patch: "0.2",
    }),
    seasons: ["summer", "autumn"],
    growthDays: known(7),
    regrows: known(true),
    seedPrice: known(75),
    sellPrice: unknown(),
  },
];
