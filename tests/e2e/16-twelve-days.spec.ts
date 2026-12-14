import { test, expect } from "@playwright/test";

test("the 12 Days of Courage calendar is public and opens without signing in", async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const res = await page.goto("/12days?for=Emma&from=Sarah&preview=all");
  expect(res?.status()).toBe(200);
  expect(page.url()).not.toContain("/login");
  await expect(page).toHaveTitle("12 Days of Courage");
  await expect(page.locator("#envTo")).toHaveText("for Emma");
  await page.locator("#env").click({ force: true });
  await page.getByRole("button", { name: /open your calendar/ }).click();
  await expect(page.locator(".win")).toHaveCount(12);
  await page.getByRole("button", { name: /^Day 1,/ }).click();
  await expect(page.getByRole("dialog")).toContainText("A letter from Jacob");
  await ctx.close();
});
