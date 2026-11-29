import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.describe("BreatheShift Core Workflow & Accessibility", () => {
  test("full workflow: preset load, optimization, counterfactual lab, indoor, community, mocked AI, and axe audit", async ({
    page,
  }) => {
    // Mock /api/assistant so E2E never depends on live Gemini credentials
    await page.route("**/api/assistant", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          summary: "Mocked grounded explanation: morning walk shifted to midday dip.",
          actions: ["Ramesh: Morning Park Walk moved to 14:00."],
          reasoning: "Peak PM2.5 occurs at 07:00-09:00; 14:00 is substantially lower.",
          tradeOffs: ["Roadside walking cuts emissions but raises PM2.5 exposure."],
          limitations: ["Modeled scenario estimate."],
          evidenceIds: ["WHO_AQG_2021", "EPA_INDOOR_AIR"],
          followUpSuggestions: ["How to lower indoor PM2.5 at zero cost?"],
          isAiGenerated: true,
          modelUsed: "gemini-2.5-flash-mocked",
        }),
      });
    });

    await page.goto("/");

    // 1. Verify app opens directly into usable product
    await expect(page.getByRole("heading", { name: "BreatheShift" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Load Delhi Winter Smog Family Scenario/i })
    ).toBeVisible();

    // 2. Run axe accessibility check on Today view
    const axeToday = await new AxeBuilder({ page }).analyze();
    expect(axeToday.violations).toEqual([]);

    // 3. Load Delhi preset & verify preserved fixed commitments
    await page.getByRole("button", { name: /Load Delhi Winter Smog Family Scenario/i }).click();
    await expect(page.getByText(/2 fixed commitments preserved/i)).toBeVisible();

    // 4. Open Edit & What-If and perform a counterfactual slider/select change
    await page.getByRole("button", { name: "Edit & What-If", exact: true }).click();
    await expect(page.getByText(/Counterfactual Decision Lab/i)).toBeVisible();
    const axeLab = await new AxeBuilder({ page }).analyze();
    expect(axeLab.violations).toEqual([]);
    const select = page.locator("#cf-alt-act-office-commute");
    await select.selectOption("alt-commute-metro");
    await expect(page.getByText(/Operational Transport CO2e/i)).toBeVisible();

    // 5. Inspect Home & Community (Indoor Air + Community + Smog Day Card)
    await page.getByRole("button", { name: "Home & Community", exact: true }).click();
    await expect(page.getByText(/Conditional Ventilation Window/i)).toBeVisible();
    await expect(page.getByText(/Community Impact Multiplier/i)).toBeVisible();
    await expect(page.getByText(/BreatheShift — Smog Day Card/i)).toBeVisible();
    const axeHome = await new AxeBuilder({ page }).analyze();
    expect(axeHome.violations).toEqual([]);

    // 6. Ask AI Assistant (mocked) in AI & Science tab
    await page.getByRole("button", { name: "AI & Science", exact: true }).click();
    await page.getByRole("button", { name: /Ask Assistant/i }).click();
    await expect(page.getByText(/Mocked grounded explanation/i)).toBeVisible();
    const axeAi = await new AxeBuilder({ page }).analyze();
    expect(axeAi.violations).toEqual([]);

    // 8. Mobile responsiveness check (no horizontal overflow)
    await page.setViewportSize({ width: 375, height: 812 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflow).toBe(false);
  });
});
