// A panel's sections that fold: every <h2> bar in root opens and closes what follows it (up to the next bar), by a
// click on the bar. Which ones are closed is kept in this browser, by the bar's name ("Where", "Settings"…), so a
// closed "Where" stays closed for whatever is picked next. No markup needed: the panels stay plain h2 + their fields,
// and what Vue redraws is folded again as it comes.
const KEY = "editor-folds";
const shut = new Set((() => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } })());
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify([...shut])); } catch {} };
/** A bar's name: its own text, not its counts (<small>) or buttons. */
function nameOf(h) {
  let t = "";
  for (const n of h.childNodes) if (n.nodeType === 3 || (n.nodeType === 1 && !["SMALL", "BUTTON", "SELECT", "INPUT", "LABEL"].includes(n.tagName))) t += n.textContent;
  return t.replace(/\s+/g, " ").trim();
}

export function foldable(root) {
  let queued = 0;
  function apply() {
    queued = 0;
    for (const h of root.querySelectorAll("h2")) {
      const name = nameOf(h);
      if (!name) continue;
      const off = shut.has(name);
      h.classList.add("fold");
      h.classList.toggle("shut", off);
      for (let n = h.nextElementSibling; n && n.tagName !== "H2"; n = n.nextElementSibling) n.toggleAttribute("data-folded", off);
    }
  }
  const later = () => { if (!queued) queued = requestAnimationFrame(apply); };
  root.addEventListener("click", (e) => {
    const h = e.target.closest("h2");
    if (!h || !root.contains(h) || e.target.closest("button, input, select, a, label")) return;
    const name = nameOf(h);
    if (!name) return;
    if (shut.has(name)) shut.delete(name); else shut.add(name);
    keep(); apply();
  });
  const watcher = new MutationObserver(later);
  watcher.observe(root, { childList: true, subtree: true, characterData: true });
  apply();
  return () => { watcher.disconnect(); cancelAnimationFrame(queued); };
}
