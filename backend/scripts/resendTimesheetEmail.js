/**
 * Rebuild and resend the collated timesheet for a closed cycle without advancing the cycle.
 * Usage: node scripts/resendTimesheetEmail.js [cycleKey] [toEmail]
 */
require("dotenv").config();
const path = require("path");
const fs = require("fs");
const { Pool } = require("pg");
const nodemailer = require("nodemailer");

const CYCLE_KEY = String(process.argv[2] || "2026-12-01").trim();
const TO_EMAIL = String(process.argv[3] || "ben@superiorgrannyflats.com.au").trim();
const FROM_FALLBACK = "ben@superiorgrannyflats.com.au";

const PAY_RATE = {
  BASE: "Base Hourly",
  HOLIDAY: "Holiday Pay",
  PUBLIC_HOLIDAY: "Public Holiday",
  SICK: "Sick Pay",
  OT15: "Overtime (1.5x)",
  OT2: "Overtime (2x)",
};

const LEAVE_CAT = {
  "annual-leave": PAY_RATE.HOLIDAY,
  "public-holiday": PAY_RATE.PUBLIC_HOLIDAY,
  "sick-leave": PAY_RATE.SICK,
};

const useSsl =
  process.env.PGSSL === "true" || /render\.com/i.test(String(process.env.DATABASE_URL || ""));
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: useSsl ? { rejectUnauthorized: false } : undefined,
});

