// Names, as the editor gave them: a typo says which name it probably meant and what there is.

const distance = (a, b) => {
  a = a.toLowerCase(); b = b.toLowerCase();
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const was = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = was;
    }
  }
  return row[b.length];
};

/** The closest of names to name (or null, when none is close). */
export function closest(name, names) {
  let best = null, d = Infinity;
  for (const n of names) {
    const e = distance(String(name), n);
    if (e < d) { d = e; best = n; }
  }
  return d <= Math.max(2, String(name).length / 3) ? best : null;
}

/** An error that helps: No lamp called "floorlamp". Did you mean "floorLamp"? Lamps here: … */
export function notFound(what, name, names) {
  const list = [...names], near = closest(name, list);   // (names may be an iterator: it can be gone through once)
  const shown = list.length > 24 ? `${list.slice(0, 24).join(", ")}… (${list.length})` : list.join(", ");
  return new Error(`No ${what} called "${name}".${near ? ` Did you mean "${near}"?` : ""} ${list.length ? `${what[0].toUpperCase()}${what.slice(1)}s here: ${shown}` : `There are no ${what}s here.`}`);
}
