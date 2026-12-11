import type { NextRequest } from "next/server";
import { dictionary, dictionaryRoute } from "@/lib/dictionary-route";

export const runtime = "nodejs";

/** GET ?text=我想喝咖啡: the line split into dictionary words, each with its best readings, for hovering words on a card. */
export function GET(request: NextRequest) {
  return dictionaryRoute(
    () => dictionary.segment(request.nextUrl.searchParams.get("text") ?? ""),
    (r) => !r.segments.some((s) => s.entries.length),
  );
}
