import { describe, expect, it } from "vitest";
import {
  GATEKEEPER_APP_ROUTES,
  gatekeeperAppCanReportConnections,
  MAX_GATEKEEPER_APP_CONNECTIONS,
  MAX_GATEKEEPER_APP_CONNECTION_TEXT_LENGTH,
  MAX_GATEKEEPER_APP_PROMPT_LENGTH,
  normalizeGatekeeperAppPrompt,
  parseGatekeeperAppConnections,
  parseGatekeeperAppRoute,
  parseWorkflowRouteState,
  parsePropertyRouteState,
  parsePropertyGuideTarget,
  parseGuideSourceUrl,
  parseGatekeeperAppWorkspaceTarget,
  parseGatekeeperAppSidebar,
  GATEKEEPER_APP_SIDEBAR,
} from "./gatekeeperAppNavigation";

const WORKSPACE_ID = "a".repeat(64);

// LIS-307 failure 9: the sidebar report comes from a sandboxed app and is untrusted.
describe("parseGatekeeperAppSidebar", () => {
  it("keeps known ids in the host's order and drops everything else", () => {
    expect(parseGatekeeperAppSidebar({
      access: "active",
      top: ["calendar", "properties", "home", "evil", "home"],
      sections: [
        { id: "sales", items: ["new-leads", "javascript:alert(1)"], open: false },
        { id: "finance", items: ["finance-pnl", "finance-invoices", "new-leads"], open: true, route: "https://evil.example" },
        { id: "made-up", items: ["x"], open: true },
        { id: "finance", items: [], open: false },
      ],
    })).toEqual({
      access: "active",
      top: ["home", "properties", "calendar"],
      sections: [
        { id: "finance", items: ["finance-invoices", "finance-pnl"], open: true },
        { id: "sales", items: ["new-leads"], open: false },
      ],
    });
  });

  it("exposes top-level Calendar route in allowlist and top sidebar order (LIS-851)", () => {
    expect(GATEKEEPER_APP_ROUTES.calendar).toBe("/calendar");
    expect(parseGatekeeperAppRoute("calendar")).toBe("calendar");
    expect(GATEKEEPER_APP_SIDEBAR.top).toEqual(["home", "ask-bifana", "properties", "calendar"]);
  });

  it("keeps Upkeep's Cleaning calendar to Upkeep, before Onboarding (LIS-510)", () => {
    expect(parseGatekeeperAppSidebar({ access: "active", top: [], sections: [
      { id: "upkeep", items: ["onboarding", "cleaning-calendar"], open: true },
      { id: "finance", items: ["cleaning-calendar"], open: false },
    ] }).sections).toEqual([
      { id: "finance", items: [], open: false },
      { id: "upkeep", items: ["cleaning-calendar", "onboarding"], open: true },
    ]);
    expect(GATEKEEPER_APP_SIDEBAR.sections.upkeep.items["cleaning-calendar"]).toBe("upkeep/cleaning-calendar");
    expect(GATEKEEPER_APP_ROUTES["upkeep/cleaning-calendar"]).toBe("/upkeep/cleaning-calendar");
  });

  it("keeps Automations to Admin, after Workflows (LIS-691)", () => {
    expect(parseGatekeeperAppSidebar({ access: "active", top: [], sections: [
      { id: "admin", items: ["admin-connections", "admin-automations", "admin-workflows"], open: false },
      { id: "finance", items: ["admin-automations"], open: false },
    ] }).sections).toEqual([
      { id: "finance", items: [], open: false },
      { id: "admin", items: ["admin-workflows", "admin-automations", "admin-connections"], open: false },
    ]);
    expect(GATEKEEPER_APP_SIDEBAR.sections.admin.items["admin-automations"]).toBe("automations");
    expect(GATEKEEPER_APP_ROUTES.automations).toBe("/automations");
    expect(parseGatekeeperAppRoute("automations")).toBe("automations");
  });

  it("treats anything but a literal true as closed", () => {
    expect(parseGatekeeperAppSidebar({ access: "active", top: [], sections: [{ id: "upkeep", items: [], open: "yes" }] })
      .sections).toEqual([{ id: "upkeep", items: [], open: false }]);
  });

  it("rejects malformed or oversized reports outright", () => {
    for (const value of [null, [], "active", { access: "admin" }, { access: "active", top: "home" },
      { access: "active", sections: Array.from({ length: 13 }, () => ({ id: "sales" })) },
      { access: "active", sections: [{ id: "sales", items: Array.from({ length: 13 }, () => "new-leads") }] }]) {
      expect(() => parseGatekeeperAppSidebar(value)).toThrow(TypeError);
    }
  });

  it("only routes to allowlisted app routes", () => {
    const routes = new Set(Object.keys(GATEKEEPER_APP_ROUTES));
    for (const section of Object.values(GATEKEEPER_APP_SIDEBAR.sections)) {
      expect(routes.has(section.landing)).toBe(true);
      for (const route of Object.values(section.items)) expect(routes.has(route)).toBe(true);
    }
  });
});

