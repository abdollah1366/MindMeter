import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import PrintButton from "@/components/PrintButton";
import SpeechFluencyReport from "@/components/speech/SpeechFluencyReport";
import { getCurrentUser } from "@/lib/auth/session";
import { getSpeechFluencyResultForViewer } from "@/lib/speech-fluency-service";

export const metadata: Metadata = {
  title: "گزارش ارزیابی روانی گفتار",
  robots: { index: false },
};

type Props = { params: Promise<{ id: string }> };

export default async function SpeechFluencyResultPage({ params }: Props) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) {
    redirect(`/login?next=/speech/speech-fluency/result/${encodeURIComponent(id)}`);
  }
  const view = await getSpeechFluencyResultForViewer(id, user.id);
  if (!view) notFound();
  const backHref =
    view.viewer === "clinician" ? `/panel/patients/${view.patientId}` : "/speech/results";
  return (
    <div className="mx-auto max-w-3xl">
      <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link href={backHref} className="text-sm text-slate-500 hover:text-brand-600">
          → بازگشت
        </Link>
        <PrintButton />
      </div>
      <article className="print-area rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <SpeechFluencyReport result={view.result} createdAt={view.createdAt} />
      </article>
    </div>
  );
}
