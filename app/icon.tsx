import { ImageResponse } from "next/og";
import { SiteMark } from "./siteMark";

// The tab icon for the whole domain (owner, 2026-12-02): the landing
// dinosaur's head on the marker yellow (app/siteMark.tsx), replacing the
// Colloquiz graduation cap. Generated rather than shipped as a binary so it
// stays one drawing with the apple icon. There is deliberately no
// app/favicon.ico: create-next-app's default one was what browsers showed.
export const size = { width: 32, height: 32 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(<SiteMark radius={7} />, { ...size });
}