describe("guide navigation targets", () => {
  it("accepts canonical property identity only", () => {
    expect(parsePropertyGuideTarget("P9004")).toBe("P9004");
    for (const value of [null, {}, "p9004", "P9004/../admin", "P9004&P9005", "P12345", "Avenida apartment"]) {
      expect(() => parsePropertyGuideTarget(value)).toThrow("Invalid property guide target");
    }
  });
  it.each(["https://www.notion.so/fixture-guide", "https://app.notion.com/fixture-revision", "https://slack.com/archives/C12345678/p1780000000000000", "https://lisbeyond.slack.com/archives/C12345678/p1780000000000000", "https://lisbeyondsf2025.my.salesforce.com/lightning/r/Property__c/a0P000000000001AAA/view", "https://lisbeyondsf2025.my.salesforce.com/lightning/r/Lead/00Q000000000001AAA/view", "https://drive.google.com/drive/folders/fixture", "https://docs.google.com/document/d/fixture/edit", "https://lisbeyondsf2025.lightning.force.com/lightning/r/Property__c/a0P000000000001AAA/view", "https://dashboard.hostaway.com/listing/123456", "https://www.airbnb.com/rooms/123456", "https://www.booking.com/hotel/pt/fixture.html", "https://new.infraspeak.com/locations/123", "https://www.google.com/maps?q=38.720000,-9.140000", "https://maps.app.goo.gl/fixture"])("accepts a governed source %s", value => {
    expect(parseGuideSourceUrl(value)).toBe(value);
  });
  it.each([null, {}, "javascript:alert(1)", "http://www.notion.so/page", "https://notion.so.evil.test/page", "https://evil.test/page", "https://user@notion.so/page", "https://notion.so:8443/page", "https://slack.com/redirect?url=https://evil.test", "https://other.my.salesforce.com/lightning/r/Lead/00Q/view", "https://lisbeyondsf2025.my.salesforce.com.evil.test/page", "http://lisbeyondsf2025.my.salesforce.com/page", "https://lisbeyondsf2025.my.salesforce.com:8443/page", "https://google.com/url?q=https://evil.test", "https://drive.google.com.evil.test/file", "https://user@docs.google.com/document/d/x", "https://www.google.com/search?q=fixture", "https://maps.google.com/url?q=https://evil.test", "https://www.google.com/mapsevil", "https://dashboard.hostaway.com.evil.test/x", "https://www.notion.so/" + "x".repeat(2000)])("rejects an unsupported source %s", value => {
    expect(() => parseGuideSourceUrl(value)).toThrow("Invalid guide source link");
  });
});

const VALID_CONNECTION = {
  id: "hostaway",
  name: "Hostaway",
  state: "live",
  detail: "Live",
} as const;

describe("gatekeeperAppCanReportConnections", () => {
  it("allows only the Lisbeyond app to publish host-rail status", () => {
    expect(gatekeeperAppCanReportConnections("lisbeyond")).toBe(true);
    expect(gatekeeperAppCanReportConnections("scheduler")).toBe(false);
    expect(gatekeeperAppCanReportConnections("context")).toBe(false);
  });
});

describe("parseGatekeeperAppConnections", () => {
  it("accepts and reduces a valid connection list", () => {
    expect(parseGatekeeperAppConnections([
      { ...VALID_CONNECTION, ignored: true },
      { id: "salesforce", name: "Salesforce", state: "partial", detail: "Needs access" },
      { id: "notion", name: "Notion", state: "off", detail: "Not connected" },
    ])).toEqual([
      VALID_CONNECTION,
      { id: "salesforce", name: "Salesforce", state: "partial", detail: "Needs access" },
      { id: "notion", name: "Notion", state: "off", detail: "Not connected" },
    ]);
  });

  it.each([
    null,
    {},
    "hostaway",
    Array.from({ length: MAX_GATEKEEPER_APP_CONNECTIONS + 1 }, () => VALID_CONNECTION),
  ])("rejects a non-list or oversized list: %s", (value) => {
    expect(() => parseGatekeeperAppConnections(value)).toThrow(
      "Invalid gatekeeper app connection report",
    );
  });

  it.each([
    {},
    { ...VALID_CONNECTION, id: undefined },
    { ...VALID_CONNECTION, id: "Hostaway" },
    { ...VALID_CONNECTION, id: "hostaway/calendar" },
    { ...VALID_CONNECTION, id: "x".repeat(MAX_GATEKEEPER_APP_CONNECTION_TEXT_LENGTH + 1) },
    { ...VALID_CONNECTION, name: "" },
    { ...VALID_CONNECTION, name: "x".repeat(MAX_GATEKEEPER_APP_CONNECTION_TEXT_LENGTH + 1) },
    { ...VALID_CONNECTION, state: "stale" },
    { ...VALID_CONNECTION, detail: "" },
    { ...VALID_CONNECTION, detail: "x".repeat(MAX_GATEKEEPER_APP_CONNECTION_TEXT_LENGTH + 1) },
  ])("rejects an invalid row: %s", (row) => {
    expect(() => parseGatekeeperAppConnections([row])).toThrow(
      "Invalid gatekeeper app connection report",
    );
  });
});

