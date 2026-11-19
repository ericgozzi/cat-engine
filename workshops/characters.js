// The character workshop (npm run dev → engine/workshops/characters.html). Loads the engine (and the project's setup)
// fresh after every save (engine/server.mjs serves them at /__v<n>/… so the browser can't reuse the old copy),
// rebuilds the characters and keeps your camera, look and pose. A broken save shows the error and keeps the
// last good characters on screen. Click a piece → which item made it (userData.part) and a link to its code.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { config, loadEngine, fileIn, pic } from "./common.js";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const SRC = `${config.engine}/characters/character.js`;

// ── What you're looking at (remembered between visits) ──
const KEY = "dev-characters";
const S = Object.assign({ view: "single", look: null, lineup: "hat", pose: "stand", cam: "front", grid: false, slow: false, spin: false, last: "hat" },
  (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })());
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };

const POSES = {
  stand: { label: "Stand", act: "idle", pose: "stand" },
  wave: { label: "Wave", act: "wave", pose: "stand" },
  walk: { label: "Walk", walk: true },
  dance: { label: "Dance", act: "dance", pose: "stand" },
  chair: { label: "Sit on a chair (reading)", act: "read", pose: "chair" },
  type: { label: "Sit at the laptop", act: "type", pose: "chair" },
  sofa: { label: "Sofa (movie night)", act: "movie", pose: "sofa" },
  bed: { label: "Asleep in bed", act: "sleep", pose: "bed", asleep: true },
  eat: { label: "Eating at the table", act: "eat", pose: "chair", prop: "spoon" },
  cook: { label: "Cooking", act: "stir", pose: "stand", prop: "spoon" },
  toast: { label: "A drink in hand", act: "toast", pose: "stand" },
  run: { label: "Running", act: "run", pose: "stand" },
  stretch: { label: "Stretching", act: "stretch", pose: "stand" },
  yoga: { label: "Yoga", act: "yoga", pose: "stand" },
};
const LINEUPS = { hat: "Hats", top: "Tops", pants: "Trousers", acc: "Extras", animal: "Animals" };

// ── Three.js: the stage ──
const canvas = $("#c");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene();
scene.background = new THREE.Color("#FBF6EA");
scene.add(new THREE.HemisphereLight("#FFFFFF", "#D9CBB8", 1.6));
const sun = new THREE.DirectionalLight("#FFF1DC", 2.2);
sun.position.set(3, 6, 5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 });
scene.add(sun);
const back = new THREE.DirectionalLight("#DDE6FF", 0.8);
back.position.set(-3, 2, -3);
scene.add(back);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.12 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);
const helpers = new THREE.Group();
helpers.add(new THREE.GridHelper(20, 200, "#C9BCA4", "#E6DCC8"), new THREE.AxesHelper(1));
helpers.children[0].position.y = 0.001;
scene.add(helpers);

const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 200);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.autoRotateSpeed = 1.2;
function resize() {
  const r = canvas.parentElement.getBoundingClientRect();
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  renderer.setSize(r.width, r.height, false);
  camera.aspect = r.width / r.height;
  camera.updateProjectionMatrix();
}
addEventListener("resize", resize);

