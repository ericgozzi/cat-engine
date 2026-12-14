// Every item a character can wear, per tab of the editor, in the order the editor shows them.
// New item: copy a file in the right folder, change its id / emoji / label and build(), then add it below.
// (One import + one entry in the list: the browser can't look into a folder by itself.) Guide: README.md here.
// The assets that are worn (engine/content/assets/, wear: …) join HATS / EXTRAS by themselves (engine/registry.js).

// animals
import cat from "./animals/cat.js";
import bunny from "./animals/bunny.js";
import fox from "./animals/fox.js";
import bear from "./animals/bear.js";
import frog from "./animals/frog.js";
import panda from "./animals/panda.js";
import mouse from "./animals/mouse.js";
import dog from "./animals/dog.js";
import lion from "./animals/lion.js";
import tiger from "./animals/tiger.js";
import crocodile from "./animals/crocodile.js";
import otter from "./animals/otter.js";
import elephant from "./animals/elephant.js";
import pig from "./animals/pig.js";
import cow from "./animals/cow.js";
import sheep from "./animals/sheep.js";
import koala from "./animals/koala.js";
import penguin from "./animals/penguin.js";
import owl from "./animals/owl.js";
import monkey from "./animals/monkey.js";
import raccoon from "./animals/raccoon.js";
import unicorn from "./animals/unicorn.js";
import giraffe from "./animals/giraffe.js";
import duck from "./animals/duck.js";

// tops
import top_hoodie from "./tops/hoodie.js";
import top_sweater from "./tops/sweater.js";
import top_tee from "./tops/tee.js";
import top_shirt from "./tops/shirt.js";
import top_stripes from "./tops/stripes.js";
import top_tank from "./tops/tank.js";
import top_hawaiian from "./tops/hawaiian.js";
import top_suit from "./tops/suit.js";
import top_dress from "./tops/dress.js";
import top_cape from "./tops/cape.js";
import top_xmasjumper from "./tops/xmasjumper.js";
import top_santacoat from "./tops/santacoat.js";
import top_elftunic from "./tops/elftunic.js";
import top_fairisle from "./tops/fairisle.js";
import top_reindeerjumper from "./tops/reindeerjumper.js";
import top_giftbox from "./tops/giftbox.js";
import top_gingerbread from "./tops/gingerbread.js";
import top_treecostume from "./tops/treecostume.js";
import top_mrsclaus from "./tops/mrsclaus.js";
import top_angeldress from "./tops/angeldress.js";
import top_startop from "./tops/startop.js";
import top_gnometunic from "./tops/gnometunic.js";
import top_nutcrackerjacket from "./tops/nutcrackerjacket.js";

// trousers
import pants_straight from "./trousers/straight.js";
import pants_balloon from "./trousers/balloon.js";
import pants_shorts from "./trousers/shorts.js";
import pants_flares from "./trousers/flares.js";
import pants_skinny from "./trousers/skinny.js";
import pants_cuffed from "./trousers/cuffed.js";
import pants_overalls from "./trousers/overalls.js";
import pants_skirt from "./trousers/skirt.js";
import pants_kilt from "./trousers/kilt.js";
import pants_tutu from "./trousers/tutu.js";
import pants_elftights from "./trousers/elftights.js";
import pants_candystripes from "./trousers/candystripes.js";
import pants_santatrousers from "./trousers/santatrousers.js";
import pants_pyjamas from "./trousers/pyjamas.js";
import pants_nutcrackertrousers from "./trousers/nutcrackertrousers.js";

// hats
import hat_party from "./hats/party.js";
import hat_helmet from "./hats/helmet.js";
import hat_beanie from "./hats/beanie.js";
import hat_cap from "./hats/cap.js";
import hat_tophat from "./hats/tophat.js";
import hat_crown from "./hats/crown.js";
import hat_flowers from "./hats/flowers.js";
import hat_bow from "./hats/bow.js";
import hat_beret from "./hats/beret.js";
import hat_bucket from "./hats/bucket.js";
import hat_cowboy from "./hats/cowboy.js";
import hat_chef from "./hats/chef.js";
import hat_headphones from "./hats/headphones.js";
import hat_tiara from "./hats/tiara.js";
import hat_graduate from "./hats/graduate.js";
import hat_wizard from "./hats/wizard.js";
import hat_pirate from "./hats/pirate.js";
import hat_viking from "./hats/viking.js";
import hat_santa from "./hats/santa.js";
import hat_propeller from "./hats/propeller.js";
import hat_antlers from "./hats/antlers.js";
import hat_halo from "./hats/halo.js";
import hat_mushroom from "./hats/mushroom.js";
import hat_duck from "./hats/duck.js";
import hat_elf from "./hats/elf.js";
import hat_mistletoe from "./hats/mistletoe.js";
import hat_treestar from "./hats/treestar.js";
import hat_earmuffs from "./hats/earmuffs.js";
import hat_bobble from "./hats/bobble.js";
import hat_crackercrown from "./hats/crackercrown.js";
import hat_holly from "./hats/holly.js";
import hat_giftbow from "./hats/giftbow.js";
import hat_snowflake from "./hats/snowflake.js";
import hat_pudding from "./hats/pudding.js";
import hat_snowmanhat from "./hats/snowmanhat.js";
import hat_nightcap from "./hats/nightcap.js";
import hat_angelhalo from "./hats/angelhalo.js";
import hat_starhat from "./hats/starhat.js";
import hat_gnomehat from "./hats/gnomehat.js";
import hat_nutcrackerhat from "./hats/nutcrackerhat.js";

