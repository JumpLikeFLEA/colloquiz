import { NextResponse, type NextRequest } from "next/server";
import { authUserFrom } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { refusalStatus } from "@/lib/studio/rpcRelay";
import { isUuid } from "@/lib/ids";
import { wordsErrorMessage } from "@/lib/courseWords/studioWords";
import { collectWordPages } from "@/lib/courseWords/collectWordPages";
import { wordsCsv, wordsCsvFileName } from "@/lib/courseWords/wordsCsv";

/**
 * VOC-014 (docs/decisions/0359) — GET ?courseId -> the course's whole word list as the CSV the
 * Studio import reads back (lib/courseWords/wordsCsv.ts), whatever the page's search or filter.
 * Read under the caller's own session: `studio_course_words_page` (139) checks the editor (not an
 * active seat: reading stays open on a lapsed seat, 0337 item 9) and is read page by page, at
 * most 4 in flight (collectWordPages). A refusal is relayed (forbidden -> 403); any other failure
 * on any page is a 500 and never a partial file (0250). The filename takes the course's slug,
 * read under the same session (the editor read, 035), or falls back when that read fails.
 */
const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const user = await authUserFrom(supabase);
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401, headers: NO_STORE });

  const courseId = request.nextUrl.searchParams.get("courseId");
  if (!isUuid(courseId)) return NextResponse.json({ error: "Invalid request." }, { status: 400, headers: NO_STORE });

  const [collected, course] = await Promise.all([
    collectWordPages(async (page) => {
      const { data, error } = await supabase.rpc("studio_course_words_page", {
        p_course_id: courseId,
        p_query: null,
        p_filter: "all",
        p_page: page,
      });
      if (error) {
        console.error("course words export: studio_course_words_page:", error.message);
        return null;
      }
      return data;
    }),
    supabase.from("courses").select("slug").eq("id", courseId).maybeSingle(),
  ]);

  if (!collected.ok) {
    if (collected.error !== null) {
      return NextResponse.json(
        { error: wordsErrorMessage(collected.error) },
        { status: refusalStatus(collected.error), headers: NO_STORE },
      );
    }
    return NextResponse.json({ error: "Something went wrong." }, { status: 500, headers: NO_STORE });
  }

  if (course.error) console.error("course words export: courses.slug:", course.error.message);
  const slug = (course.data as { slug?: unknown } | null)?.slug;
  const filename = wordsCsvFileName(typeof slug === "string" ? slug : null, new Date());
  return new NextResponse(new TextEncoder().encode(wordsCsv(collected.rows)), {
    headers: {
      ...NO_STORE,
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
