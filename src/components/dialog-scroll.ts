export function syncDialogScroll() {
  const open = document.querySelector("dialog[open]") !== null;
  document.documentElement.toggleAttribute("data-dialog-open", open);
}
