import { describe, expect, it } from "vitest";
import { LAVA_API_ORIGIN } from "./client";
import { lavaApiOrigin } from "./origin";

describe("lavaApiOrigin", () => {
  it("is lava's own when unset or blank", () => {
    expect(lavaApiOrigin(undefined)).toBe(LAVA_API_ORIGIN);
    expect(lavaApiOrigin("  ")).toBe(LAVA_API_ORIGIN);
  });

  it("takes an https origin or a loopback http one, origin only", () => {
    expect(lavaApiOrigin("https://example.test/path")).toBe("https://example.test");
    expect(lavaApiOrigin("http://127.0.0.1:4175")).toBe("http://127.0.0.1:4175");
    expect(lavaApiOrigin("http://localhost:4175/")).toBe("http://localhost:4175");
  });

  it("refuses plain http elsewhere and anything unparsable", () => {
    expect(lavaApiOrigin("http://example.test")).toBe(LAVA_API_ORIGIN);
    expect(lavaApiOrigin("not a url")).toBe(LAVA_API_ORIGIN);
    expect(lavaApiOrigin("ftp://localhost")).toBe(LAVA_API_ORIGIN);
  });
});
