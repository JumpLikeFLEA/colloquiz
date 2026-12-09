import { ImageResponse } from "next/og";
import { SiteMark } from "./siteMark";

// Home-screen icon for iOS: the same dinosaur head as the tab icon, at the
// 180px size Apple expects. Square corners: iOS rounds it itself.
// The URL's hash is this file's, so it carries the drawing's hash (see
// app/icon.tsx and docs/decisions/0304).
// site-mark: a3887bcba3a4
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(<SiteMark radius={0} />, { ...size });
}
