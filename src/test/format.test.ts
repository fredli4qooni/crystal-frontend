import { describe, expect, it } from "vitest";
import {
  formatAppealStatusLabel,
  formatDecimal,
  formatMs,
  formatPercent,
  formatRoleLabel,
  formatShortId,
  getInitials,
} from "../lib/format";

describe("format helpers", () => {
  it("memformat persen, desimal, dan milidetik secara konsisten", () => {
    expect(formatPercent(0.2212, 2)).toBe("22.12%");
    expect(formatDecimal(0.123456, 4)).toBe("0.1235");
    expect(formatMs(12.345, 2)).toBe("12.35 ms");
    expect(formatPercent(null)).toBe("-");
  });

  it("memetakan peran, status banding, ID singkat, dan inisial", () => {
    expect(formatRoleLabel("frontliner")).toBe("Frontliner");
    expect(formatRoleLabel("reviewer")).toBe("Credit Reviewer");
    expect(formatRoleLabel("admin")).toBe("Admin MLOps");
    expect(formatAppealStatusLabel("PENDING")).toBe("Menunggu Tinjauan");
    expect(formatShortId("abcdefghijklmno", 8)).toBe("abcdefgh");
    expect(getInitials("Administrator MLOps")).toBe("AM");
  });
});
