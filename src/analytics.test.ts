import { describe, expect, it, vi } from "vitest";
import { createAnalytics, type AnalyticsEnv } from "./analytics";

function env(over: Partial<AnalyticsEnv["navigator"]> = {}) {
  const store = new Map<string, string>();
  const send = vi.fn();
  const e: AnalyticsEnv = {
    navigator: { doNotTrack: null, ...over },
    location: { origin: "https://palettes.example", pathname: "/app/" },
    storage: {
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => void store.set(k, v),
      removeItem: (k) => void store.delete(k),
    },
    send,
  };
  return { e, send };
}

describe("analytics", () => {
  it("does nothing unless a domain is configured", () => {
    const { e, send } = env();
    const a = createAnalytics({}, e);
    a.pageview();
    a.track({ name: "Save" });
    expect(a.configured).toBe(false);
    expect(send).not.toHaveBeenCalled();
  });

  it("sends Plausible events without the query string", () => {
    const { e, send } = env();
    const a = createAnalytics({ domain: "palettes.example" }, e);
    a.pageview();
    a.track({ name: "Export", props: { format: "tailwind4" } });
    expect(send).toHaveBeenCalledTimes(2);
    const [url, body] = send.mock.calls[1]!;
    expect(url).toBe("https://plausible.io/api/event");
    expect(JSON.parse(body)).toEqual({
      name: "Export",
      url: "https://palettes.example/app/",
      domain: "palettes.example",
      props: { format: "tailwind4" },
    });
    expect(JSON.parse(send.mock.calls[0]![1])).not.toHaveProperty("props");
  });

  it("supports a self-hosted endpoint", () => {
    const { e, send } = env();
    createAnalytics({ domain: "x.test", endpoint: "https://stats.example.org/" }, e).pageview();
    expect(send.mock.calls[0]![0]).toBe("https://stats.example.org/api/event");
  });

  it.each([
    ["Do Not Track", { doNotTrack: "1" }],
    ["Global Privacy Control", { globalPrivacyControl: true }],
  ])("respects %s", (_label, nav) => {
    const { e, send } = env(nav);
    const a = createAnalytics({ domain: "x.test" }, e);
    a.pageview();
    expect(a.enabled).toBe(false);
    expect(send).not.toHaveBeenCalled();
  });

  it("lets the user switch it off and on again", () => {
    const { e, send } = env();
    const a = createAnalytics({ domain: "x.test" }, e);
    a.setUserEnabled(false);
    a.pageview();
    expect(send).not.toHaveBeenCalled();
    a.setUserEnabled(true);
    a.pageview();
    expect(send).toHaveBeenCalledTimes(1);
  });
});
