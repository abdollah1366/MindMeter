import type { Metadata } from "next";
import ConnersLanding from "@/components/conners/ConnersLanding";
import { getTest } from "@/data/tests";

export const dynamic = "force-dynamic";

const def = getTest("conners-adult");

export const metadata: Metadata = {
  title: def ? `${def.title} | مایندمتر` : "کانرز بزرگسالان | مایندمتر",
  description: def?.shortDescription ?? "معرفی مقیاس کانرز بزرگسالان خودگزارشی کوتاه؛ شاخص‌ها، گروه سنی و نحوه اجرا.",
};

export default function ConnersAdultPage() {
  return <ConnersLanding slug="conners-adult" />;
}