// extras
import acc_glasses from "./extras/glasses.js";
import acc_sunnies from "./extras/sunnies.js";
import acc_bowtie from "./extras/bowtie.js";
import acc_scarf from "./extras/scarf.js";
import acc_necktie from "./extras/necktie.js";
import acc_pearls from "./extras/pearls.js";
import acc_monocle from "./extras/monocle.js";
import acc_mustache from "./extras/mustache.js";
import acc_backpack from "./extras/backpack.js";
import acc_lei from "./extras/lei.js";
import acc_medal from "./extras/medal.js";
import acc_chain from "./extras/chain.js";
import acc_heartglasses from "./extras/heartglasses.js";
import acc_clownnose from "./extras/clownnose.js";
import acc_wings from "./extras/wings.js";
import acc_balloon from "./extras/balloon.js";
import acc_fairylights from "./extras/fairylights.js";
import acc_jinglebells from "./extras/jinglebells.js";
import acc_rudolph from "./extras/rudolph.js";
import acc_tinsel from "./extras/tinsel.js";
import acc_xmasscarf from "./extras/xmasscarf.js";
import acc_santabeard from "./extras/santabeard.js";
import acc_mittens from "./extras/mittens.js";
import acc_candycane from "./extras/candycane.js";
import acc_present from "./extras/present.js";
import acc_cocoa from "./extras/cocoa.js";
import acc_snowglobe from "./extras/snowglobe.js";
import acc_santasack from "./extras/santasack.js";
import acc_baubles from "./extras/baubles.js";
import acc_starglasses from "./extras/starglasses.js";
import acc_angelwings from "./extras/angelwings.js";
import acc_starwand from "./extras/starwand.js";
import acc_gnomebeard from "./extras/gnomebeard.js";
import acc_lantern from "./extras/lantern.js";

export const ANIMALS = [
  cat, bunny, fox, bear, frog, panda, mouse, dog, lion, tiger, crocodile, otter, elephant, pig, cow, sheep, koala,
  penguin, owl, duck, monkey, raccoon, unicorn, giraffe,
];
export const TOPS = [
  top_hoodie, top_sweater, top_tee, top_shirt, top_stripes, top_tank, top_hawaiian, top_suit, top_dress, top_cape,
  top_xmasjumper, top_santacoat, top_elftunic,
  top_fairisle, top_reindeerjumper, top_giftbox, top_gingerbread, top_treecostume, top_mrsclaus, top_angeldress, top_startop, top_gnometunic, top_nutcrackerjacket,
];
export const TROUSERS = [
  pants_straight, pants_balloon, pants_shorts, pants_flares, pants_skinny, pants_cuffed, pants_overalls, pants_skirt,
  pants_kilt, pants_tutu, pants_elftights, pants_candystripes, pants_santatrousers, pants_pyjamas, pants_nutcrackertrousers,
];
export const HATS = [
  { id: "none", emoji: "🚫", label: "No hat" }, hat_party, hat_beanie, hat_cap, hat_tophat, hat_crown, hat_flowers,
  hat_bow, hat_beret, hat_bucket, hat_cowboy, hat_chef, hat_headphones, hat_tiara, hat_graduate, hat_wizard,
  hat_pirate, hat_viking, hat_helmet, hat_santa, hat_propeller, hat_antlers, hat_halo, hat_mushroom, hat_duck,
  hat_elf, hat_mistletoe, hat_treestar, hat_earmuffs,
  hat_bobble, hat_crackercrown, hat_holly, hat_giftbow, hat_snowflake, hat_pudding, hat_snowmanhat, hat_nightcap, hat_angelhalo, hat_starhat, hat_gnomehat, hat_nutcrackerhat,
];
export const EXTRAS = [
  { id: "none", emoji: "🚫", label: "Nothing" }, acc_glasses, acc_sunnies, acc_bowtie, acc_scarf, acc_necktie,
  acc_pearls, acc_monocle, acc_mustache, acc_backpack, acc_lei, acc_medal, acc_chain, acc_heartglasses,
  acc_clownnose, acc_wings, acc_balloon, acc_fairylights, acc_jinglebells, acc_rudolph, acc_tinsel, acc_xmasscarf,
  acc_santabeard, acc_mittens, acc_candycane, acc_present, acc_cocoa, acc_snowglobe, acc_santasack, acc_baubles, acc_starglasses, acc_angelwings, acc_starwand, acc_gnomebeard, acc_lantern,
];

// the colours the look editor offers (and the islands' locals pick from); EXTRA_FURS: more furs anyone may pick
export const TOP_COLORS = ["#3D6FC4", "#D2453A", "#E8B04B", "#5DAA68", "#B79CFF", "#F08DB0", "#E0743A", "#3FA7A0", "#2F3A40", "#F4F1E8", "#8E2F4A", "#1F6B4A", "#9FC6E8", "#E8B931"];
export const PANTS_COLORS = ["#5A6170", "#E3D3B5", "#2F4B7A", "#2F3A40", "#7A5A3E", "#5DAA68", "#D2453A", "#F4F1E8", "#6F8FBF", "#F08DB0", "#B79CFF", "#E8B04B"];
export const EXTRA_FURS = ["#F0B7C8", "#9FC6E8", "#C7B3F0"]; // a pink fox is allowed
