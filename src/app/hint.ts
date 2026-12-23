// Use the browser's top layer so scrollable sidebars and map dialogs don't clip hints.
export function showHint(box: HTMLElement, anchor: DOMRect) {
  if (!box.isConnected || !box.showPopover) return;
  if (!box.matches(":popover-open")) box.showPopover();
  const left = anchor.left + (anchor.width - box.offsetWidth) / 2;
  const above = anchor.top - box.offsetHeight - 8;
  const top = above >= 8 ? above : anchor.bottom + 8;
  box.style.left =
    Math.max(8, Math.min(left, window.innerWidth - box.offsetWidth - 8)) + "px";
  box.style.top =
    Math.max(8, Math.min(top, window.innerHeight - box.offsetHeight - 8)) +
    "px";
}
