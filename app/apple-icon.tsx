import { ImageResponse } from "next/og";
import { SiteMark } from "./siteMark";

// Home-screen icon for iOS: the same dinosaur head as the tab icon, at the
// 180px size Apple expects. Square corners: iOS rounds it itself.
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(<SiteMark radius={0} />, { ...size });
}
