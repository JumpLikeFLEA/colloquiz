/**
 * SHELL-040 (docs/decisions/0252): how much room a top bar has left, per row.
 * `scrollWidth <= clientWidth` is not enough: on the landing the labelled pill
 * made the wordmark wrap onto two lines while the header still reported
 * 328/328, because wrapped text never overflows.
 *
 * For each direct child of the header, "need" is its max-content width (the
 * width it takes without wrapping), measured by setting `width: max-content`
 * for a moment. Per row, slack is the header's width less what the row needs:
 *   - a flex header: the needs of everything on that row (items grouped by
 *     vertical centre) plus the gaps;
 *   - a grid header: every column's widest need plus the gaps (see below).
 * A child with nothing to show (width 0) is skipped.
 *
 * A grid child that spans tracks (the landing header's row 2, `col-span-2`) is counted against
 * the tracks it spans, not the one its left edge falls in (0353): counted against the `1fr` track
 * alone, the 182 px toggle-and-Courses group read as the widest item of column 1 and the landing
 * reported slack -2 on a header whose row 1 had 19 px to spare.
 */

import type { Page } from "@playwright/test";

export type RowSlack = { row: number; items: string; need: number; box: number; slack: number; gaps: number[] };

export async function headerSlack(page: Page): Promise<RowSlack[]> {
  return page.evaluate(() => {
    const h = document.querySelector("header") as HTMLElement | null;
    if (!h) throw new Error("no <header> on the page");
    const cs = getComputedStyle(h);
    const kids = ([...h.children] as HTMLElement[]).filter((e) => e.getBoundingClientRect().width > 0);
    const need = (e: HTMLElement) => {
      const old = [e.style.width, e.style.justifySelf, e.style.flex];
      e.style.width = "max-content";
      e.style.justifySelf = "start";
      e.style.flex = "none";
      const w = e.getBoundingClientRect().width;
      [e.style.width, e.style.justifySelf, e.style.flex] = old;
      return Math.ceil(w);
    };
    const label = (e: HTMLElement) => (e.getAttribute("aria-label") ?? e.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 18);
    const centre = (e: HTMLElement) => {
      const r = e.getBoundingClientRect();
      return Math.round(r.top + r.height / 2);
    };
    // Group by row (vertical centre within 12px).
    const rows: HTMLElement[][] = [];
    for (const e of kids) {
      const row = rows.find((r) => Math.abs(centre(r[0]) - centre(e)) < 12);
      if (row) row.push(e);
      else rows.push([e]);
    }
    const left = h.getBoundingClientRect().left + parseFloat(cs.paddingLeft);
    const out: { row: number; items: string; need: number; box: number; slack: number; gaps: number[] }[] = [];
    // The rendered distance between each pair of neighbours on a row, left to right: a direct
    // reading to set beside the computed slack.
    const gapsOf = (r: HTMLElement[]) => {
      const rs = r.map((e) => e.getBoundingClientRect()).sort((a, b) => a.left - b.left);
      return rs.slice(1).map((b, i) => Math.floor(b.left - rs[i].right));
    };
    if (cs.display === "grid") {
      // An `auto` track always widens to its widest item, so the shortage, if
      // any, lands on the `1fr` track beside it. What the grid can absorb is the
      // header width less every column's widest need and the gaps; every row
      // spans every column, so each row reports that figure, with its items'
      // needs against their tracks.
      const tracks = cs.gridTemplateColumns.split(" ").map(parseFloat);
      const gap = parseFloat(cs.columnGap) || 0;
      const starts = tracks.map((_, i) => tracks.slice(0, i).reduce((a, b) => a + b + gap, 0));
      const colOf = (e: HTMLElement) => {
        const x = e.getBoundingClientRect().left - left;
        let col = 0;
        starts.forEach((s, i) => {
          if (x >= s - 1) col = i;
        });
        return col;
      };
      const needs = new Map(kids.map((e) => [e, need(e)]));
      // How many tracks a child spans ("span 2" in its computed grid-column-end), and where it
      // starts: a spanning child placed at the far end has its left edge in an earlier track.
      const spanOf = (e: HTMLElement) => {
        const m = /span (\d+)/.exec(`${getComputedStyle(e).gridColumnEnd} ${getComputedStyle(e).gridColumnStart}`);
        return Math.min(tracks.length, m ? Number(m[1]) : 1);
      };
      const startOf = (e: HTMLElement) => Math.min(colOf(e), tracks.length - spanOf(e));
      const colMax = tracks.map((_, c) =>
        Math.max(0, ...kids.filter((e) => spanOf(e) === 1 && colOf(e) === c).map((e) => needs.get(e)!)),
      );
      const width = h.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      // What a row needs: every column's widest single-track need plus the gaps, where a spanning
      // child on that row needs at least its own width across the tracks it spans.
      const rowNeed = (r: HTMLElement[]) => {
        let total = gap * (tracks.length - 1);
        let c = 0;
        while (c < tracks.length) {
          const spanning = r.find((e) => spanOf(e) > 1 && startOf(e) === c);
          if (spanning) {
            const s = spanOf(spanning);
            const inner = colMax.slice(c, c + s).reduce((a, b) => a + b, 0) + gap * (s - 1);
            total += Math.max(needs.get(spanning)!, inner) - gap * (s - 1);
            c += s;
          } else {
            total += colMax[c];
            c += 1;
          }
        }
        return total;
      };
      const trackBox = (e: HTMLElement) =>
        Math.round(tracks.slice(startOf(e), startOf(e) + spanOf(e)).reduce((a, b) => a + b, 0) + gap * (spanOf(e) - 1));
      rows.forEach((r, ri) => {
        const used = rowNeed(r);
        out.push({
          row: ri + 1,
          items: r.map((e) => `${label(e)} ${needs.get(e)}/${trackBox(e)}`).join(" + "),
          need: used,
          box: Math.floor(width),
          slack: Math.floor(width) - used,
          gaps: gapsOf(r),
        });
      });
    } else {
      const gap = parseFloat(cs.columnGap) || 0;
      rows.forEach((r, ri) => {
        const n = r.reduce((a, e) => a + need(e), 0) + gap * (r.length - 1);
        out.push({ row: ri + 1, items: r.map(label).join(" + "), need: n, box: h.clientWidth, slack: h.clientWidth - n, gaps: gapsOf(r) });
      });
    }
    return out;
  });
}
