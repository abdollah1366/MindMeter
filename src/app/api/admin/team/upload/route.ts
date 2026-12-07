import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { saveUpload } from "@/lib/uploads";

export const runtime = "nodejs";

const TEAM_IMAGE_MAX_MB = 8;

function json(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status });
}

/** آپلود تصویر اعضای تیم صفحه‌ی درباره‌ما؛ فقط ادمین. */
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return json({ error: "برای آپلود باید وارد شوید." }, 401);
  if (user.role !== "ADMIN") return json({ error: "Not found" }, 404);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return json({ error: "فرم آپلود معتبر نیست." }, 400);
  }

  const file = form.get("file");
  if (!file || typeof file === "string") return json({ error: "فایلی انتخاب نشده است." }, 400);

  const saved = await saveUpload({
    ownerId: user.id,
    kind: "TEAM_IMAGE",
    file,
    allowPdf: false,
    maxMb: TEAM_IMAGE_MAX_MB,
  });
  if ("error" in saved) return json({ error: saved.error }, 400);

  await audit(user.id, "team.image.upload", {
    targetType: "Upload",
    targetId: saved.upload.id,
    meta: { size: saved.upload.size, mime: saved.upload.mime },
  });

  return json({
    url: `/api/files/${saved.upload.id}`,
    id: saved.upload.id,
    name: saved.upload.name,
  });
}
