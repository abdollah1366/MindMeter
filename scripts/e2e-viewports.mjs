import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const BASE = "http://localhost:3101";
const OUT = "C:/Users/Administrator/Desktop/MindMeter/MindMeter/docs/moca/screenshots/phase-13";
mkdirSync(OUT, { recursive: true });

const VIEWPORTS = [
  { name: "desktop-1920", width: 1920, height: 1080 },
  { name: "laptop-1366", width: 1366, height: 768 },
  { name: "tablet-landscape-1024", width: 1024, height: 768 },
  { name: "tablet-portrait-768", width: 768, height: 1024 },
  { name: "mobile-390", width: 390, height: 844 },
  { name: "mobile-small-360", width: 360, height: 800 },
];

const browser = await chromium.launch();
const results = [];
for (const vp of VIEWPORTS) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 120)); });
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 120)));
  await page.goto(`${BASE}/speech/moca`, { waitUntil: "load", timeout: 30000 });
  const overflowIntro = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const coverOk = await page.evaluate(() => {
    const img = document.querySelector('img[src*="moca-cover"]');
    return img ? img.naturalWidth > 0 : false;
  });
  await page.screenshot({ path: `${OUT}/intro-${vp.name}.png` });
  // login as admin
  await page.goto(`${BASE}/login`, { waitUntil: "load" });
  const inputs = page.locator('input:not([type="hidden"])');
  await inputs.first().fill("admin");
  await page.locator('input[type="password"]').first().fill("AdminTest123!");
  await page.getByRole("button", { name: "ورود" }).last().click();
  await page.waitForLoadState("load").catch(() => {});
  await page.waitForTimeout(1200);
  await page.goto(`${BASE}/speech/moca/dashboard`, { waitUntil: "load" }).catch(() => {});
  const overflowDash = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth).catch(() => -1);
  const dashText = (await page.locator("body").innerText().catch(() => "")).slice(0, 120).replace(/\n/g, " ");
  await page.screenshot({ path: `${OUT}/dashboard-${vp.name}.png` });
  results.push({ viewport: vp.name, overflowIntroPx: overflowIntro, overflowDashboardPx: overflowDash, coverLoaded: coverOk, consoleErrors: errors.slice(0, 3), dashboardHint: dashText });
  console.log(JSON.stringify(results[results.length - 1]));
  await ctx.close();
}
await browser.close();
console.log("VIEWPORT_TEST_DONE");
