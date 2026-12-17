"use server";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { santaExchanges, santaParticipants, users } from "@/db/schema";
import { actionAdmin, actionUser } from "./auth";
import { safe, str, bool, UserError } from "./safe-action";
import { notify } from "./notify";
import { audit } from "./audit";
import { drawSanta } from "@/lib/santa";
import type { ActionResult } from "@/lib/action";

const uuid = z.string().uuid();

async function exchangeOf(id: string) {
  const ex = (await db.select().from(santaExchanges).where(eq(santaExchanges.id, uuid.parse(id))).limit(1))[0];
  if (!ex || ex.status === "closed") throw new UserError("That Secret Santa isn't running anymore.");
  return ex;
}

export async function createSantaAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    const me = await actionAdmin();
    const title = str(fd, "title").slice(0, 120) || "Team Secret Santa";
    const exchangeOn = str(fd, "exchangeOn");
    if (exchangeOn && !/^\d{4}-\d{2}-\d{2}$/.test(exchangeOn)) throw new UserError("Pick the date of the gift swap.");
    const running = await db.select({ id: santaExchanges.id }).from(santaExchanges).where(ne(santaExchanges.status, "closed")).limit(1);
    if (running.length) throw new UserError("There's already a Secret Santa running. End it before starting a new one.");
    const ex = await db.transaction(async (tx) => {
      const [row] = await tx.insert(santaExchanges).values({
        title, budget: str(fd, "budget").slice(0, 60), exchangeOn: exchangeOn || null, notes: str(fd, "notes").slice(0, 1000), createdById: me.id,
      }).returning({ id: santaExchanges.id });
      await tx.insert(santaParticipants).values({ exchangeId: row.id, userId: me.id });
      return row;
    });
    await audit(me.id, "santa.create", "santa", ex.id, { title });
    if (bool(fd, "tellTeam")) {
      const everyone = await db.select({ id: users.id }).from(users).where(eq(users.status, "active"));
      try {
        await notify(everyone.map((u) => u.id), { type: "santa", title: `🎁 ${title} is open`, body: "Join in and add your wishlist.", href: "/santa", dedupeKey: `santa-open-${ex.id}`, excludeUserId: me.id });
      } catch (e) {
        console.error("[santa] couldn't notify the team", e);
        return { ok: true, message: "Secret Santa is open, but the team notification didn't go out. Post an announcement to let everyone know." };
      }
    }
    return { ok: true, message: "Secret Santa is open. You're already in." };
  });
}

export async function joinSantaAction(exchangeId: string): Promise<ActionResult> {
  return safe(async () => {
    const me = await actionUser();
    const ex = await exchangeOf(exchangeId);
    if (ex.status !== "open") throw new UserError("Names have already been drawn, so sign-ups are closed.");
    await db.insert(santaParticipants).values({ exchangeId: ex.id, userId: me.id }).onConflictDoNothing();
    return { ok: true, message: "You're in! Add your wishlist so your Santa knows what to get." };
  });
}

export async function leaveSantaAction(exchangeId: string): Promise<ActionResult> {
  return safe(async () => {
    const me = await actionUser();
    const ex = await exchangeOf(exchangeId);
    if (ex.status !== "open") throw new UserError("Names have already been drawn. Ask an administrator if you can't take part anymore.");
    await db.delete(santaParticipants).where(and(eq(santaParticipants.exchangeId, ex.id), eq(santaParticipants.userId, me.id)));
    await db.update(santaParticipants).set({ lockedRecipientId: null }).where(and(eq(santaParticipants.exchangeId, ex.id), eq(santaParticipants.lockedRecipientId, me.id)));
    return { ok: true, message: "You've left this Secret Santa." };
  });
}

export async function saveWishlistAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    const me = await actionUser();
    const ex = await exchangeOf(str(fd, "exchangeId"));
    const wishlist = str(fd, "wishlist").slice(0, 2000);
    const [row] = await db.update(santaParticipants).set({ wishlist, updatedAt: new Date() })
      .where(and(eq(santaParticipants.exchangeId, ex.id), eq(santaParticipants.userId, me.id))).returning({ userId: santaParticipants.userId });
    if (!row) throw new UserError("Join the Secret Santa first.");
    if (ex.status === "drawn") {
      const santa = (await db.select({ id: santaParticipants.userId }).from(santaParticipants)
        .where(and(eq(santaParticipants.exchangeId, ex.id), eq(santaParticipants.recipientId, me.id))).limit(1))[0];
      if (santa) await notify([santa.id], { type: "santa", title: `${me.name.split(" ")[0]} updated their wishlist`, body: "Take a look before you shop.", href: "/santa", dedupeKey: `santa-wish-${ex.id}-${me.id}-${new Date().toISOString().slice(0, 10)}` });
    }
    return { ok: true, message: "Wishlist saved." };
  });
}