// ── The modules, fresh after each save ──
let M = null, version = 0, root = "";   // M = { C, L }: the engine (characters, looks)
let stage = null, chars = [];                          // stage: the group holding this build's characters
async function load(why) {
  const v = ++version;
  try {
    const E = await loadEngine(v), C = E, L = E, MV = E;
    if (v !== version) return;                         // a newer save already came in
    M = { C, L };
    // the animations made in the animation workshop join the poses
    for (const k of Object.keys(POSES)) if (POSES[k].move) delete POSES[k];
    for (const m of MV.MOVE_LIST) if (!POSES[m.id]) POSES[m.id] = { label: `${pic(m)} ${m.label}`, act: m.id, pose: m.pose || "stand", move: true };
    if (!S.look) S.look = L.defaultLook("cat");
    S.look = L.normalizeLook(S.look, "cat");
    fields();
    rebuild(why);
  } catch (e) {
    showError(`Couldn't load the modules${why ? ` (after saving ${why})` : ""}`, e);
  }
}
const lookList = () => {
  const L = M.L;
  if (S.view === "single") return [{ look: S.look }];
  if (S.view === "poses") return Object.entries(POSES).map(([k, p]) => ({ id: k, label: p.label, look: S.look, pose: k }));
  const list = { hat: L.HATS, top: L.TOPS, pants: L.PANTS, acc: L.ACCS, animal: L.ANIMALS }[S.lineup];
  return list.map((x) => ({
    id: x.id, label: `${pic(x)} ${x.label}`,
    look: S.lineup === "animal" ? { ...S.look, animal: x.id, fur: undefined } : { ...S.look, [S.lineup]: x.id },
  }));
};
// spacing: the poses need more room (a lying or lunging character is wide)
let PER_ROW = 8, GAP = 1.0, ROW = 2.2;
const spacing = () => ([PER_ROW, GAP, ROW] = S.view === "poses" ? [7, 1.45, 3.2] : [8, 1.0, 2.2]);
const YAW = { side: Math.PI / 2, back: Math.PI };   // camera presets that turn the characters instead
function rebuild(why) {
  if (!M) return;
  const next = new THREE.Group(), made = [];
  spacing();
  try {
    lookList().forEach((x, i) => {
      const holder = new THREE.Group();
      const row = Math.floor(i / PER_ROW), n = Math.min(PER_ROW, lookList().length - row * PER_ROW);
      holder.position.set(((i % PER_ROW) - (n - 1) / 2) * GAP, 0, -row * ROW);
      holder.rotation.y = YAW[S.cam] || 0;
      next.add(holder);
      const c = M.C.buildCharacter(holder, "cat", x.look);
      c.root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      made.push({ c, holder, id: x.id, label: x.label, pose: x.pose, st: { seed: 0.3 + i * 0.37, blink: 1 + (i % 5), twitch: 2 + (i % 3), phase: 0 } });
    });
  } catch (e) {
    next.traverse((o) => o.geometry?.dispose());
    return showError(`Building the characters failed${why ? ` (after saving ${why})` : ""}`, e);
  }
  if (stage) { scene.remove(stage); stage.traverse((o) => o.geometry?.dispose()); }
  stage = next;
  chars = made;
  scene.add(stage);
  labels();
  hideError();
  if (pick) showPick(null);
  status(true, why ? `Rebuilt ${new Date().toLocaleTimeString()} · ${why}` : "Ready");
  save();
}

