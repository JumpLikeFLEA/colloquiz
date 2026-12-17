import { renderToStaticMarkup } from "react-dom/server";
import Image from "next/image";
import { imageConfigDefault } from "next/dist/shared/lib/image-config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PlainImage, type PlainImageProps } from "./PlainImage";

/**
 * docs/decisions/0328: PlainImage renders the <img> next/image renders, attribute for attribute,
 * for every prop shape the English surface passes. If a Next upgrade changes next/image's
 * markup, or moves the internal modules PlainImage calls, this fails.
 */
const realEnv = process.env;
beforeAll(() => {
  // In the app `__NEXT_IMAGE_OPTS` is the bundler's define, an object. Node's process.env would
  // turn an assigned object into "[object Object]", so a plain object stands in for it here,
  // one config for both sides of the comparison.
  process.env = {
    ...realEnv,
    __NEXT_IMAGE_OPTS: {
      ...imageConfigDefault,
      remotePatterns: [{ protocol: "https", hostname: "example.supabase.co", pathname: "/storage/v1/object/public/**" }],
    } as unknown as string,
  };
});
afterAll(() => {
  process.env = realEnv;
});

const COVER = "https://example.supabase.co/storage/v1/object/public/lesson-images/cover.png";

// One case per call site (props as each passes them).
const CASES: [string, PlainImageProps][] = [
  ["CourseCard cover", { src: COVER, alt: "", fill: true, className: "object-cover", sizes: "(min-width: 1024px) 470px, (min-width: 640px) 40vw, 100vw" }],
  ["CourseHero cover (preload)", { src: COVER, alt: "", fill: true, preload: true, className: "object-cover", sizes: "(min-width: 1024px) 440px, (min-width: 576px) 544px, 100vw" }],
  ["buy page cover", { src: COVER, alt: "", fill: true, sizes: "(min-width: 1024px) 520px, 128px", loading: "eager", fetchPriority: "high", className: "object-cover" }],
  ["/my row cover", { src: COVER, alt: "", fill: true, className: "object-cover", sizes: "64px" }],
  ["HeroBio", { src: "/images/alina.jpg", alt: "", width: 48, height: 48, className: "size-12 rounded-full" }],
  ["DinoTalker (unoptimized)", { src: "/images/dino/open.webp", alt: "", width: 480, height: 398, unoptimized: true, draggable: false, className: "layer" }],
  ["DinoArt (unoptimized, eager)", { src: "/images/dino/closed.webp", alt: "", width: 480, height: 398, unoptimized: true, loading: "eager", draggable: false, className: "dino-art h-auto" }],
  ["ImageBlock", { src: COVER, alt: "A cat", width: 800, height: 600, sizes: "(min-width: 1024px) 42rem, 100vw", className: "block h-auto w-full" }],
  ["MatchingContentView", { src: COVER, alt: "cat", fill: true, className: "object-cover", sizes: "48px" }],
];

describe("PlainImage renders next/image's <img>", () => {
  it.each(CASES)("%s", (_name, props) => {
    const ours = renderToStaticMarkup(<PlainImage {...props} />);
    const theirs = renderToStaticMarkup(<Image {...props} />);
    expect(ours).toBe(theirs);
    // Positive control: the comparison sees a real <img>, with the optimiser's srcset when optimised.
    expect(ours).toContain("<img ");
    // An eager or preloaded image also gets React's preload <link>, on both sides.
    if (props.preload || props.loading === "eager") expect(ours).toContain('<link rel="preload" as="image"');
    if (!props.unoptimized && (props.src as string).startsWith("https://")) expect(ours).toContain("/_next/image?url=");
  });
});
