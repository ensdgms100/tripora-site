import { AxeBuilder } from "@axe-core/playwright";
import { chromium } from "playwright";

const origin = process.env.PREVIEW_URL || "http://127.0.0.1:4175";
const browser = await chromium.launch({ headless: true });
let failures = 0;
try {
  for (const colorScheme of ["light", "dark"]) {
    const page = await (await browser.newContext({ colorScheme, reducedMotion: "reduce" })).newPage();
    for (const [route, ready] of [["/", "#strip button"], ["/journeys/rome", "#g-src"], ["/privacy.html", ".legal h1"]]) {
      await page.goto(new URL(route, origin).href, { waitUntil: "networkidle" });
      await page.locator(ready).first().waitFor({ timeout: 10000 });
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      failures += violations.length;
      console.log(`${violations.length ? "Issues" : "Passed"}: ${route} (${colorScheme})`);
      for (const issue of violations) for (const node of issue.nodes) console.error(`- ${issue.id}: ${node.target.join(", ")}: ${node.failureSummary}`);
    }
  }
} finally {
  await browser.close();
}
if (failures) process.exitCode = 1;
