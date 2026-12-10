import { test, expect } from "@playwright/test";
import { as, sql, toast } from "./helpers";

test("RSVPs: answer from Home, potluck dishes show for everyone, admin sees who hasn't answered", async ({ browser }) => {
  const title = `E2E Potluck ${Date.now()}`;
  const [ev] = await sql`insert into events (title, type, starts_at, location, potluck) values (${title}, 'community', now() + interval '3 days', 'Jacob''s house', true) returning id`;

  // Home asks "Coming to …?"; Going on a potluck opens the event page to pick a dish.
  const sam = await as(browser, "sam");
  await sam.page.goto("/");
  const prompt = sam.page.locator("div", { hasText: `Coming to ${title}?` }).last();
  await expect(prompt).toBeVisible();
  await prompt.getByRole("button", { name: "Going" }).click();
  await sam.page.waitForURL(new RegExp(`/volunteer/events/${ev.id}$`));
  await sam.page.fill(`#bring-${ev.id}`, "Chocolate chip cookies");
  await sam.page.getByRole("button", { name: "Save", exact: true }).click();
  await toast(sam.page, /bringing Chocolate chip cookies/);
  const [row] = await sql`select r.status, r.bringing from event_rsvps r join users u on u.id = r.user_id where r.event_id = ${ev.id} and u.email = 'sam@demo.cfk.test'`;
  expect(row).toMatchObject({ status: "going", bringing: "Chocolate chip cookies" });

  // Another member sees Sam's dish and gets a heads-up when picking the same thing.
  const julia = await as(browser, "julia");
  await julia.page.goto(`/volunteer/events/${ev.id}`);
  await expect(julia.page.getByText("Chocolate chip cookies")).toBeVisible();
  await julia.page.getByRole("button", { name: "Maybe" }).click();
  await julia.page.fill(`#bring-${ev.id}`, "chocolate chip cookies");
  await expect(julia.page.getByText(/already said they're bringing that/)).toBeVisible();
  await julia.page.getByRole("button", { name: "Can't go" }).click();
  await toast(julia.page, /can't make this one/);
  await expect(julia.page.locator(`#bring-${ev.id}`)).toHaveCount(0);

  // Admin: headcount, who hasn't answered, and a reminder (only once an hour).
  const admin = await as(browser, "jacob");
  await admin.page.goto(`/volunteer/events/${ev.id}`);
  await expect(admin.page.getByRole("heading", { name: /Haven't answered/ })).toBeVisible();
  await admin.page.getByRole("button", { name: "Remind them" }).click();
  await toast(admin.page, /Reminder sent to \d+/);
  const [{ n }] = await sql`select count(*)::int as n from notifications where type = 'event_rsvp' and href = ${`/volunteer/events/${ev.id}`}`;
  expect(n).toBeGreaterThan(0);
  const [{ samGot }] = await sql`select count(*)::int as "samGot" from notifications n join users u on u.id = n.user_id where n.type = 'event_rsvp' and n.href = ${`/volunteer/events/${ev.id}`} and u.email = 'sam@demo.cfk.test'`;
  expect(samGot).toBe(0); // already answered
  await admin.page.getByRole("button", { name: "Remind them" }).click();
  await expect(admin.page.getByRole("alert").filter({ hasText: /already sent a reminder/ }).first()).toBeVisible();

  await sql`delete from events where id = ${ev.id}`;
  await sam.ctx.close(); await julia.ctx.close(); await admin.ctx.close();
});
