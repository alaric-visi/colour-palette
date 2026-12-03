export interface Modal {
  /** Opens the dialog; focus goes to `focusTarget` if given, otherwise the close button. */
  open(focusTarget?: HTMLElement | null): void;
  close(): void;
  readonly isOpen: boolean;
}

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

/**
 * Accessible modal: closes on Escape, backdrop click or the close button;
 * traps Tab focus inside the dialog and restores focus to the trigger on close.
 */
export function createModal(overlay: HTMLElement, closeButton: HTMLElement): Modal {
  let returnFocusTo: HTMLElement | null = null;
  let isOpen = false;

  const close = (): void => {
    if (!isOpen) return;
    isOpen = false;
    overlay.classList.remove("active");
    overlay.hidden = true;
    document.body.style.overflow = "";
    document.removeEventListener("keydown", onKeyDown);
    returnFocusTo?.focus();
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.key === "Escape") {
      close();
      return;
    }
    if (e.key !== "Tab") return;
    const focusable = Array.from(overlay.querySelectorAll<HTMLElement>(FOCUSABLE));
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first || !last) return;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const open = (focusTarget?: HTMLElement | null): void => {
    if (isOpen) return;
    isOpen = true;
    returnFocusTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    overlay.hidden = false;
    // Let the browser apply display before adding the class so the transition runs.
    requestAnimationFrame(() => overlay.classList.add("active"));
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKeyDown);
    (focusTarget ?? closeButton).focus();
  };

  closeButton.addEventListener("click", close);
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) close();
  });

  return {
    open,
    close,
    get isOpen() {
      return isOpen;
    },
  };
}
