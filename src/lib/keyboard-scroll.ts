/**
 * Gently ensure a focused input is visible above the mobile software keyboard
 * by scrolling its nearest scrollable container (never `window`, which fights
 * iOS WKWebView's fixed body and causes viewport jumping while typing).
 */
function findScrollParent(el: HTMLElement): HTMLElement | null {
  let cur: HTMLElement | null = el.parentElement;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    const style = window.getComputedStyle(cur);
    const oy = style.overflowY;
    if ((oy === "auto" || oy === "scroll") && cur.scrollHeight > cur.clientHeight) {
      return cur;
    }
    cur = cur.parentElement;
  }
  return document.querySelector("main") as HTMLElement | null;
}

export function scrollIntoViewAboveKeyboard(el: HTMLElement, offsetTop = 80) {
  setTimeout(() => {
    try {
      // Only adjust if the user is still focused on this input
      if (document.activeElement !== el) return;

      const vv = window.visualViewport;
      const visibleTop = vv?.offsetTop ?? 0;
      const visibleBottom = visibleTop + (vv?.height ?? window.innerHeight);
      const rect = el.getBoundingClientRect();

      // If the input is already comfortably visible above the keyboard, don't move anything
      if (rect.top >= visibleTop + 16 && rect.bottom <= visibleBottom - 24) {
        return;
      }

      const container = findScrollParent(el);
      if (!container) return;

      const targetTop = visibleTop + offsetTop;
      const delta = rect.top - targetTop;
      if (Math.abs(delta) > 12) {
        container.scrollBy({ top: delta, behavior: "smooth" });
      }
    } catch {
      // Ignore if element detached
    }
  }, 320);
}
