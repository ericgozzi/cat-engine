// What the start screen may ask the app (main.mjs): its version and recent projects, a new project, a folder to open.
// The editor's own pages get only the window's bar from here (titleBar, menu): the rest they ask their project's server,
// as in a browser.
const { contextBridge, ipcRenderer, webUtils } = require("electron");

contextBridge.exposeInMainWorld("catEngine", {
  info: () => ipcRenderer.invoke("start:info"),
  newProject: () => ipcRenderer.invoke("start:new"),
  openFolder: () => ipcRenderer.invoke("start:openFolder"),
  open: (folder) => ipcRenderer.invoke("start:open", folder),
  forget: (folder) => ipcRenderer.invoke("start:forget", folder),
  reveal: (folder) => ipcRenderer.invoke("start:reveal", folder),
  docs: () => ipcRenderer.invoke("start:docs"),
  pathOf: (file) => webUtils.getPathForFile(file),   // (a folder dropped on the window)
  // the window's bar (the editor's too): its buttons in the page's colours (→ true: the page draws the bar), the menu
  titleBar: (o) => ipcRenderer.invoke("win:titleBar", o),
  menu: (x, y) => ipcRenderer.invoke("win:menu", { x, y }),
});