export async function setSantaMatchAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    const me = await actionAdmin();
    const ex = await exchangeOf(str(fd, "exchangeId"));
    if (ex.status !== "open") throw new UserError("Set matches before drawing names.");
    const giver = uuid.parse(str(fd, "giverId")), recipient = uuid.parse(str(fd, "recipientId"));
    if (giver === recipient) throw new UserError("Someone can't be their own Secret Santa.");
    const rows = await db.select().from(santaParticipants).where(eq(santaParticipants.exchangeId, ex.id));
    if (!rows.some((r) => r.userId === giver) || !rows.some((r) => r.userId === recipient)) throw new UserError("Both people need to have joined first.");
    if (rows.some((r) => r.lockedRecipientId === recipient && r.userId !== giver)) throw new UserError("Someone is already set to give to that person.");
    await db.update(santaParticipants).set({ lockedRecipientId: recipient }).where(and(eq(santaParticipants.exchangeId, ex.id), eq(santaParticipants.userId, giver)));
    await audit(me.id, "santa.match_set", "santa", ex.id, { giver, recipient });
    return { ok: true, message: "Match saved. Everyone else will be drawn at random." };
  });
}

export async function clearSantaMatchAction(exchangeId: string, giverId: string): Promise<ActionResult> {
  return safe(async () => {
    const me = await actionAdmin();
    const ex = await exchangeOf(exchangeId);
    if (ex.status !== "open") throw new UserError("Names have already been drawn.");
    await db.update(santaParticipants).set({ lockedRecipientId: null }).where(and(eq(santaParticipants.exchangeId, ex.id), eq(santaParticipants.userId, uuid.parse(giverId))));
    await audit(me.id, "santa.match_clear", "santa", ex.id, { giver: giverId });
    return { ok: true, message: "Match removed." };
  });
}

export async function drawSantaAction(exchangeId: string): Promise<ActionResult> {
  return safe(async () => {
    const me = await actionAdmin();
    const ex = await exchangeOf(exchangeId);
    if (ex.status !== "open") throw new UserError("Names have already been drawn.");
    const rows = await db.select().from(santaParticipants).where(eq(santaParticipants.exchangeId, ex.id));
    if (rows.length < 3) throw new UserError("You need at least 3 people to draw names.");
    const locks: Record<string, string> = {};
    for (const r of rows) if (r.lockedRecipientId && rows.some((x) => x.userId === r.lockedRecipientId)) locks[r.userId] = r.lockedRecipientId;
    const result = drawSanta(rows.map((r) => r.userId), locks);
    if (!result) throw new UserError("Those set matches make a fair draw impossible. Remove one and try again.");
    await db.transaction(async (tx) => {
      for (const [giver, recipient] of Object.entries(result)) {
        await tx.update(santaParticipants).set({ recipientId: recipient }).where(and(eq(santaParticipants.exchangeId, ex.id), eq(santaParticipants.userId, giver)));
      }
      await tx.update(santaExchanges).set({ status: "drawn", drawnAt: new Date() }).where(eq(santaExchanges.id, ex.id));
    });
    await audit(me.id, "santa.draw", "santa", ex.id, { people: rows.length });
    await notify(rows.map((r) => r.userId), { type: "santa", title: "🎁 Your Secret Santa match is ready", body: "Open it to see who you're getting a gift for. Shh!", href: "/santa", dedupeKey: `santa-drawn-${ex.id}-${Date.now()}` });
    return { ok: true, message: `Names drawn for ${rows.length} people. Everyone's been told to check their match.` };
  });
}

export async function undoSantaDrawAction(exchangeId: string): Promise<ActionResult> {
  return safe(async () => {
    const me = await actionAdmin();
    const ex = await exchangeOf(exchangeId);
    if (ex.status !== "drawn") throw new UserError("Names haven't been drawn yet.");
    await db.update(santaParticipants).set({ recipientId: null }).where(eq(santaParticipants.exchangeId, ex.id));
    await db.update(santaExchanges).set({ status: "open", drawnAt: null }).where(eq(santaExchanges.id, ex.id));
    await audit(me.id, "santa.undo_draw", "santa", ex.id);
    return { ok: true, message: "Draw undone. Sign-ups are open again." };
  });
}

export async function endSantaAction(exchangeId: string): Promise<ActionResult> {
  return safe(async () => {
    const me = await actionAdmin();
    const ex = await exchangeOf(exchangeId);
    await db.update(santaExchanges).set({ status: "closed" }).where(eq(santaExchanges.id, ex.id));
    await audit(me.id, "santa.end", "santa", ex.id);
    return { ok: true, message: "Secret Santa ended." };
  });
}

