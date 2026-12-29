import test from "node:test";
import assert from "node:assert/strict";
import {
  certificateHours,
  certificateHoursFromMinutes,
  certificateVerifyUrl,
  formatEnglishDate,
  toEnglishInstructorName,
  toEnglishName,
} from "../src/lib/certificate";

test("certificate hours never contain halves and always round up", () => {
  assert.deepEqual(certificateHours(1), { theory: 1, practical: 1 });
  assert.deepEqual(certificateHours(2), { theory: 2, practical: 1 });
  assert.deepEqual(certificateHours(3), { theory: 3, practical: 2 });
  assert.deepEqual(certificateHours(4), { theory: 4, practical: 2 });
  assert.deepEqual(certificateHours(5), { theory: 5, practical: 3 });
  assert.deepEqual(certificateHours(7), { theory: 7, practical: 4 });
  assert.deepEqual(certificateHours(2.1), { theory: 3, practical: 2 });
  assert.deepEqual(certificateHours(0), { theory: 1, practical: 1 });
});

test("certificate total hours from lesson minutes round up before splitting", () => {
  assert.deepEqual(certificateHoursFromMinutes(1), { total: 1, theory: 1, practical: 1 });
  assert.deepEqual(certificateHoursFromMinutes(61), { total: 2, theory: 2, practical: 1 });
  assert.deepEqual(certificateHoursFromMinutes(150), { total: 3, theory: 3, practical: 2 });
  assert.deepEqual(certificateHoursFromMinutes(241), { total: 5, theory: 5, practical: 3 });
});

test("English certificate date is Gregorian and readable", () => {
  const d = new Date(2026, 11, 29);
  assert.equal(formatEnglishDate(d), "December 29, 2026");
});

test("English name transliteration and explicit Latin name", () => {
  assert.equal(toEnglishName("مینا حسین زاده"), "Mina Hossein Zadeh");
  assert.equal(toEnglishName("عبدالله براتی"), "Abdollah Barati");
  assert.equal(toEnglishName("پریسا رضایی"), "Parisa Rezaei");
  assert.equal(toEnglishName("مینا حسین زاده", "Mina Hossein-Zadeh"), "Mina Hossein-Zadeh");
});

test("English instructor labels translate titles and teams", () => {
  assert.equal(toEnglishInstructorName("تیم آموزشی مایندمتر"), "MindMeter Academic Team");
  assert.equal(toEnglishInstructorName("دکتر علی رضایی"), "Dr. Ali Rezaei");
  assert.match(toEnglishInstructorName("کارشناس ارشد روان‌شناسی بالینی سارا احمدی"), /^M\.Sc\. in Clinical Psychology Sara Ahmadi$/);
  assert.equal(toEnglishInstructorName("دکتر علی رضایی", "Dr. Ali Rezaei"), "Dr. Ali Rezaei");
});

test("certificate verify URL points to the public verification page", () => {
  const url = certificateVerifyUrl("MM-FGK8-DMVM");
  assert.match(url, /^https?:\/\/.+\/certificates\/MM-FGK8-DMVM$/);
});
