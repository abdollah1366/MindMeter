"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  JALALI_MONTHS,
  currentJalaliYear,
  dateToJalali,
  formatJalaliInput,
  jalaliMonthLength,
  jalaliToDate,
  parseDateInputValue,
} from "@/lib/jalali";
import { tehranParts } from "@/lib/tehran-time";
import { toPersianDigits } from "@/lib/scoring";

const WEEKDAYS = ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"];

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function isoOf(y: number, m: number, d: number) {
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

/**
 * انتخاب‌گر تاریخ شمسی برای کل سایت. مقدار ارسالی به فرم همیشه میلادی ISO است
 * (`yyyy-mm-dd` یا با زمان `yyyy-mm-ddThh:mm`) تا پارس‌کننده‌های سمت سرور بدون تغییر کار کنند؛
 * فقط نمایش و تقویم شمسی است. با `value`/`onChange` به‌صورت کنترل‌شده هم قابل استفاده است.
 */
export default function JalaliDatePicker({
  name,
  defaultValue = "",
  value,
  onChange,
  required = false,
  includeTime = false,
  min,
  max,
  formId,
  id,
  className = "mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400",
  placeholder = "انتخاب تاریخ (شمسی)",
}: {
  name: string;
  defaultValue?: string;
  value?: string;
  onChange?: (iso: string) => void;
  required?: boolean;
  includeTime?: boolean;
  min?: string;
  max?: string;
  formId?: string;
  id?: string;
  className?: string;
  placeholder?: string;
}) {
  const initial = useMemo(() => (defaultValue ? parseDateInputValue(defaultValue) : null), [defaultValue]);
  const [internalIso, setInternalIso] = useState(initial?.iso ?? "");
  const [internalTime, setInternalTime] = useState(initial?.time && initial.time !== "00:00" ? initial.time : "12:00");
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const controlled = value !== undefined;
  const parsedValue = useMemo(() => (controlled && value ? parseDateInputValue(value) : null), [controlled, value]);
  const iso = controlled ? (parsedValue?.iso ?? "") : internalIso;
  const time = controlled && parsedValue?.time && parsedValue.time !== "00:00" ? parsedValue.time : internalTime;

  const today = useMemo(() => {
    const p = tehranParts(new Date());
    return dateToJalali(new Date(Date.UTC(p.y, p.m, p.day)));
  }, []);

  const selectedJalali = useMemo(() => {
    if (!iso) return null;
    const [y, m, d] = iso.split("-").map(Number);
    return dateToJalali(new Date(Date.UTC(y, m - 1, d)));
  }, [iso]);

  const [viewJy, setViewJy] = useState(selectedJalali?.jy ?? today.jy);
  const [viewJm, setViewJm] = useState(selectedJalali?.jm ?? today.jm);

  useEffect(() => {
    if (selectedJalali) {
      setViewJy(selectedJalali.jy);
      setViewJm(selectedJalali.jm);
    }
  }, [selectedJalali?.jy, selectedJalali?.jm]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const submitValue = iso ? (includeTime ? `${iso}T${time}` : iso) : "";

  function commit(nextIso: string, nextTime: string) {
    if (!controlled) {
      setInternalIso(nextIso);
      setInternalTime(nextTime);
    }
    onChange?.(nextIso ? (includeTime ? `${nextIso}T${nextTime}` : nextIso) : "");
  }

  const monthLength = jalaliMonthLength(viewJy, viewJm);
  const firstOfMonth = jalaliToDate(viewJy, viewJm, 1);
  const firstWeekday = (firstOfMonth.getUTCDay() + 1) % 7; // شنبه=۰
  const yearOptions = useMemo(() => {
    const cur = currentJalaliYear();
    return Array.from({ length: 101 }, (_, i) => cur + 1 - i);
  }, []);

  function shiftMonth(delta: number) {
    let jm = viewJm + delta;
    let jy = viewJy;
    if (jm > 12) { jm = 1; jy++; }
    if (jm < 1) { jm = 12; jy--; }
    setViewJy(jy);
    setViewJm(jm);
  }

  function pickDay(jd: number) {
    const g = jalaliToDate(viewJy, viewJm, jd);
    const nextIso = isoOf(g.getUTCFullYear(), g.getUTCMonth() + 1, g.getUTCDate());
    if (min && nextIso < min) return;
    if (max && nextIso > max) return;
    commit(nextIso, time);
    if (!includeTime) setOpen(false);
  }

  const display = iso ? `${formatJalaliInput(iso)}${includeTime ? ` ${time}` : ""}` : "";

  return (
    <div ref={rootRef} className="relative">
      <input type="hidden" name={name} value={submitValue} form={formId} />
      <div className="flex flex-wrap items-center gap-2">
        <input
          id={id}
          type="text"
          readOnly
          required={required}
          value={display ? toPersianDigits(display) : ""}
          placeholder={placeholder}
          onClick={() => setOpen((o) => !o)}
          aria-label={placeholder}
          className={className}
        />
        {includeTime && (
          <span className="flex items-center gap-1 text-xs text-slate-500">
            ساعت
            <select
              aria-label="ساعت"
              value={time.slice(0, 2)}
              onChange={(e) => commit(iso, `${e.target.value}:${time.slice(3)}`)}
              className="rounded-lg border border-slate-200 px-1.5 py-1.5 text-xs outline-none focus:border-brand-400"
            >
              {Array.from({ length: 24 }, (_, h) => (
                <option key={h} value={pad2(h)}>{toPersianDigits(pad2(h))}</option>
              ))}
            </select>
            :
            <select
              aria-label="دقیقه"
              value={time.slice(3)}
              onChange={(e) => commit(iso, `${time.slice(0, 2)}:${e.target.value}`)}
              className="rounded-lg border border-slate-200 px-1.5 py-1.5 text-xs outline-none focus:border-brand-400"
            >
              {Array.from({ length: 60 }, (_, m) => (
                <option key={m} value={pad2(m)}>{toPersianDigits(pad2(m))}</option>
              ))}
            </select>
          </span>
        )}
      </div>

      {open && (
        <div className="absolute z-40 mt-1 w-72 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl">
          <div className="flex items-center justify-between gap-2">
            <button type="button" aria-label="سال قبل" className="rounded-lg px-2 py-1 text-slate-500 hover:bg-slate-100" onClick={() => setViewJy((y) => y - 1)}>«</button>
            <button type="button" aria-label="ماه قبل" className="rounded-lg px-2 py-1 text-slate-500 hover:bg-slate-100" onClick={() => shiftMonth(-1)}>‹</button>
            <div className="flex items-center gap-1.5">
              <select
                aria-label="ماه"
                value={viewJm}
                onChange={(e) => setViewJm(Number(e.target.value))}
                className="rounded-lg border border-slate-200 px-1.5 py-1 text-xs font-bold outline-none focus:border-brand-400"
              >
                {JALALI_MONTHS.map((name2, i) => (
                  <option key={name2} value={i + 1}>{name2}</option>
                ))}
              </select>
              <select
                aria-label="سال"
                value={viewJy}
                onChange={(e) => setViewJy(Number(e.target.value))}
                className="rounded-lg border border-slate-200 px-1.5 py-1 text-xs font-bold outline-none focus:border-brand-400"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>{toPersianDigits(y)}</option>
                ))}
              </select>
            </div>
            <button type="button" aria-label="ماه بعد" className="rounded-lg px-2 py-1 text-slate-500 hover:bg-slate-100" onClick={() => shiftMonth(1)}>›</button>
            <button type="button" aria-label="سال بعد" className="rounded-lg px-2 py-1 text-slate-500 hover:bg-slate-100" onClick={() => setViewJy((y) => y + 1)}>»</button>
          </div>

          <div className="mt-2 grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-slate-400">
            {WEEKDAYS.map((d) => (
              <span key={d} className="py-1">{d}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-xs">
            {Array.from({ length: firstWeekday }, (_, i) => (
              <span key={`b${i}`} />
            ))}
            {Array.from({ length: monthLength }, (_, i) => i + 1).map((jd) => {
              const g = jalaliToDate(viewJy, viewJm, jd);
              const dayIso = isoOf(g.getUTCFullYear(), g.getUTCMonth() + 1, g.getUTCDate());
              const disabled = Boolean((min && dayIso < min) || (max && dayIso > max));
              const isSelected = dayIso === iso;
              const isToday = g.getTime() === jalaliToDate(today.jy, today.jm, today.jd).getTime();
              return (
                <button
                  key={jd}
                  type="button"
                  disabled={disabled}
                  onClick={() => pickDay(jd)}
                  className={`rounded-lg py-1.5 transition ${
                    isSelected
                      ? "bg-brand-600 font-extrabold text-white"
                      : isToday
                        ? "font-extrabold text-brand-700 ring-1 ring-brand-300 hover:bg-brand-50"
                        : "text-slate-700 hover:bg-slate-100"
                  } ${disabled ? "cursor-not-allowed opacity-30 hover:bg-transparent" : ""}`}
                >
                  {toPersianDigits(jd)}
                </button>
              );
            })}
          </div>

          <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2 text-xs">
            <button
              type="button"
              className="font-bold text-brand-700 hover:underline"
              onClick={() => {
                setViewJy(today.jy);
                setViewJm(today.jm);
              }}
            >
              امروز
            </button>
            <span className="flex gap-2">
              {iso && (
                <button type="button" className="text-rose-600 hover:underline" onClick={() => { commit("", time); setOpen(false); }}>
                  پاک‌کردن
                </button>
              )}
              <button type="button" className="font-bold text-slate-600 hover:underline" onClick={() => setOpen(false)}>
                بستن
              </button>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
