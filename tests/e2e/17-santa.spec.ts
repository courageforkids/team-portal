import { test, expect } from "@playwright/test";
import { as, sql, toast } from "./helpers";

test("secret santa: join, wishlists, a pre-set match, draw, and everyone sees only their own match", async ({ browser }) => {
  await sql`DELETE FROM santa_exchanges`;
  const admin = await as(browser, "jacob");
  await admin.page.goto("/santa");
  await admin.page.fill("#santa-budget", "$20");
  await admin.page.getByRole("button", { name: "Start Secret Santa" }).click();
  await toast(admin.page, /Secret Santa is open/);

  for (const who of ["david", "julia", "sam"]) {
    const m = await as(browser, who);
    await m.page.goto("/santa");
    await m.page.getByRole("button", { name: "Join Secret Santa" }).click();
    await m.page.getByRole("button", { name: "Count me in" }).click();
    await toast(m.page, /You're in/);
    await expect(m.page.getByText("Run it")).toHaveCount(0);
    await m.ctx.close();
  }

  await admin.page.reload();
  await admin.page.fill("#wishlist", "Sour candy\nhttps://example.com/hoodie");
  await admin.page.getByRole("button", { name: "Save wishlist" }).click();
  await toast(admin.page, "Wishlist saved.");
  const ids = Object.fromEntries((await sql`SELECT id, email FROM users WHERE email IN ('julia@demo.cfk.test','sam@demo.cfk.test')`).map((r) => [String(r.email).split("@")[0], String(r.id)]));
  await admin.page.selectOption("#match-giver", ids.julia);
  await admin.page.selectOption("#match-recipient", ids.sam);
  await admin.page.getByRole("button", { name: "Set match" }).click();
  await toast(admin.page, /Match saved/);
  await admin.page.getByRole("button", { name: "Draw names" }).click();
  await admin.page.getByRole("dialog").getByRole("button", { name: "Draw names" }).click();
  await toast(admin.page, /Names drawn for 4 people/);
  await expect(admin.page.getByText(/You're getting a gift for/)).toBeVisible();

  const julia = await as(browser, "julia");
  await julia.page.goto("/santa");
  await expect(julia.page.getByRole("heading", { name: /getting a gift for Sam Demo/ })).toBeVisible();
  await expect(julia.page.getByText("Run it")).toHaveCount(0);
  await julia.ctx.close();

  const rows = await sql`SELECT user_id, recipient_id FROM santa_participants`;
  expect(rows).toHaveLength(4);
  expect(new Set(rows.map((r) => r.recipient_id)).size).toBe(4);
  for (const r of rows) expect(r.recipient_id).not.toBe(r.user_id);
  await admin.ctx.close();
});
