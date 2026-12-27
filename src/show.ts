/**
 * Opens a window, with nothing in it chosen yet: nobody asked for its first button, which Safari would draw a frame
 * around, and the next key may be meant for the page.
 */
export const show = (box: HTMLDialogElement | null) => {
  box?.showModal();
  box?.focus();
};
