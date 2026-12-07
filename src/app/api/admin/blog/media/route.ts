import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/** فهرست تصاویر اخیر وبلاگ برای انتخاب سریع در ادیتور؛ فقط ادمین. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const images = await db.upload.findMany({
    where: { kind: "BLOG_IMAGE" },
    orderBy: { createdAt: "desc" },
    take: 60,
    select: { id: true, name: true, createdAt: true },
  });

  return NextResponse.json({
    images: images.map((image) => ({
      id: image.id,
      name: image.name,
      url: `/api/files/${image.id}`,
      createdAt: image.createdAt,
    })),
  });
}
