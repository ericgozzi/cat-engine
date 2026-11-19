// The editor's icons (Lucide, https://lucide.dev): one table of the icons the editor's own buttons, menus and panels
// use, by name ("folder-open"), and one from the emoji that used to stand for them ("📂" → "folder-open"), so a label
// written the old way ("📂 Browse") still gets its icon (Label.vue) while the rest of the editor moves over.
// Only these are bundled (named imports); a user's own badge can be any Lucide icon (loaded when asked, later).
// The emoji a user gives their own things (an asset's, a scene's) aren't in here: those are theirs, shown as they are.
import {
  Activity, AlignEndHorizontal, AppWindow, Armchair, ArrowDown, ArrowLeft, ArrowLeftRight, ArrowRight, ArrowRightLeft, ArrowUp,
  ArrowUpDown, Bed, Bike, Bone, Box, Boxes, BrickWall, Building, Camera, Car, Cat, ChartNoAxesColumnIncreasing, Check,
  ChevronDown, ChevronRight, Circle, CircleDot, CircleHelp, Clapperboard, Clipboard, Cloud, CloudSun, Columns3, Compass,
  Component, Cone, Construction, Copy, Crosshair, Cuboid, Diamond, Dices, Dot, DoorOpen, Download, Earth, Eye, EyeOff, Film,
  Flag, FlaskConical, Flashlight, Flower2, Focus, Folder, FolderOpen, Footprints, Frame, Globe, Grid3x3, Group, Hammer, Hash,
  Heart, House, Inbox, Info, Keyboard, Lamp, Landmark, Layers, Library, Lightbulb, Link, ListTree, Lock, LockOpen, Magnet, Map, MapPin,
  Maximize2, MessageCircle, Minus, Monitor, Moon, Mountain, Move, MoveHorizontal, MoveVertical, Orbit, Package, PaintBucket,
  Paintbrush, Palette, Pause, PawPrint, Pencil, Pentagon, PersonStanding, Play, Plus, Puzzle, Rabbit, RectangleHorizontal,
  Redo2, Repeat, Road, RotateCcw, RotateCw, Route, Ruler, Save, Scaling, Scissors, ScrollText, Search, Settings, Shapes,
  Shirt, SkipBack, SlidersHorizontal, Smile, Sofa, Sparkles, Spline, Spotlight, Square, SquareDashed, Star, Stethoscope,
  Sun, Sunrise, Sunset, Tag, Target, Tent, Timer, Toolbox, Torus, Trash, TreeDeciduous, TreePalm, Trees, Triangle, TriangleAlert,
  TriangleRight, Undo2, Upload, User, Users, Video, WandSparkles, WavesHorizontal, WavesLadder, Wrench, X,
} from "@lucide/vue";

