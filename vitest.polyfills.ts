// jsdom has no AnimationEvent, which makes React listen for `webkitAnimationEnd` instead of
// `animationend`. This file runs before any setup file imports react-dom.
if (typeof window !== "undefined" && !("AnimationEvent" in window)) {
  Object.defineProperty(window, "AnimationEvent", { value: class AnimationEvent extends Event {} });
}
