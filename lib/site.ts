// Canonical site identity, shared by the root metadata and the generated
// OpenGraph / icon images. Pure and dependency-free.

/**
 * The production origin. Overridable for preview deployments via
 * NEXT_PUBLIC_SITE_URL; falls back to the known production domain so a build
 * without the env var still emits absolute, correct OG/canonical URLs.
 */
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://colloquiz.app";

export const SITE_NAME = "Colloquiz";
export const SITE_DESCRIPTION = "Test your knowledge with interactive quizzes";

// The brand gradient stops (globals.css --brand → --brand-accent). Repeated as
// literals here because the OG/icon images render in an isolated Satori context
// with no access to CSS custom properties.
export const BRAND = "#4f46e5";
export const BRAND_ACCENT = "#7c3aed";

// The site icon's colours (docs/decisions/0303): the furry dinosaur's head on the
// marker yellow (globals.css --highlight). The rest are the owner's own values in
// docs/design/alina-cher/dino-open-mouth.svg. Literals for the same Satori reason.
export const ICON_GROUND = "#ffe55c";
export const ICON_INK = "#1d1d22";
export const ICON_DINO = "#8575cd";
export const ICON_FUR = "#c3b9f5";
export const ICON_FUR_PINK = "#e7a0c4";
export const ICON_SPIKE = "#b3a8ee";
export const ICON_STRIPE = "#4a3a9a";
export const ICON_TONGUE = "#e9839f";
export const ICON_WHITE = "#ffffff";