/** The icons by name (Lucide's names). */
export const ICONS = {
  activity: Activity, "align-end-horizontal": AlignEndHorizontal, "app-window": AppWindow, armchair: Armchair,
  "arrow-down": ArrowDown, "arrow-left": ArrowLeft, "arrow-left-right": ArrowLeftRight, "arrow-right": ArrowRight,
  "arrow-right-left": ArrowRightLeft, "arrow-up": ArrowUp, "arrow-up-down": ArrowUpDown, bed: Bed, bike: Bike, bone: Bone,
  box: Box, boxes: Boxes, "brick-wall": BrickWall, building: Building, camera: Camera, car: Car, cat: Cat,
  stairs: ChartNoAxesColumnIncreasing, check: Check, "chevron-down": ChevronDown, "chevron-right": ChevronRight,
  circle: Circle, "circle-dot": CircleDot, help: CircleHelp, clapperboard: Clapperboard, clipboard: Clipboard, cloud: Cloud,
  "cloud-sun": CloudSun, columns: Columns3, compass: Compass, component: Component, cone: Cone, construction: Construction,
  copy: Copy, crosshair: Crosshair, cuboid: Cuboid, diamond: Diamond, dices: Dices, dot: Dot, "door-open": DoorOpen,
  download: Download, earth: Earth, eye: Eye, "eye-off": EyeOff, film: Film, flag: Flag, flask: FlaskConical,
  flashlight: Flashlight, flower: Flower2, focus: Focus, folder: Folder, "folder-open": FolderOpen, footprints: Footprints,
  frame: Frame, globe: Globe, grid: Grid3x3, group: Group, hammer: Hammer, hash: Hash, heart: Heart, house: House,
  inbox: Inbox, info: Info, keyboard: Keyboard, lamp: Lamp, landmark: Landmark, layers: Layers, library: Library,
  lightbulb: Lightbulb, link: Link, "list-tree": ListTree, lock: Lock, "lock-open": LockOpen, magnet: Magnet, map: Map, "map-pin": MapPin, maximize: Maximize2,
  message: MessageCircle, minus: Minus, monitor: Monitor, moon: Moon, mountain: Mountain, move: Move,
  "move-horizontal": MoveHorizontal, "move-vertical": MoveVertical, orbit: Orbit, package: Package,
  "paint-bucket": PaintBucket, paintbrush: Paintbrush, palette: Palette, pause: Pause, "paw-print": PawPrint, pencil: Pencil,
  pentagon: Pentagon, person: PersonStanding, play: Play, plus: Plus, puzzle: Puzzle, rabbit: Rabbit,
  rectangle: RectangleHorizontal, redo: Redo2, repeat: Repeat, road: Road, "rotate-ccw": RotateCcw, "rotate-cw": RotateCw,
  route: Route, ruler: Ruler, save: Save, scaling: Scaling, scissors: Scissors, script: ScrollText, search: Search,
  settings: Settings, shapes: Shapes, shirt: Shirt, "skip-back": SkipBack, sliders: SlidersHorizontal, smile: Smile,
  sofa: Sofa, sparkles: Sparkles, spline: Spline, spotlight: Spotlight, square: Square, "square-dashed": SquareDashed,
  star: Star, stethoscope: Stethoscope, sun: Sun, sunrise: Sunrise, sunset: Sunset, tag: Tag, target: Target, tent: Tent, timer: Timer,
  toolbox: Toolbox, torus: Torus, trash: Trash, tree: TreeDeciduous, "tree-palm": TreePalm, trees: Trees, triangle: Triangle,
  warning: TriangleAlert, "triangle-right": TriangleRight, undo: Undo2, upload: Upload, user: User, users: Users,
  video: Video, wand: WandSparkles, waves: WavesHorizontal, pool: WavesLadder, wrench: Wrench, x: X,
};

