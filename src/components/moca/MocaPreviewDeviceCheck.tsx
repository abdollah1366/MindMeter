"use client";

import { useState } from "react";
import { toPersianDigits } from "@/lib/scoring";
import type { MocaDeviceReport } from "@/lib/moca/flow";
import { MocaDeviceCheck } from "./MocaDeviceChecks";

/** بررسی سازگاری دستگاه برای نمای متخصص (فقط نمایش گزارش، بدون عبور به اجرا). */
export default function MocaPreviewDeviceCheck() {
  const [report, setReport] = useState<MocaDeviceReport | null>(null);
  return (
    <div className="space-y-3">
      <MocaDeviceCheck onChecked={(next) => setReport(next)} />
      {report && (
        <p className="rounded-xl bg-slate-50 p-3 text-base text-slate-700">
          نتیجه‌ی بررسی: {report.ready ? "دستگاه آماده‌ی اجرا است." : "این دستگاه برای اجرا آماده نیست."} ـ هشدار:{" "}
          {toPersianDigits(report.warningCount)} ـ مشکل: {toPersianDigits(report.failureCount)}
        </p>
      )}
    </div>
  );
}
