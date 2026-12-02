# Scene stats

A plugin of the Cat engine's editor that is only a button: **Stats**, by Rehearse when a scene is open, says what the
scene holds in the status line ("12 walls · 5 rooms · 40 things · 2 people"). It has no engine part.

It's the smallest a plugin can be: `package.json` says it's one (`catEngine`: its label, icon, what it does, its
frontend), and `editor/index.js` puts one button in the `top-bar` menu. Copy this folder to start one of your own;
see [docs/plugins.md](../../docs/plugins.md).
