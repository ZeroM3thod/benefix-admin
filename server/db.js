/**
 * BENEFIX — database drivers.
 *
 * One interface, two drivers:
 *   - d1Driver(db)      : Cloudflare D1 binding (production, Cloudflare Pages)
 *   - sqliteDriver(db)  : node:sqlite DatabaseSync (local dev / preview server)
 *
 * Interface:
 *   run(sql, ...params)  -> { changes }
 *   get(sql, ...params)  -> row | undefined
 *   all(sql, ...params)  -> rows[]
 *   batch([{sql, params}]) -> void   (atomic)
 */

/** Cloudflare D1 binding adapter. */
export function d1Driver(db) {
  return {
    async run(sql, ...params) {
      const res = await db.prepare(sql).bind(...params).run();
      return { changes: res?.meta?.changes ?? 0 };
    },
    async get(sql, ...params) {
      const row = await db.prepare(sql).bind(...params).first();
      return row === null ? undefined : row;
    },
    async all(sql, ...params) {
      const res = await db.prepare(sql).bind(...params).all();
      return res?.results ?? [];
    },
    async batch(statements) {
      const stmts = statements.map((s) =>
        db.prepare(s.sql).bind(...(s.params ?? []))
      );
      await db.batch(stmts);
    },
  };
}

/** node:sqlite (DatabaseSync) adapter for the local dev/preview API server. */
export function sqliteDriver(db) {
  return {
    async run(sql, ...params) {
      const res = db.prepare(sql).run(...params);
      return { changes: Number(res?.changes ?? 0) };
    },
    async get(sql, ...params) {
      return db.prepare(sql).get(...params);
    },
    async all(sql, ...params) {
      return db.prepare(sql).all(...params);
    },
    async batch(statements) {
      db.exec("BEGIN");
      try {
        for (const s of statements) db.prepare(s.sql).run(...(s.params ?? []));
        db.exec("COMMIT");
      } catch (err) {
        try {
          db.exec("ROLLBACK");
        } catch {
          /* already rolled back */
        }
        throw err;
      }
    },
  };
}
