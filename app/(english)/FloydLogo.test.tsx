import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { FloydLogo } from "./FloydLogo";

afterEach(cleanup);

describe("FloydLogo (VIS-012)", () => {
  it.each(["full", "compact"] as const)("%s: one link whose accessible name is exactly Floyd", (variant) => {
    render(<FloydLogo variant={variant} href="/my" />);
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Floyd" })).toBe(links[0]);
    expect(links[0].getAttribute("href")).toBe("/my");
    // The pictures add nothing to the name.
    for (const img of Array.from(links[0].querySelectorAll("img"))) expect(img.getAttribute("alt")).toBe("");
  });

  it("full carries the tagline; compact does not", () => {
    const { unmount } = render(<FloydLogo variant="full" href="/" />);
    expect(screen.getByText("born to speak")).toBeTruthy();
    unmount();
    render(<FloydLogo variant="compact" href="/" />);
    expect(screen.queryByText("born to speak")).toBeNull();
  });

  it("draws the dinosaur, its yellow spikes, the waves and the timer", () => {
    const { container } = render(<FloydLogo variant="full" href="/" />);
    const srcs = Array.from(container.querySelectorAll("img")).map((i) => i.getAttribute("src"));
    expect(srcs).toEqual(["/images/dino/logo.webp", "/images/dino/logo-spikes.webp"]);
    expect(container.querySelectorAll(".floyd-waves path")).toHaveLength(3);
    expect(container.querySelector("image")?.getAttribute("href")).toBe("/images/floyd/timer-ring.svg");
    expect(container.querySelector(".floyd-timer")).toBeTruthy();
  });
});

describe("FloydLogo's CSS (app/globals.css)", () => {
  const css = readFileSync(path.join(process.cwd(), "app", "globals.css"), "utf8").replace(/\r\n/g, "\n");
  const start = css.indexOf("/* The Floyd logo");
  const block = css.slice(start, css.indexOf("@keyframes floyd-bob"));
  const motionAt = block.indexOf("@media (prefers-reduced-motion: no-preference)");

  it("turns the spikes yellow on hover and keyboard focus, motion or not", () => {
    expect(start).toBeGreaterThan(-1);
    expect(motionAt).toBeGreaterThan(-1);
    const still = block.slice(0, motionAt);
    expect(still).toContain(".floyd-logo:is(:hover, :focus-visible) .floyd-spikes {\n  opacity: 1;");
    expect(still).not.toMatch(/animation|transition/);
  });

  it("moves everything else only when motion is allowed", () => {
    const moving = block.slice(motionAt);
    for (const part of ["floyd-bob", "floyd-flicker", "floyd-timer", "floyd-pulse"]) {
      expect(moving).toContain(`animation: ${part} `);
    }
    expect(moving).toContain("transition: opacity 0.25s");
  });
});
