// next/image's markup without next/image's client JS (docs/decisions/0328, amending 0327
// Decision 9). `next/image` (dist/shared/lib/image-external.js) requires its client component at
// module level, so ANY import from it, `getImageProps` included, puts that component (6047 B gzip,
// measured on the buy page) in the route's bundle. This calls the two modules `getImageProps`
// itself calls (`get-img-props`, `image-loader`) with the bundler's `__NEXT_IMAGE_OPTS`, the same
// config, and renders a plain <img>: the optimiser's srcset, sizes, loading, fetchpriority and
// fill styles. No hooks, so it renders in Server and Client Components alike.
//
// Not covered, so not for use with them: `placeholder`/`blurDataURL`, `onLoad`/`onError`
// handlers that must also fire for an image that finished loading before hydration (next/image
// re-checks `complete` on mount), and a `ref`. `preload`/`priority` is kept: it registers the
// same `ReactDOM.preload` next/image's ImagePreload does in the App Router.
// Internal paths: a Next upgrade that moves them fails `tsc` or the build, never silently.
import { preload as preloadResource } from "react-dom";
import { getImgProps, type ImageProps } from "next/dist/shared/lib/get-img-props";
import defaultLoader from "next/dist/shared/lib/image-loader";
import type { ImageConfigComplete } from "next/dist/shared/lib/image-config";

export type PlainImageProps = Omit<ImageProps, "placeholder" | "blurDataURL" | "onLoad" | "onLoadingComplete" | "onError">;

export function PlainImage(props: PlainImageProps) {
  const { props: img, meta } = getImgProps(props, {
    defaultLoader,
    imgConf: process.env.__NEXT_IMAGE_OPTS as unknown as ImageConfigComplete,
  });
  const { loading, width, height, decoding, className, style, sizes, srcSet, src, fetchPriority, ...rest } = img;
  // next/image's attribute order (client/image-component.js, ImageElement): `loading` before
  // `src`, and `sizes`/`srcSet` before `src`, so Safari does not fetch `src` first.
  const element = (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- next/image's own <img>; alt is required by ImageProps
    <img
      {...rest}
      fetchPriority={fetchPriority}
      loading={loading}
      width={width}
      height={height}
      decoding={decoding}
      data-nimg={meta.fill ? "fill" : "1"}
      className={className}
      style={style}
      sizes={sizes}
      srcSet={srcSet}
      src={src}
    />
  );
  // After the <img>, as next/image's ImagePreload is rendered.
  if (meta.preload && src) {
    preloadResource(src, {
      as: "image",
      imageSrcSet: srcSet,
      imageSizes: sizes,
      crossOrigin: rest.crossOrigin as "anonymous" | "use-credentials" | "" | undefined,
      referrerPolicy: rest.referrerPolicy,
      fetchPriority,
    });
  }
  return element;
}
