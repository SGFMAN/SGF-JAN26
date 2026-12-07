/**
 * Enquiries = projects with status "Enquiry".
 * Contact fields map to client1_* so conversion to a project keeps Contact 1.
 */

const ENQUIRY_STATUS = "Enquiry";

function normalizeAddressHyphensForFilesystem(s) {
  if (s == null) return "";
  return String(s).replace(/[\u2013\u2014\u2212]/g, "-");
}

function normalizeAddressPart(raw) {
  return normalizeAddressHyphensForFilesystem(String(raw ?? "").trim()).replace(/[/\\]/g, "_");
}

const ENQUIRY_SELECT = `id, name, status, suburb, street, state,
  client_name, email, phone,
  client1_name, client1_email, client1_phone, client1_active,
  enquiry_active, enquiry_contact, enquiry_added_at,
  enquiry_reminder_1_sent_at, enquiry_reminder_2_sent_at,
  enquiry_reminder_3_sent_at, enquiry_reminder_4_sent_at,
  updated_at`;

let enquiryColumnsReady = null;

async function ensureEnquiryProjectColumns(pool) {
  if (enquiryColumnsReady) return enquiryColumnsReady;
  enquiryColumnsReady = (async () => {
    await pool.query(`
      ALTER TABLE projects
        ADD COLUMN IF NOT EXISTS enquiry_added_at TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS enquiry_active BOOLEAN NOT NULL DEFAULT TRUE,
        ADD COLUMN IF NOT EXISTS enquiry_contact BOOLEAN NOT NULL DEFAULT FALSE,
        ADD COLUMN IF NOT EXISTS enquiry_reminder_1_sent_at TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS enquiry_reminder_2_sent_at TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS enquiry_reminder_3_sent_at TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS enquiry_reminder_4_sent_at TIMESTAMPTZ
    `);
    await pool.query(`
      CREATE INDEX IF NOT EXISTS projects_enquiries_list_idx
      ON projects (enquiry_added_at DESC NULLS LAST, id DESC)
      WHERE status = 'Enquiry'
    `);
  })().catch((e) => {
    enquiryColumnsReady = null;
    throw e;
  });
  return enquiryColumnsReady;
}

async function ensureEnquiriesTable(pool) {
  await ensureEnquiryProjectColumns(pool);
}

function asBool(value, defaultValue = false) {
  if (value === undefined || value === null || value === "") return defaultValue;
  return (
    value === true ||
    value === "true" ||
    value === 1 ||
    value === "1" ||
    value === "yes" ||
    value === "Y"
  );
}

function rowToEnquiryApi(row) {
  if (!row) return null;
  const client1Name = row.client1_name || row.client_name || "";
  const client1Email = row.client1_email || row.email || "";
  const client1Phone = row.client1_phone || row.phone || "";
  return {
    id: row.id,
    status: row.status,
    created_at: row.enquiry_added_at || row.updated_at || null,
    state: row.state || "",
    suburb: row.suburb || "",
    street: row.street || "",
    name: client1Name,
    email: client1Email,
    phone: client1Phone,
    client1_name: client1Name,
    client1_email: client1Email,
    client1_phone: client1Phone,
    client1_active: row.client1_active == null ? "true" : String(row.client1_active),
    active: row.enquiry_active !== false,
    contact: row.enquiry_contact === true,
    reminder_1_sent_at: row.enquiry_reminder_1_sent_at || null,
    reminder_2_sent_at: row.enquiry_reminder_2_sent_at || null,
    reminder_3_sent_at: row.enquiry_reminder_3_sent_at || null,
    reminder_4_sent_at: row.enquiry_reminder_4_sent_at || null,
    updated_at: row.updated_at,
  };
}

function normalizeEnquiryInput(body = {}) {
  const client1Name = String(
    body.client1_name ?? body.name ?? body.client_name ?? ""
  ).trim();
  const client1Email = String(body.client1_email ?? body.email ?? "").trim();
  const client1Phone = String(body.client1_phone ?? body.phone ?? "").trim();
  return {
    projectName: client1Name || "New Enquiry",
    client1_name: client1Name || null,
    client1_email: client1Email || null,
    client1_phone: client1Phone || null,
    client1_active: "true",
    active: asBool(body.active, true),
  };
}

async function listEnquiries(pool) {
  await ensureEnquiryProjectColumns(pool);
  const r = await pool.query(
    `SELECT ${ENQUIRY_SELECT}
     FROM projects
     WHERE status = $1
     ORDER BY enquiry_added_at DESC NULLS LAST, id DESC`,
    [ENQUIRY_STATUS]
  );
  return r.rows.map(rowToEnquiryApi);
}

