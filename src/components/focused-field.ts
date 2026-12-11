/** Android can resize its WebView for the keyboard after the browser's initial focus scroll. */
export function keepFocusedFieldVisible() {
  const viewport = window.visualViewport;
  let frame = 0;
  const reveal = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const field = document.activeElement;
      if (!(field instanceof HTMLElement) || !(
        field.isContentEditable || field instanceof HTMLTextAreaElement && !field.readOnly ||
        field instanceof HTMLInputElement && !field.readOnly && /^(text|search|email|url|password|tel|number)$/.test(field.type)
      )) return;
      const top = viewport?.offsetTop ?? 0;
      const bottom = top + (viewport?.height ?? window.innerHeight);
      const bounds = field.getBoundingClientRect();
      if (bounds.top < top || bounds.bottom > bottom) {
        field.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
    });
  };
  window.addEventListener("resize", reveal);
  viewport?.addEventListener("resize", reveal);
  document.addEventListener("focusin", reveal);
  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("resize", reveal);
    viewport?.removeEventListener("resize", reveal);
    document.removeEventListener("focusin", reveal);
  };
}
