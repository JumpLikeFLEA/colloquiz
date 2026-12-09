# 0304 — The site icon's URL changes when the drawing does

## Context

After 0303 (2026-12-09) production served the furry dinosaur at `/icon` and `/apple-icon`
(opened in a fresh browser, 2026-12-09), but the owner's browser tab and installed app tile still
showed the old outlined one.

Next 16.2.6 links a generated icon as `/icon?<hash>`, and the hash is the contenthash of the
route file itself (`next/dist/build/webpack/loaders/next-metadata-image-loader.js`,
`interpolateName(this, '[contenthash]', { content })`). The drawing lives in `app/siteMark.tsx`;
`app/icon.tsx` and `app/apple-icon.tsx` were last changed on 2026-12-03 (`git log -- app/icon.tsx`),
so the icon's URL did not change and a browser that had the old image kept it.
**Assumption, not measured:** that the browser's favicon cache is keyed by that URL and does not
revalidate it on its own soon.

## Options

1. Move the drawing into each route file: duplicated paths.
2. Bump a comment by hand when the drawing changes: forgotten next time.
3. Each route file carries the drawing's hash (`// site-mark: <sha256[0:12] of siteMark.tsx>`),
   and a unit test fails when it doesn't match.

## Decision

Option 3. `scripts/siteIconHash.test.mjs` (in `npm test`'s unit project) hashes
`app/siteMark.tsx` with LF line endings, so a Windows checkout gives the same hash.
The drawing itself is unchanged from 0303.

An icon already installed on a home screen or as a desktop app is copied at install time and
does not follow the site: it is removed and added again.

## Revisit when

Next changes how metadata icon URLs are hashed, or the icons move to static files in `app/`.
