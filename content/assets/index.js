// The asset library: every thing that's placed on the islands (and worn by the characters), one file each: a .json
// file of plain data (parts, made in the asset workshop, npm run dev → 🧩 Assets). One written as code (a .js file
// with build(), like the wardrobe's items) works too. The island builder's palette lists them by group, in this order; the ones that are worn
// (wear: …) are in the wardrobe instead. New one: ＋ New asset in the workshop (it adds it here). Guide: README.md

import tree from "./tree.json" with { type: "json" };
import pine from "./pine.json" with { type: "json" };
import bush from "./bush.json" with { type: "json" };
import rock from "./rock.json" with { type: "json" };
import pond from "./pond.json" with { type: "json" };
import flowers from "./flowers.json" with { type: "json" };
import bench from "./bench.json" with { type: "json" };
import chair from "./chair.json" with { type: "json" };
import table from "./table.json" with { type: "json" };
import umbrella from "./umbrella.json" with { type: "json" };
import block from "./block.json" with { type: "json" };
import column from "./column.json" with { type: "json" };
import wall from "./wall.json" with { type: "json" };
import path from "./path.json" with { type: "json" };
import lamp from "./lamp.json" with { type: "json" };
import sign from "./sign.json" with { type: "json" };
import local from "./local.json" with { type: "json" };
import armchair from "./armchair.json" with { type: "json" };
import floorLamp from "./floorLamp.json" with { type: "json" };
import pottedPlant from "./pottedPlant.json" with { type: "json" };
import flowerCrown from "./flowerCrown.json" with { type: "json" };
import rug from "./rug.json" with { type: "json" };
import kitchenRun from "./kitchenRun.json" with { type: "json" };
import fridge from "./fridge.json" with { type: "json" };
import diningTable from "./diningTable.json" with { type: "json" };
import pendantLamp from "./pendantLamp.json" with { type: "json" };
import sofa from "./sofa.json" with { type: "json" };
import coffeeTable from "./coffeeTable.json" with { type: "json" };
import tvStand from "./tvStand.json" with { type: "json" };
import tv from "./tv.json" with { type: "json" };
import router from "./router.json" with { type: "json" };
import bookshelf from "./bookshelf.json" with { type: "json" };
import door from "./door.json" with { type: "json" };
import hallCupboards from "./hallCupboards.json" with { type: "json" };
import coatRack from "./coatRack.json" with { type: "json" };
import bathtub from "./bathtub.json" with { type: "json" };
import vanity from "./vanity.json" with { type: "json" };
import toilet from "./toilet.json" with { type: "json" };
import bed from "./bed.json" with { type: "json" };
import bedsideTable from "./bedsideTable.json" with { type: "json" };
import wardrobe from "./wardrobe.json" with { type: "json" };
import dresser from "./dresser.json" with { type: "json" };
import vase from "./vase.json" with { type: "json" };
import photoFrame from "./photoFrame.json" with { type: "json" };
import balcony from "./balcony.json" with { type: "json" };
import bistroTable from "./bistroTable.json" with { type: "json" };
import housePlant from "./housePlant.json" with { type: "json" };
import potBush from "./potBush.json" with { type: "json" };

export const LIBRARY = [
  tree,
  pine,
  bush,
  rock,
  pond,
  flowers,
  bench,
  chair,
  table,
  umbrella,
  block,
  column,
  wall,
  path,
  lamp,
  sign,
  local,
  armchair,
  floorLamp,
  pottedPlant,
  flowerCrown,
  rug,
  kitchenRun,
  fridge,
  diningTable,
  pendantLamp,
  sofa,
  coffeeTable,
  tvStand,
  tv,
  router,
  bookshelf,
  door,
  hallCupboards,
  coatRack,
  bathtub,
  vanity,
  toilet,
  bed,
  bedsideTable,
  wardrobe,
  dresser,
  vase,
  photoFrame,
  balcony,
  bistroTable,
  housePlant,
  potBush,
];
export const LIBRARY_BY_ID = Object.fromEntries(LIBRARY.map((a) => [a.id, a]));
