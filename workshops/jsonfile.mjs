// The data files the workshops edit (engine/content/assets/*.json…): read, change, written back the same way every time, so a
// file only changes where something changed. Used by engine/server.mjs (POST /__set, /__new).
// The way they're written: a setting per line; a list of things (parts, a layout) one per line; a colour setting one
// per line; something long (a mesh's points and faces) over several lines, its points x, y, z four to a line.
// Numbers to the millimetre (3 decimals).
import { readFile, writeFile } from "node:fs/promises";

const WIDTH = 120;
const num = (v) => {
  if (!Number.isFinite(v)) throw new Error("not a number");
  const r = Math.round(v * 1000) / 1000;
  return Object.is(r, -0) ? "0" : String(r);
};
const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
/** One value on one line: { "a": 1, "b": [1, 2] } */
export function inline(v, depth = 0) {
  if (depth > 8) throw new Error("too deep");
  if (typeof v === "number") return num(v);
  if (typeof v === "string") { if (v.length > 2000) throw new Error("text too long"); return JSON.stringify(v); }
  if (typeof v === "boolean" || v === null) return String(v);
  if (Array.isArray(v)) return `[${v.map((x) => inline(x, depth + 1)).join(", ")}]`;
  if (isObj(v)) {
    const e = Object.entries(v).filter(([, x]) => x !== undefined);
    return e.length ? `{ ${e.map(([k, x]) => `${JSON.stringify(k)}: ${inline(x, depth + 1)}`).join(", ")} }` : "{}";
  }
  throw new Error("unsupported value");
}
// a value at this indent, after `head` ("key": ) on its line: one line if it fits, else spread out
function block(v, ind, head = "", key = "", depth = 0) {
  const one = inline(v, depth);
  if (!v || typeof v !== "object" || (ind.length + head.length + one.length <= WIDTH && depth > 0)) return [`${ind}${head}${one}`];
  const inner = ind + "  ";
  if (isObj(v)) {
    const e = Object.entries(v).filter(([, x]) => x !== undefined);
    if (!e.length) return [`${ind}${head}{}`];
    const lines = e.map(([k, x]) => block(x, inner, `${JSON.stringify(k)}: `, k, depth + 1));
    return [`${ind}${head}{`, ...lines.map((l, i) => { l[l.length - 1] += i < lines.length - 1 ? "," : ""; return l; }).flat(), `${ind}}`];
  }
  if (!v.length) return [`${ind}${head}[]`];
  // a list of things: one per line
  if (v.every(isObj)) return [`${ind}${head}[`, ...v.map((x, i) => `${inner}${inline(x, depth + 1)}${i < v.length - 1 ? "," : ""}`), `${ind}]`];
  // points: x, y, z, four to a line
  const out = [`${ind}${head}[`];
  if (key === "verts" && v.every((x) => typeof x === "number")) {
    for (let i = 0; i < v.length; i += 12) {
      const pts = [0, 3, 6, 9].filter((k) => i + k < v.length).map((k) => v.slice(i + k, i + k + 3).map(num).join(", "));
      out.push(`${inner}${pts.join(",   ")}${i + 12 < v.length ? "," : ""}`);
    }
    return [...out, `${ind}]`];
  }
  // anything else: as many to a line as fit
  let line = "";
  const items = v.map((x) => inline(x, depth + 1));
  items.forEach((t, i) => {
    const s = t + (i < items.length - 1 ? "," : "");
    if (line && inner.length + line.length + 1 + s.length > WIDTH) { out.push(inner + line); line = ""; }
    line += (line ? " " : "") + s;
  });
  if (line) out.push(inner + line);
  return [...out, `${ind}]`];
}
/** The text of a data file. */
export const format = (data) => block(data, "").join("\n") + "\n";

export async function readJson(file) {
  return JSON.parse(await readFile(file, "utf8"));
}
/** Change these settings of a data file (null: take it out); a new one goes last. */
// (one file's saves take turns: two at once would each read it as it was, and the second would write over the first's, or
// into the middle of it)
const turns = new Map();
export function setJson(file, props) {
  const mine = (turns.get(file) || Promise.resolve()).catch(() => {}).then(async () => {
    const data = await readJson(file);
    for (const [k, v] of Object.entries(props)) {
      if (!/^\w+$/.test(k)) throw new Error(`bad name ${k}`);
      if (v === null) delete data[k]; else data[k] = v;
    }
    await writeFile(file, format(data));
    return data;
  });
  turns.set(file, mine);
  mine.finally(() => { if (turns.get(file) === mine) turns.delete(file); }).catch(() => {});
  return mine;
}
export const writeJson = (file, data) => writeFile(file, format(data));
