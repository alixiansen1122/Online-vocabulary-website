import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

export async function fixtureDB() {
  const db = new PGlite();
  await db.exec(`
    create role authenticated;
    create role anon;
    create schema auth;
    grant usage on schema auth to authenticated;
    create function auth.uid() returns text language sql stable as
      $$ select current_setting('test.uid',true) $$;
  `);
  const sql = readFileSync(new URL("../cloudbase/reader.sql", import.meta.url), "utf8");
  await db.exec(sql);
  await db.exec(sql);
  const asUser = (user, query, args = []) => db.transaction(async tx => {
    await tx.exec("set local role authenticated");
    await tx.query("select set_config('test.uid',$1,true)", [user]);
    return tx.query(query, args);
  });
  const client = user => ({
    async rpc(name, { p_uid, p_action, p_input }) {
      if (name !== "reader_sync") throw new Error("Unexpected RPC");
      const result = await asUser(user, "select public.reader_sync($1,$2,$3::jsonb) as data",
        [p_uid, p_action, JSON.stringify(p_input)]);
      return result.rows[0];
    },
  });
  return { db, client, asUser };
}
