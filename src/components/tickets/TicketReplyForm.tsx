"use client";

import { useActionState, useRef, useState } from "react";
import { replyTicket, type ReplyState } from "@/server/tickets";

export default function TicketReplyForm({ ticketId, suggestedReply }: { ticketId: string; suggestedReply?: string }) {
  const [state, action, pending] = useActionState<ReplyState, FormData>(replyTicket, {});

  const editor = useRef<HTMLTextAreaElement>(null);
  const [draftNotice, setDraftNotice] = useState("");

  function insertDraft() {
    const field = editor.current;
    if (!field || !suggestedReply) return;
    if (field.value.trim()) {
      setDraftNotice("متنی که نوشته‌اید تغییر نکرد. برای درج پیشنهاد، ابتدا کادر پاسخ را خالی کنید.");
    } else {
      field.value = suggestedReply;
      setDraftNotice("پیشنهاد در کادر پاسخ درج شد و هنوز ارسال نشده است.");
    }
    field.focus();
  }

  return (
    <form action={action} onSubmit={() => setDraftNotice("")} data-testid="ticket-reply" className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
      <input type="hidden" name="ticketId" value={ticketId} />
      {suggestedReply && (
        <div className="space-y-2 rounded-xl border border-brand-200 bg-brand-50 p-4 text-sm">
          <p className="font-bold text-brand-700">پاسخ پیشنهادی · آزمایشی</p>
          <p className="leading-7 text-slate-700">{suggestedReply}</p>
          <button type="button" disabled={pending} onClick={insertDraft} className="rounded-lg border border-brand-300 bg-white px-3 py-1.5 font-bold text-brand-700 disabled:opacity-60">
            درج در کادر پاسخ
          </button>
          <p role="status" className="text-xs leading-6 text-slate-600">
            {draftNotice || "پاسخ را مرور کنید. درج متن، آن را برای کاربر ارسال نمی‌کند."}
          </p>
        </div>
      )}
      <label className="block text-sm">
        <span className="font-bold text-slate-700">نوشتن پاسخ</span>
        <textarea
          ref={editor}
          onChange={() => { if (draftNotice) setDraftNotice(""); }}
          name="body"
          rows={4}
          required
          minLength={2}
          maxLength={4000}
          placeholder="پاسخ یا توضیح خود را بنویسید…"
          className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2.5 leading-7"
        />
      </label>
      {state.error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{state.error}</p>}
      {state.ok && <p className="text-sm text-emerald-700">✓ پاسخ ثبت شد.</p>}
      <button
        type="submit"
        disabled={pending}
        className="rounded-xl bg-brand-600 px-6 py-2.5 font-bold text-white hover:bg-brand-700 disabled:opacity-60"
      >
        {pending ? "در حال ارسال…" : "ارسال پاسخ"}
      </button>
    </form>
  );
}
