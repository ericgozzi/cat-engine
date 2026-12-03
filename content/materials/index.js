// The materials: what things are made of (oak, linen, brass, bathroom tiles…), one .json file each. A part, a room's
// floor, the walls or an island's ground made of one says so by its id ("material": "@oak"): change oak and everything
// made of it changes. Made and changed in the scene editor (npm run editor → 🎨 Materials); ＋ New material adds one
// here. Guide: README.md

import oak from "./oak.json" with { type: "json" };
import walnut from "./walnut.json" with { type: "json" };
import woodFloor from "./woodFloor.json" with { type: "json" };
import paintedWood from "./paintedWood.json" with { type: "json" };
import plaster from "./plaster.json" with { type: "json" };
import linen from "./linen.json" with { type: "json" };
import wool from "./wool.json" with { type: "json" };
import gingham from "./gingham.json" with { type: "json" };
import deckchair from "./deckchair.json" with { type: "json" };
import polkaDots from "./polkaDots.json" with { type: "json" };
import leather from "./leather.json" with { type: "json" };
import brass from "./brass.json" with { type: "json" };
import steel from "./steel.json" with { type: "json" };
import chrome from "./chrome.json" with { type: "json" };
import bathroomTiles from "./bathroomTiles.json" with { type: "json" };
import terrazzo from "./terrazzo.json" with { type: "json" };
import brick from "./brick.json" with { type: "json" };
import concrete from "./concrete.json" with { type: "json" };
import terracotta from "./terracotta.json" with { type: "json" };
import ceramic from "./ceramic.json" with { type: "json" };
import glass from "./glass.json" with { type: "json" };
import water from "./water.json" with { type: "json" };
import grass from "./grass.json" with { type: "json" };
import sand from "./sand.json" with { type: "json" };
import lampGlow from "./lampGlow.json" with { type: "json" };
// (phase 9: the physical finishes, relief)
import velvet from "./velvet.json" with { type: "json" };
import glazedClay from "./glazedClay.json" with { type: "json" };
import crystal from "./crystal.json" with { type: "json" };
import soapBubble from "./soapBubble.json" with { type: "json" };
import brushedSteel from "./brushedSteel.json" with { type: "json" };
import cartoonPaint from "./cartoonPaint.json" with { type: "json" };
import stoneTiles from "./stoneTiles.json" with { type: "json" };
import testMateiral from "./testMateiral.json" with { type: "json" };

export const MATERIAL_LIST = [
  oak,
  walnut,
  woodFloor,
  paintedWood,
  plaster,
  linen,
  wool,
  gingham,
  deckchair,
  polkaDots,
  leather,
  brass,
  steel,
  chrome,
  bathroomTiles,
  terrazzo,
  brick,
  concrete,
  terracotta,
  ceramic,
  glass,
  water,
  grass,
  sand,
  lampGlow,
  velvet,
  glazedClay,
  crystal,
  soapBubble,
  brushedSteel,
  cartoonPaint,
  stoneTiles,
  testMateiral,
];
export const MATERIALS = Object.fromEntries(MATERIAL_LIST.map((m) => [m.id, m]));
