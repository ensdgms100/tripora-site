import { AxeBuilder } from "@axe-core/playwright";
import { chromium } from "playwright";

const origin = process.env.PREVIEW_URL || "http://127.0.0.1:4175";
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext();
const page = await context.newPage();
let failures = 0;
try {
  for (const route of ["/", "/journeys/tripiva-rome-three-days-2026"]) {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(new URL(route, origin).href, { waitUntil: "domcontentloaded" });
    if (route === "/") await page.locator("#guide-grid .guide-card").first().waitFor({ state: "visible", timeout: 10000 });
    await page.evaluate(() => document.querySelectorAll(".reveal-on-scroll").forEach((element) => element.classList.add("is-visible")));
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    const violations = results.violations;
    if (violations.length) {
      failures += violations.length;
      console.error(`Accessibility issues on ${route}:`);
      for (const issue of violations) {
        console.error(`- ${issue.impact}: ${issue.id} — ${issue.help}`);
        for (const node of issue.nodes) console.error(`  ${node.target.join(", ")}: ${node.failureSummary}`);
      }
    } else {
      console.log(`Accessibility scan passed: ${route}`);
    }
  }
} finally {
  await browser.close();
}
if (failures) process.exitCode = 1;