/** The emoji (and symbols) the editor's labels used, and the icon each one is now. */
export const EMOJI_ICONS = {
  "＋": "plus", "+": "plus", "→": "arrow-right", "←": "arrow-left", "↑": "arrow-up", "↓": "arrow-down", "⬆": "arrow-up",
  "⬇": "arrow-down", "⬅": "arrow-left", "➡": "arrow-right", "↔": "arrow-left-right", "⇄": "arrow-right-left",
  "↕": "arrow-up-down", "⇋": "move-horizontal", "⇅": "move-vertical",
  "🎬": "clapperboard", "▶": "play", "⏸": "pause", "⏹": "square", "⏺": "circle-dot", "⏮": "skip-back", "🎞": "film",
  "🎥": "video", "📷": "camera", "📸": "camera",
  "🗑": "trash", "✕": "x", "✖": "x", "✗": "x", "✓": "check", "⧉": "copy", "✂": "scissors", "📋": "clipboard",
  "✏️": "pencil", "✏": "pencil", "✎": "pencil", "🖌": "paintbrush", "🪣": "paint-bucket", "🎨": "palette",
  "🧩": "puzzle", "🚶": "footprints", "🏃": "rabbit", "🚲": "bike", "🚗": "car", "🧍": "person", "🙂": "smile", "🕺": "person",
  "🏛": "landmark", "🧱": "brick-wall", "🏠": "house", "🏡": "house", "🏢": "building", "🚪": "door-open", "🪟": "app-window",
  "⛺": "tent", "🪜": "stairs", "🚧": "construction", "🛣": "road", "🏊": "pool", "🌷": "flower", "🌳": "tree", "🪵": "rectangle",
  "⬜": "square", "⬛": "square-dashed", "⬠": "pentagon", "▭": "rectangle", "➖": "minus", "🌉": "frame",
  "🌍": "earth", "🌐": "globe", "⛰": "mountain", "🪨": "mountain", "🏝": "tree-palm", "🗺": "map",
  "👁": "eye", "💡": "lightbulb", "🔦": "spotlight", "☀️": "sun", "☀": "sun", "🌙": "moon", "🌤": "cloud-sun", "☁️": "cloud",
  "📍": "map-pin", "🪑": "armchair", "🛋": "sofa", "🛏": "bed", "🧭": "compass", "🔗": "link", "📏": "ruler", "📐": "ruler",
  "⚙": "settings", "🧲": "magnet", "🎛": "sliders", "🔍": "search", "📂": "folder-open", "📁": "folder", "💾": "save",
  "📥": "download", "📤": "upload", "⤓": "download", "🧰": "toolbox", "🔨": "hammer", "🏗": "construction", "📚": "library",
  "📜": "script", "📖": "library", "💬": "message", "❓": "help", "⚠": "warning", "🩺": "stethoscope", "🧪": "flask",
  "◆": "diamond", "🔷": "shapes", "🧊": "cuboid", "▣": "group", "🎲": "dices", "🎯": "target", "⛶": "focus", "✥": "move",
  "⟳": "rotate-cw", "⤢": "scaling", "↺": "rotate-ccw", "↻": "rotate-cw", "↶": "undo", "↷": "redo", "🔁": "repeat",
  "⭐": "star", "★": "star", "☆": "star", "🏁": "flag", "✨": "sparkles", "🔒": "lock", "🔓": "lock-open", "⏱": "timer",
  "🐱": "cat", "🐾": "paw-print", "🦴": "bone", "👕": "shirt", "🖥": "monitor", "💗": "heart", "🏺": "spline",
  "⤵": "square-dashed", "⚫": "circle", "⚪": "circle", "🟢": "circle", "▫️": "square", "▫": "square", "☰": "list-tree",
  "⬡": "shapes", "◻": "square", "▢": "square", "🔺": "triangle", "⭕": "circle", "🔩": "wrench", "🎉": "sparkles",
  "#": "grid", "•": "dot", "◣": "triangle-right", "🌅": "sunrise", "🌇": "sunrise", "🌄": "sunrise",
};
/** The icon for a name or an emoji (or null: none, show it as it is). */
export const iconFor = (key) => (key ? ICONS[key] || ICONS[EMOJI_ICONS[key]] || ICONS[EMOJI_ICONS[key.replace(/️/g, "")]] || null : null);

// a label's first character(s), when they're an emoji or one of the symbols above
const LEAD = /^\s*((?:\p{Extended_Pictographic}|[＋→←↑↓↔⇄↕⇋⇅⏺⏹⏸⏮▶✕✖✗✓⧉✂✎◆▣⛶✥⟳⤢↺↻↶↷★☆⤓•◣▭⬜⬛⬠➖⬆⬇⬅➡#])️?)\s+/u;
/** "📂 Browse" → { icon: (the folder-open icon), emoji: "📂", text: "Browse" }; no emoji first: { icon: null, text }. */
export function splitLabel(label) {
  const s = String(label ?? ""), m = s.match(LEAD);
  if (!m) return { icon: null, emoji: null, text: s };
  return { icon: iconFor(m[1]), emoji: m[1], text: s.slice(m[0].length) };
}
/** A label without its leading emoji (for a tooltip, a title): "📂 Browse…" → "Browse…". */
export const plainLabel = (label) => splitLabel(label).text;
