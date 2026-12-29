"use client";

export default function PrintButton({ label = "🖨 چاپ / ذخیره‌ی PDF" }: { label?: string }) {
  return (
    <button onClick={() => window.print()} className="rounded-xl bg-brand-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-brand-700">
      {label}
    </button>
  );
}
