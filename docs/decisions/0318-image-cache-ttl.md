# 0318 — next/image cache TTL raised to 31 days

2026-12-15, ad-hoc change requested by the owner, no board card. Branch `ops/image-cache-ttl`.

## Context

Vercel emailed on 2026-12-14: the Hobby team had used 75% (3,750) of its 5,000 monthly Image
Optimization transformations. At 100% on Hobby, an image variant that isn't cached returns a 402
and the page shows the alt text instead (course covers, lesson images).

Cause, from the sources below: `images` in `next.config.ts` set only `remotePatterns`, so Next
16's default `minimumCacheTTL` of 14400 s (4 h) applied
(`node_modules/next/dist/docs/01-app/02-guides/upgrading/version-16.md`, "minimumCacheTTL Default").
Supabase Storage serves objects with the client's default `cache-control: max-age=3600`
(@supabase/storage-js upload default; nothing in this codebase overrides it, per the header of
`scripts/backfill-image-webp.ts`), and Vercel caches for the larger of the two, so 4 h. Every
remote image × width (15 course covers at about 6 to 10 widths each, plus lesson images; counts
from the owner's brief, not re-measured here) is transformed again on its first request after
each 4-hour window. The count therefore follows how spread out visits are over the day, not how
many visitors there are.

Sources: https://vercel.com/docs/image-optimization (remote images: cache key and expiration),
https://vercel.com/docs/image-optimization/managing-image-optimization-costs (recommends
2678400), https://nextjs.org/docs/app/api-reference/components/image#minimumcachettl.

## Options

1. **Keep 4 h.** Costs nothing and runs into the quota.
2. **31 days via `images.minimumCacheTTL: 2678400`.** One line; Vercel's own recommendation.
3. **Also set `cacheControl` on uploads** (a long max-age on the Storage objects). It only helps
   new uploads, and existing objects would need a backfill. Option 2 already wins the max.
4. **Trim `deviceSizes`** to fewer widths per image. It cuts the variants per image, and it
   changes which sizes phones get, so it needs a measured look of its own.

## Decision

Option 2, now. Options 3 and 4 are follow-ups and are not done here. Nothing else in the config
changed (no `deviceSizes`, `formats` or `qualities` edits).

### Why it is safe (checked 2026-12-15)

- No remote image URL that the app writes is overwritten in place. Course covers
  (`CourseDetailView.tsx`), lesson images (`LessonContentEditor.tsx`) and avatars
  (`AccountSection.tsx`) upload to a new `crypto.randomUUID()` path with `upsert: false`.
  Course/lesson duplication (`lib/duplicateServer.ts`) copies to new `randomUUID` paths.
  The other `.upsert(` calls in `app/` are table writes, not Storage.
- `scripts/seed-local-fixtures.ts` writes `fixture-cover.png` with `upsert: true`, but refuses
  any host other than localhost/127.0.0.1.
- The dino images (`DinoArt.tsx`, `DinoTalker.tsx`) use `unoptimized`, so they are not counted.
  Local `/public` images getting a 31-day cache from Vercel is taken from Vercel's docs and was
  not measured here.

## Trade-offs, recorded and not solved

- **Deleted objects outlive their deletion.** After an object is deleted from Storage (a replaced
  cover, an account deletion removing the avatar), its already-transformed variants can still be
  served from `/_next/image?url=...` for up to 31 days instead of 4 h. Avatars belong to the
  frozen Colloquiz surface. Remedy when it matters: a manual purge in the Vercel dashboard, or
  Vercel's programmatic purge. Nothing is built for it now.
- **The one in-place overwrite: `scripts/backfill-image-webp.ts`.** This INFRA-002 maintainer
  script (0077), run by hand with `--apply`, re-encodes `avatars` and `lesson-images` objects to
  WebP at the same path (`.update(..., { upsert: true })`). The overwrite is deliberate: the
  picture stays the same and only the bytes change. Re-running it now means the old variants,
  same-looking but heavier, can be served for up to 31 days. A manual purge in the Vercel
  dashboard fixes that. The script's behaviour is unchanged; its header says the same.

## Revisit when

- A feature overwrites a Storage object in place, or reuses a fixed path, that feeds a next/image
  src (a stale variant would then be the wrong picture, not just a heavier one).
- Transformations still approach the quota after this ships: then options 3 or 4, or a paid plan.
- Deleted-image retention becomes a privacy requirement (for example account deletion on the
  English surface showing avatars through next/image).
