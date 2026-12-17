import "server-only";
// next/image's own getImageProps, without next/image: `next/image` (dist/shared/lib/
// image-external.js) requires its client component at module level, so ANY import from it puts
// that component (6 KB gzip) in the page's client bundle, getImageProps included (measured on
// the buy page, VIS-008, docs/decisions/0327). These are the two modules getImageProps itself
// calls; `process.env.__NEXT_IMAGE_OPTS` is the bundler's define, the same value it reads.
// Internal paths: a Next upgrade that moves them fails `tsc` or the build, never silently.
import { getImgProps, type ImageProps } from "next/dist/shared/lib/get-img-props";
import defaultLoader from "next/dist/shared/lib/image-loader";
import type { ImageConfigComplete } from "next/dist/shared/lib/image-config";

/** The `<img>` attributes next/image would render (its optimiser's srcset), for a plain `<img>`. */
export function serverImageProps(imgProps: ImageProps): React.ImgHTMLAttributes<HTMLImageElement> {
  const { props } = getImgProps(imgProps, {
    defaultLoader,
    imgConf: process.env.__NEXT_IMAGE_OPTS as unknown as ImageConfigComplete,
  });
  return Object.fromEntries(Object.entries(props).filter(([, v]) => v !== undefined));
}