// ── The side panel ──
function fields() {
  const L = M.L, l = S.look;
  const opt = (list, cur) => list.map((x) => `<option value="${x.id}" ${x.id === cur ? "selected" : ""}>${esc(`${pic(x)} ${x.label}`)}</option>`).join("");
  const sel = (f, label, list) => `<div class="field"><label>${label}</label><button class="step" data-step="${f}" data-d="-1">:chevron-left:</button>
    <select data-f="${f}">${opt(list, l[f])}</select><button class="step" data-step="${f}" data-d="1">:chevron-right:</button></div>`;
  const col = (f, label) => `<div class="field"><label>${label}</label><button class="step" data-step="${f}" data-d="-1">:chevron-left:</button>
    <input type="color" data-f="${f}" value="${l[f]}"><button class="step" data-step="${f}" data-d="1">:chevron-right:</button></div>`;
  $("#lookFields").innerHTML = `<legend>Look</legend>
    ${sel("animal", "Animal", L.ANIMALS)}${col("fur", "Fur")}
    ${sel("top", "Top", L.TOPS)}${col("topColor", "Top colour")}
    ${sel("pants", "Trousers", L.PANTS)}${col("pantsColor", "Trousers colour")}
    ${sel("hat", "Hat", L.HATS)}${sel("acc", "Extra", L.ACCS)}`;
  $("#lineupKind").innerHTML = Object.entries(LINEUPS).map(([k, v]) => `<button data-lineup="${k}" class="${k === S.lineup ? "on" : ""}">${v}</button>`).join("");
  $("#lineupOpts").hidden = S.view !== "lineup";
  $("#pose").disabled = S.view === "poses";
  $("#poseHint").hidden = S.view !== "poses";
  for (const b of document.querySelectorAll("#view button")) b.classList.toggle("on", b.dataset.view === S.view);
  for (const b of document.querySelectorAll("#cams button")) b.classList.toggle("on", b.dataset.cam === S.cam);
  $("#pose").innerHTML = Object.entries(POSES).map(([k, p]) => `<option value="${k}" ${k === S.pose ? "selected" : ""}>${p.label}</option>`).join("");
  $("#grid").checked = S.grid; $("#slow").checked = S.slow; $("#spin").checked = S.spin;
  helpers.visible = S.grid;
  controls.autoRotate = S.spin;
}
const palette = (f) => {
  const L = M.L;
  if (f === "fur") return [...new Set([...L.animalOf(S.look.animal).furs, ...L.EXTRA_FURS])];
  if (f === "topColor") return L.TOP_COLORS;
  if (f === "pantsColor") return L.PANTS_COLORS;
  return { animal: L.ANIMALS, top: L.TOPS, pants: L.PANTS, hat: L.HATS, acc: L.ACCS }[f].map((x) => x.id);
};
function setLook(patch, f, { keepPanel = false } = {}) { // keepPanel: while a colour picker is open
  if (f) S.last = f;
  const animalChanged = patch.animal && patch.animal !== S.look.animal;
  S.look = M.L.normalizeLook({ ...S.look, ...patch, ...(animalChanged ? { fur: undefined } : {}) }, "cat");
  if (!keepPanel) fields();
  rebuild();
}
function step(f, d) {
  const list = palette(f), i = list.indexOf(S.look[f]);
  setLook({ [f]: list[(i + d + list.length) % list.length] }, f);
}
$("aside").addEventListener("change", (e) => {
  const t = e.target;
  if (t.dataset.f) return setLook({ [t.dataset.f]: t.type === "color" ? t.value.toUpperCase() : t.value }, t.dataset.f);
  if (t.id === "pose") { S.pose = t.value; save(); }
  if (t.id === "grid") { S.grid = t.checked; helpers.visible = S.grid; save(); }
  if (t.id === "slow") { S.slow = t.checked; save(); }
  if (t.id === "spin") { S.spin = t.checked; controls.autoRotate = S.spin; save(); }
});
$("aside").addEventListener("input", (e) => { if (e.target.type === "color") setLook({ [e.target.dataset.f]: e.target.value.toUpperCase() }, e.target.dataset.f, { keepPanel: true }); });
$("aside").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b || !M) return;
  if (b.dataset.step) return step(b.dataset.step, Number(b.dataset.d));
  if (b.dataset.view) { S.view = b.dataset.view; fields(); rebuild(); return frame(); }
  if (b.dataset.lineup) { S.lineup = b.dataset.lineup; S.last = b.dataset.lineup; fields(); rebuild(); return frame(); }
  if (b.dataset.cam) { S.cam = b.dataset.cam; fields(); save(); return frame(); }
  if (b.id === "random") { S.look = M.L.randomLook(); fields(); return rebuild(); }
  if (b.id === "reset") { S.look = M.L.defaultLook("cat"); fields(); return rebuild(); }
  if (b.id === "copy") {
    const txt = JSON.stringify(S.look);
    navigator.clipboard?.writeText(txt).then(() => status(true, "Look copied: " + txt), () => prompt("The look:", txt));
  }
});
addEventListener("keydown", (e) => {
  if (!M || e.target.matches("select, input")) return;
  if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); step(S.last in S.look ? S.last : "hat", e.key === "ArrowRight" ? 1 : -1); }
});

