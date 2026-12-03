import { registerSW } from "virtual:pwa-register";
import { t } from "../i18n";
import type { Notifier } from "./notification";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/**
 * Registers the service worker (offline support) and wires the update prompt and the
 * optional "Install app" button. Browsers without install prompts (Safari, Firefox)
 * simply never show the button; Safari users can still Add to Home Screen.
 */
export function setUpPwa(notifier: Notifier, installButton: HTMLButtonElement | null, onInstalled?: () => void): void {
  if (!("serviceWorker" in navigator)) return;

  const updateSW = registerSW({
    onNeedRefresh() {
      notifier.show(t("toast.updateReady"), { label: t("toast.reload"), onClick: () => void updateSW(true) });
    },
    onOfflineReady() {
      notifier.show(t("toast.offlineReady"));
    },
  });

  if (!installButton) return;
  let deferred: BeforeInstallPromptEvent | null = null;

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    installButton.hidden = false;
  });

  installButton.addEventListener("click", async () => {
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice;
    deferred = null;
    installButton.hidden = true;
  });

  window.addEventListener("appinstalled", () => {
    onInstalled?.();
    deferred = null;
    installButton.hidden = true;
  });
}
