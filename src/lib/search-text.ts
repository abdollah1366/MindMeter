/**
 * نرمال‌سازی متن جستجو برای پیدا کردن سریع آزمون‌ها توسط متخصص:
 * یکسان‌سازی ی/ک عربی و فارسی، اعداد فارسی/عربی، حذف فاصله‌گذاری و نیم‌فاصله.
 */
export function normalizeSearchText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[‌ ]+/g, " ")
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[^\p{L}\p{N} ]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * آیا همه واژه‌های جستجو در متن هدف یافت می‌شوند؟
 * تطبیق روی ریشه واژه هم انجام می‌شود تا «معلمان» به «معلم» و «اضطراب‌ها» به «اضطراب» برسد.
 */
export function matchesSearch(query: string, ...fields: (string | null | undefined)[]): boolean {
  const q = normalizeSearchText(query);
  if (!q) return true;
  const haystackWords = normalizeSearchText(fields.filter(Boolean).join(" ")).split(" ").filter(Boolean);
  return q
    .split(" ")
    .every((word) => haystackWords.some((hw) => hw === word || hw.startsWith(word) || (hw.length >= 3 && word.startsWith(hw))));
}
