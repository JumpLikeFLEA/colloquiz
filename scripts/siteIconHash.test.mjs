import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Next names a generated icon /icon?<contenthash of the route file>
// (next-metadata-image-loader), so the drawing in app/siteMark.tsx can change
// while the URL stays the same and browsers keep the cached old icon
// (docs/decisions/0304). Each route file carries the drawing's hash; changing
// the drawing fails this test until the line is updated, which changes the URL.

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const markHash = createHash("sha256").update(read("app/siteMark.tsx")).digest("hex").slice(0, 12);

describe("site icon URL follows the drawing", () => {
  for (const route of ["app/icon.tsx", "app/apple-icon.tsx"]) {
    it(`${route} carries app/siteMark.tsx's hash`, () => {
      const line = read(route).match(/site-mark: ([0-9a-f]{12})/);
      expect(line, `${route} has no "site-mark: <hash>" line`).not.toBeNull();
      expect(line[1], `update the line in ${route} to "site-mark: ${markHash}"`).toBe(markHash);
    });
  }
});