// ── Camera presets (framing one character or the whole lineup) ──
function frame() {
  const n = chars.length, rows = Math.ceil(n / PER_ROW), wide = Math.min(n, PER_ROW) * GAP;
  const target = new THREE.Vector3(0, 1.0, n > 1 ? -((rows - 1) * ROW) / 2 : 0);
  const dist = n > 1 ? Math.max(4, wide * 1.15 + rows * 1.2) : 4.2;
  // side / back turn the characters (not the camera), so a lineup stays a lineup
  for (const x of chars) x.holder.rotation.y = YAW[S.cam] || 0;
  const P = { top: [0.001, 1, 0.001], face: [0.25, 0.05, 1] }[S.cam] || [0, n > 1 ? 0.45 : 0.08, 1];
  if (S.cam === "face") { target.y = 1.5; }
  const d = S.cam === "face" ? (n > 1 ? dist * 0.6 : 1.5) : dist;
  camera.position.copy(target).add(new THREE.Vector3(...P).normalize().multiplyScalar(d));
  controls.target.copy(target);
  controls.update();
}

// ── Names over the lineup (click one to wear it) ──
function labels() {
  const on = (x) => (S.view === "poses" ? S.pose === x.id : S.look[S.lineup] === x.id);
  $("#labels").innerHTML = S.view === "single" ? ""
    : chars.map((x, i) => `<span data-i="${i}" class="${on(x) ? "on" : ""}" style="pointer-events:auto;cursor:pointer">${esc(x.label)}</span>`).join("");
}
$("#labels").addEventListener("click", (e) => {
  const s = e.target.closest("[data-i]");
  if (!s) return;
  const x = chars[Number(s.dataset.i)];
  if (S.view === "poses") { S.pose = x.id; save(); fields(); return labels(); }
  setLook({ [S.lineup]: x.id }, S.lineup);
});
const v3 = new THREE.Vector3();
function placeLabels() {
  if (S.view === "single") return;
  const spans = $("#labels").children, r = canvas.getBoundingClientRect();
  chars.forEach((x, i) => {
    const s = spans[i];
    if (!s) return;
    x.holder.getWorldPosition(v3); v3.y += 2.25; v3.project(camera);
    const vis = v3.z < 1;
    s.style.display = vis ? "" : "none";
    s.style.left = `${((v3.x + 1) / 2) * r.width}px`;
    s.style.top = `${((1 - v3.y) / 2) * r.height}px`;
  });
}

// ── Click a piece: which item made it, where its code is ──
let pick = null; // { box: BoxHelper }
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
let downAt = null;
canvas.addEventListener("pointerdown", (e) => { downAt = [e.clientX, e.clientY]; });
canvas.addEventListener("pointerup", (e) => {
  if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 4 || !stage) return; // a drag, not a click
  const r = canvas.getBoundingClientRect();
  mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(mouse, camera);
  const hit = ray.intersectObject(stage, true).find((h) => h.object.visible && h.object.userData.part);
  showPick(hit || null);
});
// part kind → the file that builds it and the method to jump to (the item's own file in the wardrobe folder)
const WHERE = {
  head: ["animals", "head("], tail: ["animals", "tail("], top: ["tops", "build("], arms: ["tops", "sleeve("],
  legs: ["trousers", "leg("], pants: ["trousers", "hips("], hat: ["hats", "build("], acc: ["extras", "build("],
};
async function codeAt(part) {
  const [kind, id] = part.split(":");
  const w = WHERE[kind];
  // the shared body (the torso, sleeves of plain tops, props) lives in characters.js
  const [file, needle] = w ? [fileIn("wardrobe", `${w[0]}/${id}.js`), w[1]] : [SRC, "// ── props they hold"];
  const text = await fetch(`/${file}`, { cache: "no-store" }).then((r) => (r.ok ? r.text() : "")).catch(() => "");
  if (!text) return { file: SRC, line: 1 };
  const i = text.indexOf(needle);
  if (i < 0 && kind === "arms") return codeAt(`top:${id}`);    // no sleeve(): its sleeves are the plain ones
  if (i < 0 && kind === "pants") return codeAt(`legs:${id}`);  // no hips(): just the legs
  return { file, line: i < 0 ? 1 : text.slice(0, i).split("\n").length };
}
const NAMES = { top: "Top", arms: "Arms (the top's sleeves)", legs: "Legs (the trousers' legs)", pants: "Trousers (on the hips)", head: "Head (the animal)", tail: "Tail", hat: "Hat", acc: "Extra", props: "Something they hold" };
async function showPick(hit) {
  if (pick?.box) { scene.remove(pick.box); pick.box.dispose(); }
  pick = null;
  const el = $("#pick");
  if (!hit) { el.hidden = true; return; }
  const o = hit.object, part = o.userData.part, [kind, id] = part.split(":");
  const local = o.parent.worldToLocal(hit.point.clone());
  const f = (v) => v.toFixed(3).replace(/^-?0\.000$/, "0");
  pick = { box: new THREE.BoxHelper(o, "#24459A"), o };
  scene.add(pick.box);
  const mine = pick, { file, line } = await codeAt(part);
  if (pick !== mine) return;                               // clicked something else meanwhile
  const abs = `${root.replace(/\\/g, "/").replace(/\/$/, "")}/${file}`;
  el.innerHTML = `<button class="x" aria-label="Close">×</button>
    <b>${NAMES[kind] || kind}${id ? ` · ${esc(id)}` : ""}</b><br>
    <code>${esc(part)}</code> · <a href="vscode://file/${encodeURI(abs)}:${line}">open ${esc(file)}:${line} in VS Code</a><br>
    <span class="hint">You clicked at (x, y, z) = <code>${f(local.x)}, ${f(local.y)}, ${f(local.z)}</code> in its group, the numbers its code uses.
    This piece sits at <code>${f(o.position.x)}, ${f(o.position.y)}, ${f(o.position.z)}</code>.</span>`;
  el.hidden = false;
  el.querySelector(".x").onclick = () => showPick(null);
}

