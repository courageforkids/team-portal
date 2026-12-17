import { test, expect, type Page } from "@playwright/test";
import { as, sql, toast } from "./helpers";

/** A big PNG made in the browser, so the upload has to be shrunk on the "phone" first. */
async function bigPng(page: Page, color: string) {
  const b64 = await page.evaluate((c) => {
    const cv = document.createElement("canvas");
    cv.width = 3000; cv.height = 2000;
    const x = cv.getContext("2d")!;
    x.fillStyle = c; x.fillRect(0, 0, 3000, 2000);
    x.fillStyle = "#fff"; x.fillRect(100, 100, 800, 400);
    return cv.toDataURL("image/png").split(",")[1];
  }, color);
  return Buffer.from(b64, "base64");
}

test.skip("photo albums: create, add photos (shrunk to JPEG), view, delete your own, admin deletes the album", async ({ browser }) => {
  const title = `E2E Album ${Date.now()}`;
  const julia = await as(browser, "julia");
  await julia.page.goto("/photos");
  await expect(julia.page.getByText(/don't add photos of patients/)).toBeVisible();
  await julia.page.getByRole("button", { name: "New album" }).click();
  await julia.page.fill("#album-title", title);
  await julia.page.getByRole("button", { name: "Create album" }).click();
  await julia.page.waitForURL(/\/photos\/[0-9a-f-]{36}$/);
  const albumId = julia.page.url().split("/").pop()!;

  const [a, b] = [await bigPng(julia.page, "#c0392b"), await bigPng(julia.page, "#2c7be5")];
  await julia.page.setInputFiles("#album-upload", [
    { name: "party-1.png", mimeType: "image/png", buffer: a },
    { name: "party-2.png", mimeType: "image/png", buffer: b },
  ]);
  await toast(julia.page, "2 photos added");
  await expect(julia.page.getByRole("button", { name: /Open photo/ })).toHaveCount(2);
  const stored = await sql`select id, mime_type, size from files where owner_type = 'album' and owner_id = ${albumId}`;
  expect(stored).toHaveLength(2);
  for (const f of stored) { expect(f.mime_type).toBe("image/jpeg"); expect(f.size).toBeLessThan(4 * 1024 * 1024); }

  // Another member sees the album, can open and download photos, but can't delete Julia's.
  const sam = await as(browser, "sam");
  await sam.page.goto("/photos");
  await sam.page.getByRole("link", { name: new RegExp(title) }).click();
  await sam.page.getByRole("button", { name: /Open photo 1/ }).click();
  await expect(sam.page.getByRole("dialog", { name: "Photo 1 of 2" })).toBeVisible();
  await expect(sam.page.getByRole("link", { name: "Download photo" })).toBeVisible();
  await expect(sam.page.getByRole("button", { name: "Delete photo" })).toHaveCount(0);
  expect((await sam.page.request.get(`/api/files/${stored[0].id}?inline=1`)).status()).toBe(200);
  await sam.page.keyboard.press("Escape");
  await expect(sam.page.getByRole("button", { name: "Rename album" })).toHaveCount(0);

  // Sam adds one and removes it again.
  await sam.page.setInputFiles("#album-upload", [{ name: "mine.png", mimeType: "image/png", buffer: await bigPng(sam.page, "#27ae60") }]);
  await toast(sam.page, "Photo added");
  await expect(sam.page.getByRole("button", { name: /Open photo/ })).toHaveCount(3);
  // Julia can't delete the album while it holds someone else's photo.
  await julia.page.reload();
  await expect(julia.page.getByRole("button", { name: "Rename album" })).toBeVisible();
  await expect(julia.page.getByRole("button", { name: "Delete album" })).toHaveCount(0);
  await sam.page.getByRole("button", { name: /Open photo 3 from Sam/ }).click();
  sam.page.once("dialog", (d) => d.accept());
  await sam.page.getByRole("button", { name: "Delete photo" }).click();
  await toast(sam.page, "Photo removed");
  await sam.page.keyboard.press("Escape");
  await expect(sam.page.getByRole("button", { name: /Open photo/ })).toHaveCount(2);

  // Signed-out visitors can't load album photos.
  const anon = await browser.newContext();
  expect((await (await anon.newPage()).request.get(`/api/files/${stored[0].id}?inline=1`)).status()).toBe(401);
  await anon.close();

  // Admin deletes the whole album.
  const admin = await as(browser, "jacob");
  await admin.page.goto(`/photos/${albumId}`);
  await admin.page.getByRole("button", { name: "Delete album" }).click();
  await admin.page.getByRole("dialog").getByRole("button", { name: "Delete album" }).click();
  await admin.page.waitForURL(/\/photos$/);
  expect(await sql`select 1 from albums where id = ${albumId}`).toHaveLength(0);
  expect(await sql`select 1 from files where owner_type = 'album' and owner_id = ${albumId}`).toHaveLength(0);
  await julia.ctx.close(); await sam.ctx.close(); await admin.ctx.close();
});

test("leaderboard: points for meetings and approved hours, week streak on Home, admins aren't ranked", async ({ browser }) => {
  const julia = await as(browser, "julia");
  const pointsOf = async () => {
    await julia.page.goto("/leaderboard");
    const row = julia.page.getByRole("listitem").filter({ hasText: "Julia" });
    return (await row.count()) ? Number((await row.locator("b").first().textContent()) ?? 0) : 0;
  };
  const before = await pointsOf();
  const [u] = await sql`select id from users where email = 'julia@demo.cfk.test'`;
  const [m] = await sql`insert into meetings (title, starts_at) values ('E2E leaderboard meeting', now() - interval '1 minute') returning id`;
  await sql`insert into meeting_attendance (meeting_id, user_id, status) values (${m.id}, ${u.id}, 'present')`;
  const [h] = await sql`insert into volunteer_hours (user_id, date, minutes, activity, status) values (${u.id}, (now() at time zone 'America/New_York')::date, 120, 'E2E wrapping gifts', 'approved') returning id`;

  expect(await pointsOf()).toBe(before + 5 + 10);
  await expect(julia.page.getByText("How points work")).toBeVisible();
  await expect(julia.page.getByText(/-week\b.*streak/).first()).toBeVisible();

  await julia.page.goto("/");
  const card = julia.page.getByRole("link", { name: /Leaderboard/ }).filter({ hasText: "this month" });
  await expect(card).toContainText(/#\d+/);

  const admin = await as(browser, "jacob");
  await admin.page.goto("/leaderboard");
  await expect(admin.page.getByText("Admins run the board")).toBeVisible();
  await expect(admin.page.getByRole("listitem").filter({ hasText: "Jacob" })).toHaveCount(0);

  await sql`delete from volunteer_hours where id = ${h.id}`;
  await sql`delete from meetings where id = ${m.id}`;
  await julia.ctx.close(); await admin.ctx.close();
});
