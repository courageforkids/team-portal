import { test, expect } from "@playwright/test";
import { as } from "./helpers";

test("opening the app keeps the sign-in cookie good for a year, even if it was about to run out", async ({ browser }) => {
  const sam = await as(browser, "sam");
  // Pretend this sign-in cookie came from the old 30-day version and is nearly used up.
  const [c] = (await sam.ctx.cookies()).filter((x) => x.name === "cfk_session");
  await sam.ctx.addCookies([{ ...c, expires: Math.floor(Date.now() / 1000) + 3600 }]);
  const res = await sam.page.goto("/tasks");
  expect(res?.status()).toBe(200);
  const header = (await res!.allHeaders())["set-cookie"] ?? "";
  expect(header).toMatch(/cfk_session=/);
  const [after] = (await sam.ctx.cookies()).filter((x) => x.name === "cfk_session");
  expect(after.value).toBe(c.value);
  expect(after.httpOnly).toBe(true);
  expect(after.expires - Date.now() / 1000).toBeGreaterThan(360 * 86400);
  await sam.ctx.close();
});
