/**
 * Privacy-respecting usage statistics via Plausible's Events API (cookieless, no personal
 * data). Completely inert unless the build sets VITE_PLAUSIBLE_DOMAIN. Even then, nothing
 * is sent when the visitor has Do Not Track or Global Privacy Control on, or has switched
 * statistics off in the footer.
 *
 * Only coarse, feature-level events are recorded: never colours, palette names or URLs
 * with palette data (the query string is stripped).
 */

export type AnalyticsEvent =
  | { name: "Export"; props: { format: string } }
  | { name: "Import"; props: { source: "image" | "codes"; use: "base" | "all" } }
  | { name: "Save" }
  | { name: "Harmony"; props: { type: string } }
  | { name: "Model"; props: { model: string } }
  | { name: "Vision"; props: { type: string } }
  | { name: "Install" };

export interface AnalyticsConfig {
  readonly domain?: string | undefined;
  readonly endpoint?: string | undefined;
}

const OPT_OUT_KEY = "colour-palette:analytics-off";

export interface Analytics {
  /** True when the build is configured to send statistics at all. */
  readonly configured: boolean;
  /** True when events will actually be sent right now. */
  readonly enabled: boolean;
  setUserEnabled(on: boolean): void;
  pageview(): void;
  track(event: AnalyticsEvent): void;
}

export interface AnalyticsEnv {
  readonly navigator: Pick<Navigator, "doNotTrack"> & { globalPrivacyControl?: boolean; sendBeacon?: Navigator["sendBeacon"] };
  readonly location: Pick<Location, "origin" | "pathname">;
  readonly storage: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null;
  readonly send: (url: string, body: string) => void;
}

/** True if the visitor has asked not to be tracked by any standard signal. */
export function browserOptedOut(nav: AnalyticsEnv["navigator"]): boolean {
  return nav.doNotTrack === "1" || nav.globalPrivacyControl === true;
}

export function createAnalytics(config: AnalyticsConfig, env: AnalyticsEnv): Analytics {
  const domain = config.domain?.trim();
  const endpoint = (config.endpoint?.trim() || "https://plausible.io").replace(/\/+$/, "") + "/api/event";
  const configured = Boolean(domain);
  const userOff = (): boolean => {
    try {
      return env.storage?.getItem(OPT_OUT_KEY) === "1";
    } catch {
      return false;
    }
  };
  const enabled = (): boolean => configured && !browserOptedOut(env.navigator) && !userOff();

  const send = (name: string, props?: Record<string, string>): void => {
    if (!enabled()) return;
    // Path only: palettes live in the query string and are never sent.
    const url = env.location.origin + env.location.pathname;
    env.send(endpoint, JSON.stringify({ name, url, domain, ...(props ? { props } : {}) }));
  };

  return {
    configured,
    get enabled() {
      return enabled();
    },
    setUserEnabled(on) {
      try {
        if (on) env.storage?.removeItem(OPT_OUT_KEY);
        else env.storage?.setItem(OPT_OUT_KEY, "1");
      } catch {
        // Non-essential.
      }
    },
    pageview: () => send("pageview"),
    track: (event) => send(event.name, "props" in event ? event.props : undefined),
  };
}

/** The real browser environment. sendBeacon posts text/plain, which the Events API accepts. */
export function browserAnalytics(): Analytics {
  let storage: Storage | null = null;
  try {
    storage = localStorage;
  } catch {
    storage = null;
  }
  return createAnalytics(
    { domain: import.meta.env.VITE_PLAUSIBLE_DOMAIN, endpoint: import.meta.env.VITE_PLAUSIBLE_ENDPOINT },
    {
      navigator: navigator as AnalyticsEnv["navigator"],
      location,
      storage,
      send: (url, body) => {
        if (navigator.sendBeacon?.(url, body)) return;
        void fetch(url, { method: "POST", body, keepalive: true }).catch(() => undefined);
      },
    },
  );
}
