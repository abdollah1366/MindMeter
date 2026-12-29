import { absoluteUrl } from "./site";

/**
 * ابزارهای مشترک گواهی پایان دوره:
 * - ساعت آموزش تئوری/عملی (همیشه عدد صحیح و رو به بالا، بدون نیم‌ساعت)
 * - تاریخ میلادی نسخه‌ی انگلیسی
 * - آوانویسی نام و عنوان انگلیسی برای گواهی بین‌المللی
 */

/** از مجموع دقیقه‌های درس‌ها، ساعت کل و تفکیک تئوری/عملی را برمی‌گرداند. */
export function certificateHoursFromMinutes(minutes: number) {
  const total = Math.max(1, Math.ceil((Number.isFinite(minutes) ? minutes : 0) / 60));
  const { theory, practical } = certificateHours(total);
  return { total, theory, practical };
}

/**
 * ساعت دوره هر چه باشد (حتی اعشاری)، ابتدا رو به بالا گرد می‌شود؛
 * ساعت تئوری برابر کل دوره و ساعت عملی نصف آن است که آن هم رو به بالا گرد می‌شود.
 * خروجی همیشه عدد صحیح است و هرگز نیم‌ساعت ندارد.
 */
export function certificateHours(totalHours: number) {
  const safe = Number.isFinite(totalHours) ? totalHours : 0;
  const theory = Math.max(1, Math.ceil(safe));
  const practical = Math.max(1, Math.ceil(theory / 2));
  return { theory, practical };
}

/** تاریخ صدور نسخه‌ی انگلیسی: میلادی و به فرمت خوانا (مثلاً December 29, 2026) */
export function formatEnglishDate(date: Date) {
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    calendar: "gregory",
  }).format(date);
}

/** نشانی کامل صفحه‌ی استعلام گواهی که در QR کد قرار می‌گیرد */
export function certificateVerifyUrl(code: string) {
  return absoluteUrl(`/certificates/${encodeURIComponent(code)}`);
}

const PERSIAN_RE = /[\u0600-\u06FF]/;

