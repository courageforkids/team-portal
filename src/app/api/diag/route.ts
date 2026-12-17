import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getCurrentUser } from "@/server/auth";

export const dynamic = "force-dynamic";

/** Administrator-only database check: can the portal read, write, and see its newest tables? Shows real error text. */
export async function GET() {
  const me = await getCurrentUser().catch(() => null);
  if (!me || me.role !== "admin") return new Response("Not found", { status: 404 });
  const out: Record<string, unknown> = { time: new Date().toISOString() };
  const step = async (name: string, fn: () => Promise<unknown>) => {
    try { out[name] = (await fn()) ?? "ok"; } catch (e) { out[name] = `FAILED: ${String((e as Error)?.message ?? e).slice(0, 400)}`; }
  };
  await step("read", async () => (await db.execute(sql`select 1 as ok`)) && "ok");
  await step("database_size", async () => ((await db.execute(sql`select pg_size_pretty(pg_database_size(current_database())) as s`)) as unknown as { s: string }[])[0]?.s);
  await step("read_only_mode", async () => ((await db.execute(sql`select current_setting('transaction_read_only') as r`)) as unknown as { r: string }[])[0]?.r);
  await step("write_test", async () => {
    await db.transaction(async (tx) => {
      await tx.execute(sql`create temporary table diag_probe (x int) on commit drop`);
      await tx.execute(sql`insert into diag_probe values (1)`);
    });
    return "ok";
  });
  await step("real_table_write_test", async () => {
    await db.transaction(async (tx) => {
      await tx.execute(sql`insert into santa_exchanges (title, status) values ('diag probe', 'closed')`);
      throw new Error("__rollback__");
    }).catch((e) => { if ((e as Error).message !== "__rollback__") throw e; });
    return "ok";
  });
  await step("migrations_applied", async () => ((await db.execute(sql`select count(*)::int as n from drizzle.__drizzle_migrations`)) as unknown as { n: number }[])[0]?.n);
  await step("santa_tables", async () => ((await db.execute(sql`select string_agg(table_name, ', ') as t from information_schema.tables where table_name like 'santa_%'`)) as unknown as { t: string }[])[0]?.t);
  await step("biggest_tables", async () => (await db.execute(sql`select relname as t, pg_size_pretty(pg_total_relation_size(relid)) as s from pg_catalog.pg_statio_user_tables order by pg_total_relation_size(relid) desc limit 6`)));
  return Response.json(out, { headers: { "Cache-Control": "no-store" } });
}
