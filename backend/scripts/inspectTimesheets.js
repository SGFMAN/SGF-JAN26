require("dotenv").config();
const { Pool } = require("pg");

const useSsl =
  process.env.DATABASE_SSL === "true" ||
  process.env.PGSSL === "true" ||
  /render\.com/i.test(String(process.env.DATABASE_URL || ""));
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: useSsl ? { rejectUnauthorized: false } : undefined,
});

(async () => {
  const settings = await pool.query(
    "SELECT timesheet_open_cycle_date, timesheet_export_path FROM settings WHERE id = 1"
  );
  console.log("settings", settings.rows[0]);

  const cycles = await pool.query(`
    SELECT cycle_key,
           COUNT(*)::int AS n,
           SUM(CASE WHEN submitted THEN 1 ELSE 0 END)::int AS submitted_n,
           MAX(updated_at) AS last_upd
    FROM timesheets
    GROUP BY cycle_key
    ORDER BY cycle_key DESC
    LIMIT 10
  `);
  console.log("cycles", cycles.rows);

  const recent = await pool.query(`
    SELECT user_id, cycle_key, user_name, submitted,
           LENGTH(COALESCE(day_entries::text, '')) AS entries_len,
           LEFT(COALESCE(day_entries::text, ''), 80) AS entries_preview,
           updated_at
    FROM timesheets
    ORDER BY updated_at DESC
    LIMIT 40
  `);
  console.log("recent", recent.rows);

  const tsSettings = await pool.query(
    "SELECT timesheet_settings_json FROM settings WHERE id = 1"
  );
  console.log("timesheet_settings_json", tsSettings.rows[0]?.timesheet_settings_json);

  await pool.end();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
