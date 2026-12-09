import { ImageResponse } from "next/og";
import { SiteMark } from "./siteMark";

// The tab icon for the whole domain (owner, 2026-12-02): the landing
// dinosaur's head on the marker yellow (app/siteMark.tsx), replacing the
// Colloquiz graduation cap. Generated rather than shipped as a binary so it
// stays one drawing with the apple icon. There is deliberately no
// app/favicon.ico: create-next-app's default one was what browsers showed.
//
// The icon's URL is /icon?<hash of THIS file>, not of the drawing
// (next/dist/build/webpack/loaders/next-metadata-image-loader.js, contenthash of
// the route file), so a change to app/siteMark.tsx alone kept the old URL and
// browsers kept the old dinosaur (docs/decisions/0304). The line below is the
// drawing's hash; scripts/siteIconHash.test.mjs fails until it matches.
// site-mark: a3887bcba3a4
export const size = { width: 32, height: 32 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(<SiteMark radius={7} />, { ...size });
}