function parseJson(raw, fallback) {
  if (raw == null || raw === "") return fallback;
  if (typeof raw === "object") return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function addDays(date, days) {
  const d = new Date(startOfDay(date));
  d.setDate(d.getDate() + days);
  return d;
}

function formatShortDate(date) {
  const d = startOfDay(date);
  const months = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

function formatPeriodRange(periodStart, periodEnd) {
  const start = startOfDay(periodStart);
  const end = startOfDay(periodEnd);
  const months = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];
  return `${start.getDate()} ${months[start.getMonth()]} – ${end.getDate()} ${months[end.getMonth()]} ${end.getFullYear()}`;
}

function getPayPeriodDays(cycleWednesday) {
  const periodStart = startOfDay(cycleWednesday);
  return Array.from({ length: 14 }, (_, index) => {
    const date = addDays(periodStart, index);
    return {
      date,
      weekday: date.getDay(),
      dateLabel: formatShortDate(date),
      iso: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`,
    };
  });
}

function isSunday(day) {
  const d = day?.date ? startOfDay(day.date) : startOfDay(day);
  return d.getDay() === 0;
}

function splitEmployeeName(fullName) {
  const parts = String(fullName || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return { lastName: "User", firstName: "" };
  if (parts.length === 1) return { lastName: parts[0], firstName: "" };
  return { lastName: parts[parts.length - 1], firstName: parts.slice(0, -1).join(" ") };
}

function nameParts(user) {
  const split = splitEmployeeName(user?.name);
  const aliasSurname = String(user?.timesheet_alias_surname || "").trim();
  const aliasFirst = String(user?.timesheet_alias_firstname || "").trim();
  return {
    lastName: aliasSurname || split.lastName,
    firstName: aliasFirst || split.firstName,
  };
}

function formatTimesheetDate(day) {
  const d = day?.date ? startOfDay(day.date) : null;
  if (!d || Number.isNaN(d.getTime())) return "";
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function entryTotalHours(entry) {
  const work = Math.max(0, Number(entry?.workMinutes) || 0);
  const ot = Math.max(0, Number(entry?.overtimeMinutes) || 0);
  return (work + ot) / 60;
}

function hasHours(entry) {
  return entryTotalHours(entry) > 0;
}

function splitHoursByPayRate(totalHours, day, rates, projectId) {
  const leaveCat = LEAVE_CAT[String(projectId || "").trim()];
  if (leaveCat) return [{ category: leaveCat, hours: totalHours }];

  const baseCap = Number(rates?.baseHourlyHours) || 8;
  const ot15Cap = Number(rates?.overtime15Hours) || 2;
  const bands = [];
  let remaining = totalHours;
  const base = Math.min(remaining, baseCap);
  if (base > 0) bands.push({ category: PAY_RATE.BASE, hours: base });
  remaining -= base;
  const ot15 = Math.min(remaining, ot15Cap);
  if (ot15 > 0) bands.push({ category: PAY_RATE.OT15, hours: ot15 });
  remaining -= ot15;
  if (remaining > 0) bands.push({ category: PAY_RATE.OT2, hours: remaining });
  return bands;
}

function formatHours(hours, category) {
  const n = Number(hours);
  const decimal = category !== PAY_RATE.OT15 && category !== PAY_RATE.OT2;
  if (!Number.isFinite(n) || n <= 0) return decimal ? "0.00000000" : "0";
  if (decimal) return n.toFixed(8);
  return String(Math.round(n));
}

function buildCollatedTxt({ users, sheets, periodDays, rates }) {
  const usersById = new Map(users.map((u) => [Number(u.id), u]));
  const lines = [["Employee Co./Last Name", "{}", "Payroll Category", "Date", "Units"].join("\t")];
  for (const sheet of sheets) {
    const user = usersById.get(Number(sheet.userId)) || {
      id: sheet.userId,
      name: sheet.userName,
    };
    const { lastName, firstName } = nameParts(user);
    const entries = Array.isArray(sheet.dayEntries) ? sheet.dayEntries : [];
    const days =
      Array.isArray(sheet.periodDays) && sheet.periodDays.length === periodDays.length
        ? sheet.periodDays
        : periodDays;
    for (let i = 0; i < periodDays.length; i += 1) {
      const day = days[i] || periodDays[i];
      if (isSunday(day)) continue;
      const entry = entries[i];
      if (!hasHours(entry)) continue;
      const bands = splitHoursByPayRate(entryTotalHours(entry), day, rates, entry?.projectId);
      for (const band of bands) {
        lines.push(
          [lastName, firstName, band.category, formatTimesheetDate(day), formatHours(band.hours, band.category)].join(
            "\t"
          )
        );
      }
    }
  }
  return `${lines.join("\r\n")}\r\n`;
}

async function getSmtpCredentialsForFromAddress(fromAddress) {
  const from = String(fromAddress || "").trim().toLowerCase();
  const cols = Array.from({ length: 16 }, (_, i) => `smtp_user_${i + 1}, smtp_pass_${i + 1}`).join(", ");
  const result = await pool.query(`SELECT ${cols} FROM settings WHERE id = 1`);
  const settings = result.rows[0] || {};
  for (let i = 1; i <= 16; i += 1) {
    const u = String(settings[`smtp_user_${i}`] || "").trim();
    const p = settings[`smtp_pass_${i}`];
    if (u && from && u.toLowerCase() === from && p) return { smtpUser: u, smtpPass: p };
  }
  const u1 = String(settings.smtp_user_1 || "").trim();
  const p1 = settings.smtp_pass_1;
  if (u1 && p1) return { smtpUser: u1, smtpPass: p1 };
  return { smtpUser: process.env.SMTP_USER, smtpPass: process.env.SMTP_PASS };
}

(async () => {
  const settingsRow = await pool.query(
    "SELECT timesheet_settings_json, timesheet_export_path FROM settings WHERE id = 1"
  );
  const tsSettings = parseJson(settingsRow.rows[0]?.timesheet_settings_json, {});
  const fromEmail = String(tsSettings.fromEmail || FROM_FALLBACK).trim() || FROM_FALLBACK;
  const baseHourlyHours = Number(tsSettings.baseHourlyHours) || 8;
  const overtime15Hours = Number(tsSettings.overtime15Hours) || 2;

  const sheetsResult = await pool.query(
    `SELECT user_id, cycle_key, user_name, period_days, day_entries, submitted
     FROM timesheets
     WHERE cycle_key = $1
     ORDER BY user_name ASC, user_id ASC`,
    [CYCLE_KEY]
  );

  const sheets = sheetsResult.rows.map((row) => ({
    userId: Number(row.user_id),
    cycleKey: String(row.cycle_key || ""),
    userName: String(row.user_name || "").trim(),
    periodDays: parseJson(row.period_days, []),
    dayEntries: parseJson(row.day_entries, []),
    submitted: row.submitted === true || row.submitted === "t" || row.submitted === "true",
  }));

  const submitted = sheets.filter((s) => s.submitted && Array.isArray(s.dayEntries) && s.dayEntries.length);
  if (submitted.length === 0) {
    throw new Error(`No submitted timesheets with entries for cycle ${CYCLE_KEY}`);
  }

  const userIds = submitted.map((s) => s.userId);
  const usersResult = await pool.query(
    `SELECT id, name, timesheet_export, timesheet_alias_surname, timesheet_alias_firstname
     FROM users WHERE id = ANY($1::int[])`,
    [userIds]
  );
  const users = usersResult.rows.map((u) => ({
    id: Number(u.id),
    name: String(u.name || "").trim(),
    timesheet_export: u.timesheet_export,
    timesheet_alias_surname: u.timesheet_alias_surname,
    timesheet_alias_firstname: u.timesheet_alias_firstname,
  }));

  // Local Wednesday for this fortnight (cycleKey is UTC-shifted)
  let wednesday = new Date(2026, 11, 2);
  const sample = submitted[0]?.periodDays?.[0];
  if (sample?.date) wednesday = new Date(sample.date);
  else if (sample?.iso) {
    const [y, m, d] = String(sample.iso).split("-").map(Number);
    wednesday = new Date(y, m - 1, d);
  }

  const periodDays = getPayPeriodDays(wednesday);
  const periodLabel = formatPeriodRange(periodDays[0].date, periodDays[periodDays.length - 1].date);
  const txt = buildCollatedTxt({
    users,
    sheets: submitted,
    periodDays,
    rates: { baseHourlyHours, overtime15Hours },
  });

  const filename = `Timesheet_${CYCLE_KEY}.txt`;
  const exportDir = String(settingsRow.rows[0]?.timesheet_export_path || "").trim();
  if (exportDir) {
    fs.mkdirSync(exportDir, { recursive: true });
    fs.writeFileSync(path.join(exportDir, filename), txt, "utf8");
    console.log("Wrote", path.join(exportDir, filename));
  }
  fs.writeFileSync(path.join(__dirname, filename), txt, "utf8");
  console.log("Users:", submitted.map((s) => s.userName).join(", "));
  console.log("Period:", periodLabel);
  console.log("Attachment lines:", txt.split(/\r?\n/).filter(Boolean).length);

  const creds = await getSmtpCredentialsForFromAddress(fromEmail);
  if (!creds.smtpUser || !creds.smtpPass) {
    throw new Error(`No SMTP credentials for ${fromEmail}`);
  }

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.office365.com",
    port: parseInt(process.env.SMTP_PORT || "587", 10),
    secure: process.env.SMTP_SECURE === "true",
    auth: { user: creds.smtpUser, pass: creds.smtpPass },
  });

  const info = await transporter.sendMail({
    from: fromEmail,
    to: TO_EMAIL,
    subject: `Time sheets — ${periodLabel}`,
    text: `Please find attached the time sheet export for ${periodLabel}.\n\nThis is a resend of the automated time sheet export.`,
    html: `<p>Please find attached the time sheet export for <strong>${periodLabel}</strong>.</p><p>This is a resend of the automated time sheet export.</p>`,
    attachments: [
      {
        filename,
        content: Buffer.from(txt, "utf8"),
        contentType: "text/plain; charset=utf-8",
      },
    ],
  });

  console.log("Sent to", TO_EMAIL, "from", fromEmail, "messageId", info.messageId);
  await pool.end();
})().catch(async (e) => {
  console.error(e);
  try {
    await pool.end();
  } catch {
    /* ignore */
  }
  process.exit(1);
});
