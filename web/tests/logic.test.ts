import { describe, expect, it } from "vitest";
import { breadcrumbs, isActive, NAV } from "@/lib/nav";
import { canRequestRender, canReview, postStatus } from "@/lib/status";
import { safeUrl, shortId, timeAgo } from "@/lib/format";
import { dayKey, monthGrid, parseMonth, shiftMonth } from "@/lib/calendar";

describe("navigation", () => {
  it("has the ten sections in order", () => {
    expect(NAV.map((n) => n.label)).toEqual([
      "Overview", "AI Agent Studio", "Content Opportunities", "Script Studio", "Video Studio",
      "Approval Queue", "Publishing Calendar", "Analytics", "Integrations", "Settings",
    ]);
  });
  it("marks only the matching section active", () => {
    expect(isActive("/", "/")).toBe(true);
    expect(isActive("/approvals", "/")).toBe(false);
    expect(isActive("/approvals/abc", "/approvals")).toBe(true);
    expect(isActive("/agentx", "/agent")).toBe(false);
  });
  it("builds breadcrumbs for detail pages", () => {
    expect(breadcrumbs("/approvals/abc").map((c) => c.label)).toEqual(["Approval Queue", "Detail"]);
  });
});

describe("status rules", () => {
  it("only awaiting_approval is reviewable", () => {
    expect(canReview("awaiting_approval")).toBe(true);
    for (const s of ["approved", "render_queued", "blocked", "uploaded_private"]) expect(canReview(s)).toBe(false);
  });
  it("blocks renders for blocked or busy posts", () => {
    expect(canRequestRender("checked", true)).toBe(true);
    expect(canRequestRender("blocked", true)).toBe(false);
    expect(canRequestRender("render_queued", true)).toBe(false);
    expect(canRequestRender("checked", false)).toBe(false);
  });
  it("labels unknown statuses readably", () => {
    expect(postStatus("something_new").label).toBe("Something new");
    expect(postStatus("uploaded_private").label).toContain("private");
  });
});

describe("formatting", () => {
  it("only allows http(s) links", () => {
    expect(safeUrl("https://youtube.com/watch?v=1")).toBe("https://youtube.com/watch?v=1");
    expect(safeUrl("javascript:alert(1)")).toBeNull();
    expect(safeUrl(null)).toBeNull();
  });
  it("shortens ids and relative times", () => {
    expect(shortId("ad913017-0106-461c")).toBe("ad913017");
    const now = new Date("2026-11-11T12:00:00Z");
    expect(timeAgo("2026-11-11T10:00:00Z", now)).toBe("2 hours ago");
    expect(timeAgo("2026-11-11T11:59:50Z", now)).toBe("just now");
  });
});

describe("calendar", () => {
  it("starts weeks on Monday", () => {
    const cells = monthGrid(2026, 10); // November 2026 starts on a Sunday
    expect(cells.slice(0, 7)).toEqual([null, null, null, null, null, null, "2026-11-01"]);
    expect(cells.length % 7).toBe(0);
  });
  it("uses the workspace time zone for the day", () => {
    expect(dayKey("2026-11-11T23:30:00Z", "Europe/London")).toBe("2026-11-11");
    expect(dayKey("2026-11-11T23:30:00Z", "Asia/Kolkata")).toBe("2026-11-12");
  });
  it("parses and shifts months safely", () => {
    expect(parseMonth("2026-13", new Date("2026-11-11T00:00:00Z"), "UTC")).toEqual({ year: 2026, month: 10 });
    expect(shiftMonth(2026, 11, 1)).toBe("2027-01");
  });
});