describe("parseGatekeeperAppWorkspaceTarget", () => {
  it("accepts a workspace ID with an optional gadget", () => {
    expect(parseGatekeeperAppWorkspaceTarget(WORKSPACE_ID, undefined)).toEqual({
      workspaceId: WORKSPACE_ID,
    });
    expect(parseGatekeeperAppWorkspaceTarget(WORKSPACE_ID, 0)).toEqual({
      workspaceId: WORKSPACE_ID,
      gadgetId: 0,
    });
  });

  it.each([
    ["", undefined],
    ["../admin", undefined],
    [WORKSPACE_ID.toUpperCase(), undefined],
    [`${WORKSPACE_ID}a`, undefined],
    [WORKSPACE_ID, -1],
    [WORKSPACE_ID, 1.5],
    [WORKSPACE_ID, 9_007_199_254_740_992],
    [WORKSPACE_ID, "1"],
  ])("rejects (%s, %s)", (workspaceId, gadgetId) => {
    expect(() => parseGatekeeperAppWorkspaceTarget(workspaceId, gadgetId)).toThrow(
      "Invalid gatekeeper app workspace target",
    );
  });
});

describe("normalizeGatekeeperAppPrompt", () => {
  it("trims a bounded visible prompt", () => {
    expect(normalizeGatekeeperAppPrompt("  Set up a daily brief.  ")).toBe("Set up a daily brief.");
  });

  it("rejects empty and oversized prompts", () => {
    expect(() => normalizeGatekeeperAppPrompt("   ")).toThrow("cannot be empty");
    expect(() =>
      normalizeGatekeeperAppPrompt("x".repeat(MAX_GATEKEEPER_APP_PROMPT_LENGTH + 1)),
    ).toThrow("too long");
  });
});

describe("parseGatekeeperAppRoute", () => {
  it.each(Object.keys(GATEKEEPER_APP_ROUTES))("accepts %s", (route) => {
    expect(parseGatekeeperAppRoute(route)).toBe(route);
  });

  it.each([
    "",
    "/admin",
    "../properties",
    "portfolio/../admin",
    "portfolio/business-pulse?refresh=1",
    "portfolio/business-pulse#report",
    "portfolio%2Fbusiness-pulse",
    "portfolio/unknown",
    "sales/../admin",
    "sales/new-leads?write=1",
    "https://example.com",
    null,
    1,
  ])(
    "rejects %s",
    (route) => {
      expect(() => parseGatekeeperAppRoute(route)).toThrow(
        "Invalid gatekeeper app route",
      );
    },
  );
});

describe("workflow URL state", () => {
  it("retains the bounded pending invoice deep link and drops unrelated state", () => {
    expect(parseWorkflowRouteState({ workflow: "renovations-invoice-intake", tab: "invoices", status: "awaiting_approval", item: "item-123_abc", token: "private", url: "https://evil.example" })).toEqual({ workflow: "renovations-invoice-intake", tab: "invoices", status: "awaiting_approval", item: "item-123_abc" });
  });
  it.each(["to_review", "decided", "needs_help"] as const)("retains the reviewed invoice view %s", status => {
    expect(parseWorkflowRouteState({ workflow: "renovations-invoice-intake", tab: "invoices", status }))
      .toEqual({ workflow: "renovations-invoice-intake", tab: "invoices", status });
  });
  it.each(["payments", "paid"] as const)("retains the %s tab across a reload (LIS-289)", tab => {
    expect(parseWorkflowRouteState({ workflow: "renovations-invoice-intake", tab }))
      .toEqual({ workflow: "renovations-invoice-intake", tab });
  });
  it("drops invalid, oversized and array values without accepting another path", () => {
    expect(parseWorkflowRouteState({ workflow: "../../settings", tab: "admin", status: ["approved"], item: "x".repeat(201) })).toEqual({});
    expect(parseWorkflowRouteState(null)).toEqual({});
    expect(parseWorkflowRouteState({ item: "<script>" })).toEqual({});
  });
});

describe("property URL state", () => {
  it.each(["guide", "feedback", "reviews"])("normalizes a bounded %s property workspace deep link", tab => {
    expect(parsePropertyRouteState({
      property: " p0478 ",
      tab,
      q: "river",
      service: "property_management",
      region: "Lisbon",
      status: "active",
      scroll: "620",
      token: "private",
    })).toEqual({
      property: "P0478",
      tab,
      q: "river",
      service: "property_management",
      region: "Lisbon",
      status: "active",
      scroll: 620,
    });
  });

  it("retains an invalid marker across repeated boundary validation", () => {
    const once = parsePropertyRouteState({ property: "../../settings", tab: "activity" });
    expect(once).toEqual({ invalidProperty: "../../SETTINGS", tab: "activity" });
    expect(parsePropertyRouteState(once)).toEqual(once);
  });

  it("drops oversized and unsupported filter state", () => {
    expect(parsePropertyRouteState({
      property: "P12345",
      tab: "admin",
      q: "x".repeat(101),
      service: "finance",
      region: "x".repeat(101),
      status: "deleted",
      scroll: -1,
    })).toEqual({ invalidProperty: "P12345" });
  });
});
