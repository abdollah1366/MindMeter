import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/auth/session";
import { findInvitation } from "@/lib/clinician-links";
import { displayName, clinicianFullName } from "@/lib/clinicians";
import { workflowTokenHash } from "@/lib/workflow-token";
import { InvitationConsentForm } from "@/components/ClinicianLinkForms";

export const metadata: Metadata = {
  title: "دعوت به اشتراک پرونده",
  robots: { index: false, follow: false },
};

export default async function InvitationPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!workflowTokenHash(token)) notFound();
  const user = await getCurrentUser();
  if (!user) {
    return (
      <section className="mx-auto max-w-xl rounded-2xl bg-white p-6">
        <h1 className="text-xl font-extrabold">دعوت به اشتراک پرونده</h1>
        <Link className="mt-4 inline-block text-brand-700 underline" href={`/login?next=${encodeURIComponent(`/care/invite/${token}`)}`}>
          ورود یا ساخت حساب برای بررسی دعوت
        </Link>
      </section>
    );
  }
  const invitation = await findInvitation(token);
  if (!invitation || invitation.clinician.userId === user.id) notFound();
  return (
    <section className="mx-auto max-w-xl rounded-2xl bg-white p-6">
      <h1 className="text-xl font-extrabold">دعوت به اشتراک پرونده</h1>
      <p className="mt-3 text-sm leading-7">
        {clinicianFullName(invitation.clinician, invitation.clinician.user)} درخواست دسترسی به پروندهٔ شما را دارد.
        اگر مایل به اشتراک پرونده نیستید، می‌توانید این صفحه را ببندید.
      </p>
      <InvitationConsentForm token={token} />
      <Link href="/my-results" className="mt-4 inline-block text-sm text-brand-700 underline">پروندهٔ من</Link>
    </section>
  );
}
