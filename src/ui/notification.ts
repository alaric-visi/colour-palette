export interface ToastAction {
  readonly label: string;
  onClick(): void;
}

export interface Notifier {
  show(message: string, action?: ToastAction): void;
}

/**
 * Toast notifications. With an action (e.g. Undo) the toast stays longer and the
 * button is focusable; the message is announced through the container's live region.
 */
export function createNotifier(container: HTMLElement, textEl: HTMLElement, durationMs = 2400): Notifier {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let actionBtn: HTMLButtonElement | null = null;

  const hide = (): void => {
    container.classList.remove("show", "has-action");
    actionBtn?.remove();
    actionBtn = null;
  };

  return {
    show(message, action) {
      clearTimeout(timer);
      actionBtn?.remove();
      actionBtn = null;
      textEl.textContent = message;
      if (action) {
        actionBtn = document.createElement("button");
        actionBtn.type = "button";
        actionBtn.className = "toast-action";
        actionBtn.textContent = action.label;
        actionBtn.addEventListener("click", () => {
          action.onClick();
          hide();
        });
        container.append(actionBtn);
      }
      container.classList.toggle("has-action", Boolean(action));
      container.classList.add("show");
      timer = setTimeout(hide, action ? 7000 : durationMs);
    },
  };
}