function normalizeFa(input: string) {
  return input
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[أإ]/g, "ا")
    .replace(/[ةۀ]/g, "ه")
    .replace(/[ؤ]/g, "و")
    .replace(/[ئ]/g, "ی")
    .replace(/[\u200c\u200f\u200e]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** واژه‌نامه‌ی نام‌ها و نام‌های خانوادگی رایج برای آوانویسی باکیفیت‌تر */
const WORDS: Record<string, string> = {
  // نام‌های مردانه
  "محمد": "Mohammad", "علی": "Ali", "حسین": "Hossein", "حسن": "Hassan", "رضا": "Reza",
  "مهدی": "Mehdi", "احمد": "Ahmad", "محمود": "Mahmoud", "امیر": "Amir", "امیرحسین": "Amirhossein",
  "ابوالفضل": "Abolfazl", "محمدحسین": "Mohammadhossein", "محمدرضا": "Mohammadreza", "محمدعلی": "Mohammadali",
  "سعید": "Saeed", "مسعود": "Masoud", "مرتضی": "Morteza", "مصطفی": "Mostafa", "مجید": "Majid",
  "حمید": "Hamid", "فرهاد": "Farhad", "فرزاد": "Farzad", "کاوه": "Kaveh", "کیوان": "Keyvan",
  "بهرام": "Bahram", "بهزاد": "Behzad", "بابک": "Babak", "آرمان": "Arman", "آرش": "Arash",
  "امین": "Amin", "ایمان": "Iman", "پویا": "Pouya", "پیمان": "Peyman", "سینا": "Sina",
  "سهیل": "Soheil", "سامان": "Saman", "شاهین": "Shahin", "شایان": "Shayan", "عرفان": "Erfan",
  "کامران": "Kamran", "کیان": "Kian", "میلاد": "Milad", "نوید": "Navid", "نیما": "Nima",
  "هادی": "Hadi", "وحید": "Vahid", "یاسر": "Yaser", "یوسف": "Yousef", "ابراهیم": "Ebrahim",
  "اسماعیل": "Esmail", "اسحاق": "Eshaq", "یعقوب": "Yaghoub", "موسی": "Mousa", "عیسی": "Issa",
  "داوود": "Davoud", "سلیمان": "Soleiman", "سهراب": "Sohrab", "فریدون": "Fereydoun", "بهنام": "Behnam",
  "پدرام": "Pedram", "پیروز": "Pirouz", "رامین": "Ramin", "سپهر": "Sepehr", "شهریار": "Shahriar",
  "فرشاد": "Farshad", "کوروش": "Kourosh", "داریوش": "Dariush", "خشایار": "Khashayar", "آریا": "Aria",
  "بردیا": "Bardia", "سیاوش": "Siavash", "شهاب": "Shahab", "فرزین": "Farzin", "عبدالله": "Abdollah",
  "عبدالرضا": "Abdolreza", "عبدالحسین": "Abdolhossein", "عبدالکریم": "Abdolkarim", "عبدالرحیم": "Abdolrahim",
  "عبدالمجید": "Abdolmajid", "عبدالغفور": "Abdolghafour", "عبدالناصر": "Abdolnaser",
  // نام‌های زنانه
  "فاطمه": "Fatemeh", "زهرا": "Zahra", "مریم": "Maryam", "سارا": "Sara", "مینا": "Mina",
  "ندا": "Neda", "نگار": "Negar", "نسرین": "Nasrin", "ناهید": "Nahid", "شیما": "Shima",
  "شیرین": "Shirin", "شادی": "Shadi", "شبنم": "Shabnam", "شکوفه": "Shokoufeh", "سمیرا": "Samira",
  "سپیده": "Sepideh", "سحر": "Sahar", "سمانه": "Samaneh", "سوده": "Soudeh", "سیمین": "Simin",
  "سوسن": "Sousan", "ساناز": "Sanaz", "الناز": "Elnaz", "الهام": "Elham", "الهه": "Elaheh",
  "اکرم": "Akram", "اعظم": "Azam", "اشرف": "Ashraf", "آذر": "Azar", "آتوسا": "Atousa",
  "آناهیتا": "Anahita", "آزاده": "Azadeh", "آزیتا": "Azita", "پریسا": "Parisa", "پریا": "Parya",
  "پریناز": "Parinaz", "پگاه": "Pegah", "پریوش": "Parivash", "پروانه": "Parvaneh", "پروین": "Parvin",
  "تینا": "Tina", "تارا": "Tara", "ترانه": "Taraneh", "جمیله": "Jamileh", "حانیه": "Haniyeh",
  "حدیثه": "Hadiseh", "حمیده": "Hamideh", "خدیجه": "Khadijeh", "خاطره": "Khatereh", "دلارام": "Delaram",
  "دنیا": "Donya", "راضیه": "Razieh", "رقیه": "Roghieh", "رویا": "Roya", "زینب": "Zeinab",
  "سمیه": "Somayeh", "سهیلا": "Soheila", "شراره": "Sharareh", "شهلا": "Shahla", "صبا": "Saba",
  "صدیقه": "Sedigheh", "طاهره": "Tahereh", "طیبه": "Tayebeh", "عاطفه": "Atefeh", "عذرا": "Ozra",
  "عسل": "Asal", "فرشته": "Fereshteh", "فرزانه": "Farzaneh", "فرناز": "Farnaz", "فریبا": "Fariba",
  "فروغ": "Forough", "لیلا": "Leila", "لیلی": "Leili", "محبوبه": "Mahboubeh", "محدثه": "Mohaddeseh",
  "مرضیه": "Marzieh", "معصومه": "Masoumeh", "منیره": "Monireh", "منصوره": "Mansoureh", "مهتاب": "Mahtab",
  "مهسا": "Mahsa", "مهدیه": "Mahdieh", "مهناز": "Mahnaz", "مهوش": "Mahvash", "میترا": "Mitra",
  "نازیلا": "Nazila", "نازنین": "Nazanin", "نرگس": "Narges", "نفیسه": "Nafiseh", "هدیه": "Hediyeh",
  "هما": "Homa", "هستی": "Hasti", "یاسمن": "Yasaman", "یلدا": "Yalda", "زاده": "Zadeh",
  // نام‌های خانوادگی و واژه‌های رایج
  "احمدی": "Ahmadi", "محمدی": "Mohammadi", "حسینی": "Hosseini", "رضایی": "Rezaei", "موسوی": "Mousavi",
  "کریمی": "Karimi", "حیدری": "Heydari", "صادقی": "Sadeghi", "رحیمی": "Rahimi", "قاسمی": "Ghasemi",
  "کاظمی": "Kazemi", "جعفری": "Jafari", "مرادی": "Moradi", "نوری": "Nouri", "شریفی": "Sharifi",
  "یوسفی": "Yousefi", "اکبری": "Akbari", "فرهادی": "Farhadi", "عباسی": "Abbasi", "ابراهیمی": "Ebrahimi",
  "مهدوی": "Mahdavi", "هاشمی": "Hashemi", "طاهری": "Taheri", "قربانی": "Ghorbani", "سلطانی": "Soltani",
  "زمانی": "Zamani", "باقری": "Bagheri", "کوهستانی": "Kouhestani", "براتی": "Barati", "نجفی": "Najafi",
  "صالحی": "Salehi", "امینی": "Amini", "امیری": "Amiri", "رستمی": "Rostami", "رجبی": "Rajabi",
  "ملکی": "Maleki", "شفیعی": "Shafiei", "شکری": "Shokri", "عبادی": "Ebadi", "عزیزی": "Azizi",
  "غفاری": "Ghaffari", "فتحی": "Fathi", "فرجی": "Faraji", "قادری": "Ghaderi", "کمالی": "Kamali",
  "گلستانی": "Golestani", "محمدپور": "Mohammadpour", "محمودی": "Mahmoudi", "نادری": "Naderi",
  "نیکنام": "Niknam", "وحیدی": "Vahidi", "هدایتی": "Hedayati", "یزدانی": "Yazdani", "شمس": "Shams",
  "پور": "Pour", "نژاد": "Nezhad", "تبار": "Tabar", "دوست": "Doost", "منش": "Manesh", "خواه": "Khah",
  "پناه": "Panah", "بخش": "Bakhsh", "زاد": "Zad", "فر": "Far", "جو": "Jou", "پارسا": "Parsa",
  // عنوان‌ها و واژه‌های مدرس
  "دکتر": "Dr.", "استاد": "Professor", "دانشیار": "Associate Professor", "مربی": "Lecturer",
  "روانشناس": "Psychologist", "روانپزشک": "Psychiatrist", "پزشک": "Physician", "کارشناس": "M.Sc.",
  "ارشد": "Senior", "بالینی": "Clinical", "عمومی": "General", "تیم": "Team", "آموزشی": "Academic",
  "مایندمتر": "MindMeter", "آکادمی": "Academy",
};

const PHRASES: Array<[RegExp, string]> = [
  [/تیم\s+آموزشی\s+مایندمتر/g, "MindMeter Academic Team"],
  [/کارشناس\s+ارشد\s+روان\s*شناسی\s+بالینی/g, "M.Sc. in Clinical Psychology"],
  [/کارشناس\s+ارشد\s+روان\s*شناسی/g, "M.Sc. in Psychology"],
  [/روان\s*شناس\s+بالینی/g, "Clinical Psychologist"],
  [/روان\s*پزشک/g, "Psychiatrist"],
  [/کارشناس\s+ارشد/g, "M.Sc."],
  [/روان\s*شناس/g, "Psychologist"],
];

function titleCaseLatin(s: string) {
  return s
    .split(/(\s+|-)/)
    .map((part) => (part && /^[a-z]/.test(part) ? part[0].toUpperCase() + part.slice(1) : part))
    .join("");
}

function transliterateWord(rawWord: string) {
  const word = normalizeFa(rawWord).replace(/[^آ-یA-Za-z0-9]/g, "");
  if (!word) return "";
  if (!PERSIAN_RE.test(word)) return word;
  const dict = WORDS[word];
  if (dict) return dict;

  const chars = [...word];
  let out = "";
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const next = chars[i + 1] ?? "";
    const start = i === 0;
    switch (ch) {
      case "ا":
      case "آ":
        out += start ? "A" : "a";
        break;
      case "ب": out += "b"; break;
      case "پ": out += "p"; break;
      case "ت": case "ط": out += "t"; break;
      case "ث": case "س": case "ص": out += "s"; break;
      case "ج": out += "j"; break;
      case "چ": out += "ch"; break;
      case "ح": case "ه":
        if (ch === "ه" && i === chars.length - 1 && !start) out += "eh";
        else out += "h";
        break;
      case "خ": out += "kh"; break;
      case "د": out += "d"; break;
      case "ذ": case "ز": case "ض": case "ظ": out += "z"; break;
      case "ر": out += "r"; break;
      case "ژ": out += "zh"; break;
      case "ش": out += "sh"; break;
      case "ع": out += start ? "A" : "a"; break;
      case "غ": case "ق": out += "gh"; break;
      case "ف": out += "f"; break;
      case "ک": out += "k"; break;
      case "گ": out += "g"; break;
      case "ل": out += "l"; break;
      case "م": out += "m"; break;
      case "ن": out += "n"; break;
      case "و":
        if (start) out += "V";
        else if (/[اآیوه]/.test(next)) out += "v";
        else out += "u";
        break;
      case "ی":
        if (start) out += "Y";
        else out += "i";
        break;
      default:
        out += ch;
    }
  }
  return titleCaseLatin(out);
}