async function createEnquiry(pool, body) {
  await ensureEnquiryProjectColumns(pool);
  const q = normalizeEnquiryInput(body);
  if (!q.client1_name && !q.client1_email && !q.client1_phone) {
    const err = new Error("Enter a name, email or phone");
    err.status = 400;
    throw err;
  }

  const now = new Date();
  const dateTimeStr = now.toISOString().replace("T", " ").substring(0, 19);
  const initialLogEntry = `${dateTimeStr} - Enquiry Created`;
  const projectDate = now.toISOString().split("T")[0];

  const r = await pool.query(
    `INSERT INTO projects (
       name, status, year,
       client_name, email, phone,
       client1_name, client1_email, client1_phone, client1_active, client2_active, client3_active,
       enquiry_active, enquiry_added_at, project_log,
       contract_status, supporting_documents_status, water_authority, water_declaration_status,
       planning_status, energy_report_status, footing_certification_status, building_permit_status, septic_permit,
       planning_jf_planning_property_report, planning_jf_title, planning_jf_covenant,
       planning_jf_section_173_agreement, planning_jf_plan_of_subdivision,
       planning_jf_ebyda_stormwater, planning_jf_byda_sewer_main, planning_jf_internal_sewer_plan,
       planning_jf_sewer_main_size_depth_offset, planning_jf_legal_point_discharge, planning_jf_property_info_report
     ) VALUES (
       $1, $2, $3,
       $4, $5, $6,
       $4, $5, $6, 'true', null, null,
       TRUE, NOW(), $7,
       'Not Sent', 'Not Sent', 'Not Required', 'Not Sent',
       'Not Selected', 'Not Submitted', 'Not Submitted', 'Not Submitted', 'Not Required',
       'Not Done', 'Not Done', 'Not Done', 'Not Done', 'Not Done',
       'Not Done', 'Not Done', 'Not Done', 'Not Done', 'Not Done', 'Not Done'
     )
     RETURNING ${ENQUIRY_SELECT}`,
    [
      q.projectName,
      ENQUIRY_STATUS,
      projectDate,
      q.client1_name,
      q.client1_email,
      q.client1_phone,
      initialLogEntry,
    ]
  );
  return rowToEnquiryApi(r.rows[0]);
}

async function deleteEnquiry(pool, id) {
  await ensureEnquiryProjectColumns(pool);
  const r = await pool.query(
    `DELETE FROM projects WHERE id = $1 AND status = $2 RETURNING id`,
    [id, ENQUIRY_STATUS]
  );
  if (!r.rows.length) return { notFound: true };
  return { deleted: r.rows[0].id };
}

/** Set street / suburb / state on an Enquiry (status stays Enquiry). */
async function updateEnquiryAddress(pool, id, body = {}) {
  await ensureEnquiryProjectColumns(pool);

  const street = normalizeAddressPart(body.street);
  const suburb = normalizeAddressPart(body.suburb);
  const state = String(body.state ?? "").trim().toUpperCase() || null;
  if (!street || !suburb || !state) {
    const err = new Error("State, street and suburb are required");
    err.status = 400;
    throw err;
  }

  const existing = await pool.query(
    `SELECT id, project_log FROM projects WHERE id = $1 AND status = $2`,
    [id, ENQUIRY_STATUS]
  );
  if (!existing.rows.length) return { notFound: true };

  const now = new Date();
  const dateTimeStr = now.toISOString().replace("T", " ").substring(0, 19);
  const logEntry = existing.rows[0].project_log
    ? `${existing.rows[0].project_log}\n${dateTimeStr} - Enquiry address added`
    : `${dateTimeStr} - Enquiry address added`;

  const r = await pool.query(
    `UPDATE projects
     SET street = $2,
         suburb = $3,
         state = $4,
         project_log = $5,
         updated_at = NOW()
     WHERE id = $1 AND status = $6
     RETURNING ${ENQUIRY_SELECT}`,
    [id, street || null, suburb || null, state, logEntry, ENQUIRY_STATUS]
  );
  if (!r.rows.length) return { notFound: true };
  return { enquiry: rowToEnquiryApi(r.rows[0]) };
}

module.exports = {
  ENQUIRY_STATUS,
  ensureEnquiriesTable,
  listEnquiries,
  createEnquiry,
  deleteEnquiry,
  updateEnquiryAddress,
};
