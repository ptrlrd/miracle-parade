import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const output = resolve(process.argv[2] ?? resolve(root, "../backend/seed/fixtures.json"));

const BASE_KEYS = new Set([
  "id",
  "gameId",
  "slug",
  "kind",
  "catalogNo",
  "name",
  "description",
  "icon",
  "visibility",
  "addedInPatch",
  "notes",
]);

function isField(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    "value" in value &&
    Object.keys(value).every((key) => ["value", "game", "override"].includes(key))
  );
}

function toImportRow(entity) {
  const game = {};
  const override = {};
  for (const [key, value] of Object.entries(entity)) {
    if (BASE_KEYS.has(key) || value === undefined) continue;
    if (isField(value)) {
      if (value.game !== undefined) game[key] = value.game;
      if (value.override !== undefined) override[key] = value.override;
    } else {
      game[key] = value;
    }
  }
  return {
    key: entity.id,
    ...(entity.gameId ? { gameId: entity.gameId } : {}),
    kind: entity.kind,
    visibility: entity.visibility,
    slug: entity.slug,
    catalogNo: entity.catalogNo,
    name: entity.name,
    description: entity.description,
    ...(entity.notes ? { notes: entity.notes } : {}),
    ...(entity.icon ? { icon: entity.icon } : {}),
    ...(entity.addedInPatch ? { addedInPatch: entity.addedInPatch } : {}),
    game,
    ...(Object.keys(override).length > 0 ? { override } : {}),
  };
}

const server = await createServer({
  root,
  configFile: false,
  logLevel: "error",
  appType: "custom",
  resolve: { alias: { "@": root } },
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
});

try {
  const { ALL_ENTITIES, updates } = await server.ssrLoadModule("/fixtures/index.ts");
  const data = {
    format: 1,
    entities: ALL_ENTITIES.map(toImportRow),
    updates: updates.map((update) => ({
      key: update.id,
      date: update.date,
      patch: update.patch,
      entity: update.entity.id,
      change: update.change,
      summary: update.summary,
    })),
  };
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, `${JSON.stringify(data, null, 2)}\n`, "utf8");
  console.log(`Wrote ${data.entities.length} entities and ${data.updates.length} updates to ${output}`);
} finally {
  await server.close();
}
