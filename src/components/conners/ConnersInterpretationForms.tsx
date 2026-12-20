"use client";

import { useActionState } from "react";
import {
  approveConnersInterpretationAction,
  generateConnersInterpretationAction,
  updateConnersInterpretationAction,
  type ConnersActionState,
} from "@/server/conners";

function StateMessage({ state }: { state: ConnersActionState }) {
  if (!state) return null;
  if (state.error) {
    return (
      <p role="alert" className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800">
        {state.error}
      </p>
    );
  }
  if (state.message) {
    return (
      <p role="status" className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800">
        {state.message}
      </p>
    );
  }
  return null;
}

const BTN = "rounded-xl bg-brand-600 px-4 py-2 text-xs font-bold text-white hover:bg-brand-700 disabled:opacity-60";
const BTN_GHOST = "rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:border-brand-300 disabled:opacity-60";
const INPUT = "mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400";
const LABEL = "block text-xs font-bold text-slate-700";

function GenerateBlock({ sessionId }: { sessionId: string }) {
  const [state, action, pending] = useActionState<ConnersActionState, FormData>(generateConnersInterpretationAction, {});
  return (
    <form action={action}>
      <input type="hidden" name="sessionId" value={sessionId} />
      <button type="submit" disabled={pending} className={BTN}>
        {pending ? "در حال ساخت…" : "ساخت پیش‌نویس تفسیر از روی نمرات"}
      </button>
      <StateMessage state={state} />
    </form>
  );
}

function EditBlock({ sessionId, initialSummary, initialNote }: { sessionId: string; initialSummary: string; initialNote: string | null }) {
  const [state, action, pending] = useActionState<ConnersActionState, FormData>(updateConnersInterpretationAction, {});
  return (
    <form action={action} className="mt-3 space-y-3">
      <input type="hidden" name="sessionId" value={sessionId} />
      <label className={LABEL}>
        خلاصه تفسیر (قابل ویرایش)
        <textarea name="summary" rows={5} defaultValue={initialSummary} maxLength={3000} required className={INPUT} />
      </label>
      <label className={LABEL}>
        یادداشت متخصص
        <textarea name="specialistNote" rows={3} defaultValue={initialNote ?? ""} maxLength={2000} className={INPUT} placeholder="مشاهدات و ملاحظات بالینی شما…" />
      </label>
      <button type="submit" disabled={pending} className={BTN_GHOST}>
        {pending ? "در حال ذخیره…" : "ذخیره پیش‌نویس"}
      </button>
      <StateMessage state={state} />
    </form>
  );
}

function ApproveBlock({ sessionId }: { sessionId: string }) {
  const [state, action, pending] = useActionState<ConnersActionState, FormData>(approveConnersInterpretationAction, {});
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!window.confirm("تفسیر تأیید و برای مراجع قابل مشاهده می‌شود. ادامه می‌دهید؟")) e.preventDefault();
      }}
    >
      <input type="hidden" name="sessionId" value={sessionId} />
      <button type="submit" disabled={pending} className={BTN}>
        {pending ? "در حال تأیید…" : "تأیید نهایی تفسیر"}
      </button>
      <StateMessage state={state} />
    </form>
  );
}

export default function ConnersInterpretationForms(props: {
  sessionId: string;
  draftSummary: string | null;
  draftNote: string | null;
  hasDraft: boolean;
}) {
  return (
    <div className="mt-4 space-y-4 rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
      <div>
        <h3 className="text-sm font-extrabold text-slate-900">پیش‌نویس تفسیر (فقط برای متخصص)</h3>
        <p className="mt-1 text-[11px] leading-6 text-slate-600">
          پیش‌نویس فقط از روی نمرات محاسبه‌شده ساخته می‌شود و تا تأیید شما برای مراجع نمایش داده نمی‌شود. پس از تأیید، ویرایش آن ممکن نیست.
        </p>
      </div>
      <GenerateBlock sessionId={props.sessionId} />
      {props.hasDraft && (
        <>
          <EditBlock sessionId={props.sessionId} initialSummary={props.draftSummary ?? ""} initialNote={props.draftNote} />
          <ApproveBlock sessionId={props.sessionId} />
        </>
      )}
    </div>
  );
}