// ── Errors and status ──
function showError(title, e) {
  const msg = typeof e === "string" ? e : `${e?.message || e}\n\n${(e?.stack || "").split("\n").filter((l) => /\/__v\d+\/|https?:/.test(l)).slice(0, 8).join("\n").replace(/https?:\/\/[^/]+\/__v\d+\//g, "")}`;
  $("#error").innerHTML = `<b>:warning: ${esc(title)}</b>${esc(msg.trim())}\n\n<span style="color:#5B6070">The characters on screen are from the last version that worked. Fix it and save again.</span>`;
  $("#error").hidden = false;
  status(false, "Error · see below");
}
const hideError = () => { $("#error").hidden = true; };
function status(ok, text) { const s = $("#status"); s.className = ok ? "ok" : "off"; s.textContent = text; }

// ── Live: the server tells us when a file was saved ──
function connect() {
  const es = new EventSource("/__events");
  let first = true;
  es.addEventListener("hello", (e) => {
    root = JSON.parse(e.data).root;
    if (first) { first = false; return; }
    load("the server restarted");                     // files may have changed while it was down
  });
  es.addEventListener("change", (e) => {
    const { file, error } = JSON.parse(e.data);
    if (error) return showError(`${file} has a mistake (not loaded)`, error);
    load(file);
  });
  es.addEventListener("page", () => location.reload());
  es.onerror = () => status(false, "Server stopped: run npm run dev again");
}

// ── Every frame: poses, the propeller, the wings ──
const clock = new THREE.Clock();
let t = 0;
function tick() {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, clock.getDelta()) * (S.slow ? 0.25 : 1);
  t += dt;
  for (const x of chars) {
    const P = POSES[x.pose || S.pose] || POSES.stand;   // "All poses": each one its own
    const cur = P.walk ? M.C.walkPose(t * 9 + x.st.seed) : M.C.poseFor(P.act, P.pose, t, x.st.seed);
    x.c.props.book.visible = P.act === "read";
    x.c.props.spoon.visible = P.prop === "spoon";
    M.C.applyPose(x.c, cur, x.st, t, dt, { asleep: !!P.asleep, walking: !!P.walk });
  }
  pick?.box.update();
  controls.update();
  renderer.render(scene, camera);
  placeLabels();
}

resize();
await load();
frame();
connect();
tick();
