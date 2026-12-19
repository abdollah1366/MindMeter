/**
 * خروجی مجاز مدیران همکاری (CSV و XLSX) بدون وابستگی خارجی.
 * فقط در مسیر API دارای کنترل مجوز و ثبت حسابرسی استفاده می‌شود.
 * این فایل خالص است تا در تست‌ها نیز قابل استفاده باشد.
 */

export type ExportColumn = { key: string; header: string; width?: number };
export type ExportRow = Record<string, string | number | null | undefined>;
export type ExportFormat = "csv" | "xlsx";

/** جلوگیری از تزریق فرمول در CSV (Excel/Sheets) */
export function guardCsvCell(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

function cellText(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  return typeof value === "number" ? (Number.isFinite(value) ? String(value) : "") : String(value);
}

export function toCsv(columns: ExportColumn[], rows: ExportRow[]): string {
  const esc = (value: string | number | null | undefined, guard: boolean) => {
    let s = cellText(value);
    if (guard) s = guardCsvCell(s);
    return /[",\r\n]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines: string[] = [];
  lines.push(columns.map((c) => esc(c.header, false)).join(","));
  for (const row of rows) {
    lines.push(columns.map((c) => esc(row[c.key], true)).join(","));
  }
  // BOM برای نمایش صحیح فارسی در Excel ویندوز
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

// ───────────────────────────── نویسنده‌ی حداقلی XLSX (ZIP بدون فشرده‌سازی) ─────────────────────────────

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(buf: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

type ZipEntry = { name: string; data: Buffer };

export function zipStore(entries: ZipEntry[], date = new Date()): Buffer {
  const dosTime = ((date.getHours() & 0x1f) << 11) | ((date.getMinutes() & 0x3f) << 5) | ((date.getSeconds() >> 1) & 0x1f);
  const dosDate = (((Math.max(1980, date.getFullYear()) - 1980) & 0x7f) << 9) | (((date.getMonth() + 1) & 0x0f) << 5) | (date.getDate() & 0x1f);
  const chunks: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  const FLAG_UTF8 = 0x0800;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, "utf8");
    const data = entry.data;
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4); // version needed
    local.writeUInt16LE(FLAG_UTF8, 6);
    local.writeUInt16LE(0, 8); // stored
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    chunks.push(local, name, data);

    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4); // version made by
    cd.writeUInt16LE(20, 6); // version needed
    cd.writeUInt16LE(FLAG_UTF8, 8);
    cd.writeUInt16LE(0, 10);
    cd.writeUInt16LE(dosTime, 12);
    cd.writeUInt16LE(dosDate, 14);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(data.length, 20);
    cd.writeUInt32LE(data.length, 24);
    cd.writeUInt16LE(name.length, 28);
    cd.writeUInt16LE(0, 30); // extra
    cd.writeUInt16LE(0, 32); // comment
    cd.writeUInt16LE(0, 34); // disk
    cd.writeUInt16LE(0, 36); // internal attrs
    cd.writeUInt32LE(0, 38); // external attrs
    cd.writeUInt32LE(offset, 42);
    central.push(cd, name);
    offset += 30 + name.length + data.length;
  }
  const centralBuf = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);
  return Buffer.concat([...chunks, centralBuf, eocd]);
}

function xmlEscape(value: string): string {
  // حذف کاراکترهای غیرمجاز XML 1.0
  const clean = value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, " ");
  return clean
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function colLetter(index: number): string {
  let n = index + 1;
  let out = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function safeSheetName(raw: string): string {
  const name = raw.replace(/[\\/?*[\]:]/g, " ").trim().slice(0, 31) || "Sheet1";
  return name;
}

/**
 * ساخت فایل XLSX معتبر با یک برگه و سلول‌های inlineStr/عدد.
 * همه‌ی سلول‌های متنی به‌صورت inlineStr ذخیره می‌شوند تا تزریق فرمول ممکن نباشد.
 */
export function toXlsx(columns: ExportColumn[], rows: ExportRow[], sheetName = "Applications"): Buffer {
  const sheetRows: string[] = [];
  const rowXml = (values: (string | number | null | undefined)[], r: number) => {
    const cells = values.map((raw, ci) => {
      const ref = `${colLetter(ci)}${r}`;
      if (raw === null || raw === undefined || raw === "") return "";
      if (typeof raw === "number" && Number.isFinite(raw)) return `<c r="${ref}"><v>${raw}</v></c>`;
      const text = xmlEscape(String(raw)).slice(0, 32000);
      return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${text}</t></is></c>`;
    });
    return `<row r="${r}">${cells.join("")}</row>`;
  };
  sheetRows.push(rowXml(columns.map((c) => c.header), 1));
  rows.forEach((row, i) => sheetRows.push(rowXml(columns.map((c) => row[c.key]), i + 2)));

  const colsXml = columns.length
    ? `<cols>${columns.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width ?? 18}" customWidth="1"/>`).join("")}</cols>`
    : "";
  const sheet =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<sheetViews><sheetView workbookViewId="0" rightToLeft="1"/></sheetViews>` +
    colsXml +
    `<sheetData>${sheetRows.join("")}</sheetData></worksheet>`;

  const workbook =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    `<sheets><sheet name="${xmlEscape(safeSheetName(sheetName))}" sheetId="1" r:id="rId1"/></sheets></workbook>`;

  const workbookRels =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>` +
    `</Relationships>`;

  const rootRels =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
    `</Relationships>`;

  const contentTypes =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
    `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
    `</Types>`;

  return zipStore([
    { name: "[Content_Types].xml", data: Buffer.from(contentTypes, "utf8") },
    { name: "_rels/.rels", data: Buffer.from(rootRels, "utf8") },
    { name: "xl/workbook.xml", data: Buffer.from(workbook, "utf8") },
    { name: "xl/_rels/workbook.xml.rels", data: Buffer.from(workbookRels, "utf8") },
    { name: "xl/worksheets/sheet1.xml", data: Buffer.from(sheet, "utf8") },
  ]);
}

export const CAREER_EXPORT_COLUMNS: ExportColumn[] = [
  { key: "trackingCode", header: "کد پیگیری", width: 20 },
  { key: "reference", header: "مرجع داخلی", width: 20 },
  { key: "source", header: "منبع", width: 20 },
  { key: "position", header: "موقعیت", width: 28 },
  { key: "formVersion", header: "نسخه‌ی فرم", width: 12 },
  { key: "fullName", header: "نام متقاضی", width: 24 },
  { key: "phone", header: "شماره تماس", width: 16 },
  { key: "status", header: "وضعیت داخلی", width: 20 },
  { key: "publicStatus", header: "وضعیت نمایشی متقاضی", width: 22 },
  { key: "submittedAt", header: "تاریخ ثبت (جلالی)", width: 20 },
  { key: "updatedAt", header: "آخرین به‌روزرسانی (جلالی)", width: 20 },
  { key: "totalScore", header: "امتیاز کل (از ۱۰۰)", width: 14 },
  { key: "bandLabel", header: "باند پیشنهادی", width: 24 },
  { key: "assessmentStatus", header: "وضعیت ارزیابی", width: 14 },
  { key: "completedWeightPct", header: "درصد وزن تکمیل‌شده", width: 14 },
  { key: "aiFailed", header: "تحلیل‌های ناموفق", width: 12 },
  { key: "consents", header: "رضایت‌های ثبت‌شده", width: 24 },
  { key: "talentPool", header: "بانک استعدادها", width: 16 },
];
