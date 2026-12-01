// What happy-dom leaves out that the controls use: pointer capture (a drag keeps its pointer).
const proto = globalThis.Element?.prototype;
if (proto) {
  proto.setPointerCapture ??= function () {};
  proto.releasePointerCapture ??= function () {};
  proto.hasPointerCapture ??= () => false;
}
