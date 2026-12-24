import type { Metadata } from "next";
import ConnersLanding from "@/components/conners/ConnersLanding";
import { getTest } from "@/data/tests";

export const dynamic = "force-dynamic";

const def = getTest("conners-teacher");

export const metadata: Metadata = {
  title: def ? `${def.title} | مایندمتر` : "کانرز معلمان | مایندمتر",
  description: def?.shortDescription ?? "معرفی مقیاس درجه‌بندی کانرز — فرم معلم؛ حیطه‌ها، گروه سنی و نحوه اجرا.",
};

export default function ConnersTeacherPage() {
  return <ConnersLanding slug="conners-teacher" />;
}
