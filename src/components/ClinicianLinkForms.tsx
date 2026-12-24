"use client";

import { useActionState } from "react";
import { createRemoteTest, invitePatient, respondToInvitation, type LinkFormState } from "@/server/clinician-links";
import CopyLink from "@/components/CopyLink";
import TestPicker, { type TestPickerItem } from "@/components/TestPicker";

const input = "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm";
const button = "rounded-xl bg-brand-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50";

function Feedback({ state }: { state: LinkFormState }) {
  return (
    <>
      {state.error && <p role="alert" className="text-sm text-rose-700">{state.error}</p>}
      {state.notice && <p role="status" className="text-sm text-emerald-800">{state.notice}</p>}
    </>
  );
}

export function InvitePatientForm() {
  const [state, action, pending] = useActionState(invitePatient, {});
  return (
    <form action={action} className="mt-4 space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
      <h2 className="font-bold">دعوت مراجع با شمارهٔ موبایل</h2>
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-sm">
          شمارهٔ موبایل مراجع
          <input name="phone" type="tel" dir="ltr" autoComplete="off" maxLength={30} required className={input} />
        </label>
        <button disabled={pending} className={button}>ارسال دعوت پیامکی</button>
      </div>
      <Feedback state={state} />
    </form>
  );
}

export function RemoteTestForm({ patientId, canText, tests }: {
  patientId: string;
  canText: boolean;
  tests: TestPickerItem[];
}) {
  const [state, action, pending] = useActionState(createRemoteTest, {});
  if (!tests.length) return <p className="mt-2 text-sm text-slate-500">آزمون فعالی برای ارسال از راه دور وجود ندارد.</p>;
  return (
    <div className="mt-3 space-y-3">
      <form action={action} className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="patientId" value={patientId} />
        <label className="block min-w-56 flex-1 text-sm">
          آزمون
          <TestPicker name="testSlug" tests={tests} placeholder="جستجو و انتخاب آزمون…" />
        </label>
        <label className="text-sm">
          اعتبار لینک
          <select name="hours" defaultValue="72" className={input}>
            <option value="24">۱ روز</option>
            <option value="72">۳ روز</option>
            <option value="168">۷ روز</option>
          </select>
        </label>
        {canText ? (
          <label className="flex items-center gap-2 py-2 text-sm">
            <input type="checkbox" name="sms" value="yes" /> ارسال پیامک به مراجع
          </label>
        ) : (
          <p className="py-1 text-[11px] leading-5 text-slate-500">
            این مراجع شماره موبایل ثبت‌شده ندارد؛ برای ارسال پیامکی ابتدا از «دعوت مراجع با شماره موبایل» در صفحه متخصصان دعوت بفرستید.
          </p>
        )}
        <button disabled={pending} className={button}>ساخت لینک</button>
      </form>
      <Feedback state={state} />
      {state.url && (
        <div>
          <label className="text-sm">
            لینک خصوصی آزمون
            <input readOnly value={state.url} dir="ltr" className={input} onFocus={(event) => event.target.select()} />
          </label>
          <CopyLink url={state.url} />
        </div>
      )}
    </div>
  );
}

export function InvitationConsentForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(respondToInvitation.bind(null, token), {});
  return (
    <div className="mt-4 space-y-3">
      {!state.accepted && (
        <>
          <form action={action}>
            <button name="intent" value="otp" disabled={pending} className={button}>
              {state.otp ? "ارسال دوبارهٔ کد" : "دریافت کد تأیید موبایل"}
            </button>
          </form>
          {state.otp && (
            <form action={action} className="space-y-3">
              <label className="block text-sm">
                کد پیامک‌شده
                <input name="code" dir="ltr" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required className={input} />
              </label>
              <label className="flex items-start gap-2 text-sm leading-7">
                <input type="checkbox" name="consent" value="yes" required className="mt-2" />
                رضایت می‌دهم این متخصص نتایج قبلی و آیندهٔ آزمون‌ها و اطلاعات پرونده‌ام را مشاهده کند. می‌توانم این دسترسی را از «پروندهٔ من» لغو کنم.
              </label>
              <button disabled={pending} className={button}>تأیید شماره و ثبت رضایت</button>
            </form>
          )}
        </>
      )}
      <Feedback state={state} />
    </div>
  );
}
