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
// the app shows these now and then (js/apartment/): seasonal decorations, what is on the table, reminders
import xmasTree from "./xmasTree.json" with { type: "json" };
import pumpkins from "./pumpkins.json" with { type: "json" };
import tulips from "./tulips.json" with { type: "json" };
import fan from "./fan.json" with { type: "json" };
import balloons from "./balloons.json" with { type: "json" };
import cake from "./cake.json" with { type: "json" };
import roses from "./roses.json" with { type: "json" };
import adventWreath from "./adventWreath.json" with { type: "json" };
import snowman from "./snowman.json" with { type: "json" };
import windowStar from "./windowStar.json" with { type: "json" };
import balconyPumpkins from "./balconyPumpkins.json" with { type: "json" };
import bats from "./bats.json" with { type: "json" };
import ghost from "./ghost.json" with { type: "json" };
import flowerBox from "./flowerBox.json" with { type: "json" };
import butterfly from "./butterfly.json" with { type: "json" };
import eggBasket from "./eggBasket.json" with { type: "json" };
import lounger from "./lounger.json" with { type: "json" };
import lemonade from "./lemonade.json" with { type: "json" };
import beachBall from "./beachBall.json" with { type: "json" };
import presents from "./presents.json" with { type: "json" };
import confetti from "./confetti.json" with { type: "json" };
import petalHeart from "./petalHeart.json" with { type: "json" };
import candles from "./candles.json" with { type: "json" };
import floatingHearts from "./floatingHearts.json" with { type: "json" };
import breakfastPlate from "./breakfastPlate.json" with { type: "json" };
import breakfastTable from "./breakfastTable.json" with { type: "json" };
import laptopDesk from "./laptopDesk.json" with { type: "json" };
import notebook from "./notebook.json" with { type: "json" };
import openBook from "./openBook.json" with { type: "json" };
import teaTime from "./teaTime.json" with { type: "json" };
import wateringCan from "./wateringCan.json" with { type: "json" };
import lunchPlate from "./lunchPlate.json" with { type: "json" };
import lunchTable from "./lunchTable.json" with { type: "json" };
import pots from "./pots.json" with { type: "json" };
import choppingBoard from "./choppingBoard.json" with { type: "json" };
import plateAndWater from "./plateAndWater.json" with { type: "json" };
import dinnerPlate from "./dinnerPlate.json" with { type: "json" };
import dinnerTable from "./dinnerTable.json" with { type: "json" };
import popcorn from "./popcorn.json" with { type: "json" };
import mug from "./mug.json" with { type: "json" };
import blanket from "./blanket.json" with { type: "json" };
import zzz from "./zzz.json" with { type: "json" };
import waterDrop from "./waterDrop.json" with { type: "json" };
import rentKey from "./rentKey.json" with { type: "json" };
import trashBag from "./trashBag.json" with { type: "json" };
import recyclingCrate from "./recyclingCrate.json" with { type: "json" };
import laundryPile from "./laundryPile.json" with { type: "json" };
import bucket from "./bucket.json" with { type: "json" };
import soapBubbles from "./soapBubbles.json" with { type: "json" };
import vacuum from "./vacuum.json" with { type: "json" };
import envelope from "./envelope.json" with { type: "json" };
import coat from "./coat.json" with { type: "json" };
// the party (js/apartment/party3d.js), the laundry room and our stops (scenes/laundryroom.json, scenes/stops.json)
import partyTable from "./partyTable.json" with { type: "json" };
import partyChair from "./partyChair.json" with { type: "json" };
import partyDinner from "./partyDinner.json" with { type: "json" };
import partyBrunch from "./partyBrunch.json" with { type: "json" };
import partyCards from "./partyCards.json" with { type: "json" };
import gameBoard from "./gameBoard.json" with { type: "json" };
import brunchSpread from "./brunchSpread.json" with { type: "json" };
import tableCandles from "./tableCandles.json" with { type: "json" };
import partySnacks from "./partySnacks.json" with { type: "json" };
import snackBowls from "./snackBowls.json" with { type: "json" };
import balloonBunch from "./balloonBunch.json" with { type: "json" };
import partyConfetti from "./partyConfetti.json" with { type: "json" };
import tealight from "./tealight.json" with { type: "json" };
import flowerVase from "./flowerVase.json" with { type: "json" };
import doorGarland from "./doorGarland.json" with { type: "json" };
import discoBall from "./discoBall.json" with { type: "json" };
import tumbleDryer from "./tumbleDryer.json" with { type: "json" };
import detergentShelf from "./detergentShelf.json" with { type: "json" };
import utilitySink from "./utilitySink.json" with { type: "json" };
import dehumidifier from "./dehumidifier.json" with { type: "json" };
import dryingRack from "./dryingRack.json" with { type: "json" };
import laundryBasket from "./laundryBasket.json" with { type: "json" };
import bareBulb from "./bareBulb.json" with { type: "json" };
import bus from "./bus.json" with { type: "json" };
import tram from "./tram.json" with { type: "json" };
import stopShelter from "./stopShelter.json" with { type: "json" };
import roundTree from "./roundTree.json" with { type: "json" };
import streetLamp from "./streetLamp.json" with { type: "json" };
import dyvlinge from "./dyvlinge.json" with { type: "json" };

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
  xmasTree,
  pumpkins,
  tulips,
  fan,
  balloons,
  cake,
  roses,
  adventWreath,
  snowman,
  windowStar,
  balconyPumpkins,
  bats,
  ghost,
  flowerBox,
  butterfly,
  eggBasket,
  lounger,
  lemonade,
  beachBall,
  presents,
  confetti,
  petalHeart,
  candles,
  floatingHearts,
  breakfastPlate,
  breakfastTable,
  laptopDesk,
  notebook,
  openBook,
  teaTime,
  wateringCan,
  lunchPlate,
  lunchTable,
  pots,
  choppingBoard,
  plateAndWater,
  dinnerPlate,
  dinnerTable,
  popcorn,
  mug,
  blanket,
  zzz,
  waterDrop,
  rentKey,
  trashBag,
  recyclingCrate,
  laundryPile,
  bucket,
  soapBubbles,
  vacuum,
  envelope,
  coat,
  partyTable,
  partyChair,
  partyDinner,
  partyBrunch,
  partyCards,
  gameBoard,
  brunchSpread,
  tableCandles,
  partySnacks,
  snackBowls,
  balloonBunch,
  partyConfetti,
  tealight,
  flowerVase,
  doorGarland,
  discoBall,
  tumbleDryer,
  detergentShelf,
  utilitySink,
  dehumidifier,
  dryingRack,
  laundryBasket,
  bareBulb,
  bus,
  tram,
  stopShelter,
  roundTree,
  streetLamp,
  dyvlinge,
];
export const LIBRARY_BY_ID = Object.fromEntries(LIBRARY.map((a) => [a.id, a]));
