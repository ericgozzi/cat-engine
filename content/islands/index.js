// The starter pack's islands: one, the park, to start from (a project's own islands go in its own folder, set in
// engine.config.json content.islands; this app's are in scenes/islands/). Each island is a .json file of plain data:
// its ground, its things, its locals, the cast's steps, what moves. ＋ New island in the island workshop adds one
// here (an import + a line in the list). Show one with createIslandView(el, { islands: ISLANDS }).show(id, kinds).
// Guide: engine/README.md

import park from "./park.json" with { type: "json" };
import cafe from "./cafe.json" with { type: "json" };

// in the order the workshop lists them
export const ISLAND_LIST = [
  park,
  cafe,
];
export const ISLANDS = Object.fromEntries(ISLAND_LIST.map((x) => [x.id, x]));