function transliterateWords(input: string) {
  return normalizeFa(input)
    .split(" ")
    .map(transliterateWord)
    .filter(Boolean)
    .join(" ");
}

/** آوانویسی نام کامل فارسی به لاتین؛ اگر خود کاربر نام لاتین داده باشد همان استفاده می‌شود. */
export function toEnglishName(fullName: string, explicit?: string | null) {
  const preferred = (explicit ?? "").trim().replace(/\s+/g, " ");
  if (preferred && !PERSIAN_RE.test(preferred)) return preferred;
  return transliterateWords(fullName) || preferred || "MindMeter Learner";
}

/** برچسب انگلیسی مدرس: عنوان‌های رایج ترجمه و باقی نام‌ها آوانویسی می‌شوند. */
export function toEnglishInstructorName(raw: string, explicit?: string | null) {
  const preferred = (explicit ?? "").trim().replace(/\s+/g, " ");
  if (preferred && !PERSIAN_RE.test(preferred)) return preferred;
  let text = normalizeFa(raw);
  if (!text) return "MindMeter Academic Team";
  const tokens: string[] = [];
  for (const [re, en] of PHRASES) {
    text = text.replace(re, () => {
      tokens.push(en);
      return ` \u0000${tokens.length - 1}\u0000 `;
    });
  }
  const parts = text.split(/\s+/).flatMap((part) => {
    const m = /^\u0000(\d+)\u0000$/.exec(part);
    if (m) return [tokens[Number(m[1])]];
    if (!part) return [];
    if (!PERSIAN_RE.test(part)) return [part];
    // واژه‌های ترکیبی مثل «روان‌شناس» پس از normalizeFa با فاصله جدا شده‌اند
    return [transliterateWord(part)];
  });
  return parts.filter(Boolean).join(" ").replace(/\s+/g, " ").trim() || "MindMeter Academic Team";
}
