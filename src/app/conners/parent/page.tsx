import type { Metadata } from "next";
import ConnersLanding from "@/components/conners/ConnersLanding";
import { getTest } from "@/data/tests";

export const dynamic = "force-dynamic";

const def = getTest("conners-parent");

export const metadata: Metadata = {
  title: def ? `${def.title} | مایندمتر` : "کانرز والدین | مایندمتر",
  description: def?.shortDescription ?? "معرفی مقیاس کانرز والدین فرم کوتاه؛ شاخص‌ها، گروه سنی و نحوه اجرا.",
};

export default function ConnersParentPage() {
  return <ConnersLanding slug="conners-parent" />;
}
