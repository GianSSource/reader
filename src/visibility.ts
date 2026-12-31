// WebView2 can keep document.hidden false when its host window is minimized.
let minimized = false;
export const backgrounded = () => minimized || document.hidden;
let previous = backgrounded();
function changed() {
  const current = backgrounded();
  if (previous === current) return;
  previous = current;
  document.dispatchEvent(new Event("yachay-visibility"));
}
document.addEventListener("visibilitychange", changed);
window.addEventListener("yachay-minimized", () => {
  minimized = true;
  changed();
});
window.addEventListener("yachay-restored", () => {
  minimized = false;
  changed();
});
