import { test, expect } from "@playwright/test";
import { login, sql } from "./helpers";

test("team page shows each team with its lead on top and members under them", async ({ page }) => {
  const [isaac] = await sql`select id, department_id from users where email = 'isaac@demo.cfk.test'`;
  const [dept] = await sql`select id, name, lead_id from departments where id = ${isaac.department_id}`;
  await sql`update departments set lead_id = ${isaac.id} where id = ${dept.id}`;
  try {
    await login(page, "sam");
    await page.goto("/team");
    await expect(page.getByRole("button", { name: "Teams" })).toHaveAttribute("aria-pressed", "true");
    const section = page.getByRole("region", { name: new RegExp(dept.name) });
    // Isaac leads the team; Sam (same department) is listed under him.
    const leadCard = section.getByRole("link", { name: /Isaac/ });
    await expect(leadCard.getByText("Leads the team")).toBeVisible();
    await expect(section.getByText(/^Under Isaac$/)).toBeVisible();
    await expect(section.getByRole("link", { name: /Sam Demo/ })).toBeVisible();
    await expect(section.getByRole("link", { name: /Sam Demo/ }).getByText("Leads the team")).toHaveCount(0);
    // The flat list with search still works.
    await page.getByRole("button", { name: "Everyone" }).click();
    await page.getByLabel("Search people").fill("Isaac");
    await expect(page.getByRole("heading", { name: /Isaac/ })).toHaveCount(1);
  } finally {
    await sql`update departments set lead_id = ${dept.lead_id} where id = ${dept.id}`;
  }
});
