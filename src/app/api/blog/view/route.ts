import { NextResponse, type NextRequest } from "next/server";
import { incrementArticleView } from "@/lib/articles";

/** ثبت بازدید مقاله؛ از سمت کلاینت و بعد از بارگذاری صفحه صدا زده می‌شود. */
export async function POST(req: NextRequest) {
  let payload: unknown = null;
  try {
    payload = await req.json();
  } catch {
    payload = null;
  }
  const slug =
    payload && typeof payload === "object" && typeof (payload as { slug?: unknown }).slug === "string"
      ? (payload as { slug: string }).slug.trim()
      : "";
  if (!slug || slug.length > 200) return NextResponse.json({ ok: false }, { status: 400 });

  await incrementArticleView(slug);
  return NextResponse.json({ ok: true });
}
