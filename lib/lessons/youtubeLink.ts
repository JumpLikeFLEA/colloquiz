/**
 * Reading what an author pastes into Studio's video field (docs/decisions/
 * 0269). The lesson document stores only the 11-character id plus optional
 * start/end seconds (`VideoBlockSchema`); this module turns a pasted link or
 * typed timecode into those values, and back into text for the field.
 * Pure: no DOM, no network.
 */

const ID_RE = /^[A-Za-z0-9_-]{11}$/;

const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
]);

/** Path prefixes whose next segment is the id: /embed/ID, /shorts/ID, … */
const ID_PATH_PREFIXES = ["embed", "shorts", "live", "v", "e"];

export interface YouTubeInput {
  id: string;
  /** Seconds from the link's `t=` or `start=`, when it carried one. */
  start?: number;
}

/**
 * `t=` / `start=` as YouTube writes them: `90`, `90s`, `1m30s`, `1h2m3s`.
 * Returns null for anything else (and for 0, which means "from the start").
 */
export function parseLinkTime(value: string | null): number | null {
  if (!value) return null;
  const v = value.trim().toLowerCase();
  let seconds: number;
  if (/^\d+s?$/.test(v)) {
    seconds = Number.parseInt(v, 10);
  } else {
    const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(v);
    if (!m || (!m[1] && !m[2] && !m[3])) return null;
    seconds = Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
  }
  return Number.isSafeInteger(seconds) && seconds > 0 ? seconds : null;
}

/**
 * A bare id or any common YouTube link (watch, youtu.be, shorts, embed, live,
 * mobile, nocookie), with or without the scheme. Null when no id can be read.
 */
export function parseYouTubeInput(text: string): YouTubeInput | null {
  const raw = text.trim();
  if (raw === "") return null;
  if (ID_RE.test(raw)) return { id: raw };

  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  const segments = url.pathname.split("/").filter(Boolean);

  let id: string | null = null;
  if (host === "youtu.be" || host === "www.youtu.be") {
    id = segments[0] ?? null;
  } else if (YOUTUBE_HOSTS.has(host)) {
    if (segments[0] === "watch") id = url.searchParams.get("v");
    else if (segments.length >= 2 && ID_PATH_PREFIXES.includes(segments[0])) id = segments[1];
  }
  if (!id || !ID_RE.test(id)) return null;

  const start = parseLinkTime(url.searchParams.get("t") ?? url.searchParams.get("start"));
  return start === null ? { id } : { id, start };
}

/**
 * A typed timecode: `65`, `1:05`, `01:02:05`. Minutes and seconds after a
 * colon must be 0-59. Null for anything else, including an empty string.
 */
export function parseTimecode(text: string): number | null {
  const t = text.trim();
  if (t === "") return null;
  if (/^\d+$/.test(t)) {
    const n = Number.parseInt(t, 10);
    return Number.isSafeInteger(n) ? n : null;
  }
  const m = /^(?:(\d+):)?(\d{1,2}):(\d{2})$/.exec(t);
  if (!m) return null;
  const h = Number(m[1] ?? 0);
  const min = Number(m[2]);
  const s = Number(m[3]);
  if (s > 59 || (m[1] !== undefined && min > 59)) return null;
  return h * 3600 + min * 60 + s;
}

/** " · 1:05–2:30" / " · from 1:05" / " · to 2:30" for a block row's
 * summary; "" for the whole video. */
export function videoClipLabel(start?: number, end?: number): string {
  if (start !== undefined && end !== undefined) return ` · ${formatTimecode(start)}–${formatTimecode(end)}`;
  if (start !== undefined) return ` · from ${formatTimecode(start)}`;
  if (end !== undefined) return ` · to ${formatTimecode(end)}`;
  return "";
}

/** Seconds as `m:ss`, or `h:mm:ss` from an hour. */
export function formatTimecode(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}
