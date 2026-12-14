import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  parseEmailGeneralJson,
  isGeneralNewProjectConfigEmpty,
  isGeneralDrawingsUploadConfigEmpty,
  normalizeNewProjectBranchFromRaw,
  normalizeCancelledProjectBranch,
  normalizeDepositBalanceBranch,
  normalizeDrawingsUploadBranch,
  normalizeDrawingsFromToBranch,
  normalizeDrawingsWdsApprovedBranch,
  normalizeFinalCertificatesBranch,
  normalizeFinalCertificatesRoot,
  drawingsUploadBranchFromStreamDrawings,
  migrateRemainingGeneralDrawingsFromStream,
  coerceNewProjectTeamEmailToArray,
  emailGeneralJsonForPersist,
} from "../utils/emailGeneralSettings";
import {
  FALLBACK_STREAMS,
  buildLegacyStreamToVicMap,
  emailSettingsDisplayItems,
  emailSettingsKeysFromStreams,
  fetchStreams,
} from "../utils/streamsCatalog";
import { UI } from "../utils/uiThemeTokens.js";
import { getApiHeaders } from "../utils/auth";
const MONUMENT = UI.textPrimary;
const WHITE = UI.cardBg;
const PAGE_TEXT = UI.pageText;
const NEW_PROJECT_SECTION_BLUE = {
  backgroundColor: "#e8f2fc",
  border: "1px solid #4d93d9",
  borderRadius: "10px",
  padding: "12px 14px 14px",
  boxSizing: "border-box",
};
/** Drawings Upload — grouped field shading (From / Design / Permit / Construction). */
const DRAWINGS_UPLOAD_FROM_GROUP = {
  display: "flex",
  flexDirection: "column",
  gap: "10px",
  backgroundColor: "#e8f6ee",
  border: "1px solid #3d9b6a",
  borderRadius: "10px",
  padding: "12px 14px",
  boxSizing: "border-box",
};
const DRAWINGS_UPLOAD_DESIGN_GROUP = {
  display: "flex",
  flexDirection: "column",
  gap: "10px",
  backgroundColor: "#e8f2fc",
  border: "1px solid #4d93d9",
  borderRadius: "10px",
  padding: "12px 14px",
  boxSizing: "border-box",
};
const DRAWINGS_UPLOAD_PERMIT_GROUP = {
  display: "flex",
  flexDirection: "column",
  gap: "10px",
  backgroundColor: "#f0e8f8",
  border: "1px solid #8e5aad",
  borderRadius: "10px",
  padding: "12px 14px",
  boxSizing: "border-box",
};
const DRAWINGS_UPLOAD_CONSTRUCTION_GROUP = {
  display: "flex",
  flexDirection: "column",
  gap: "10px",
  backgroundColor: "#fef3e8",
  border: "1px solid #e67e22",
  borderRadius: "10px",
  padding: "12px 14px",
  boxSizing: "border-box",
};
const API_URL = "";

/** Non-empty `smtp_user_1`…`smtp_user_16` from settings (deduped, sorted). */
function smtpSlotEmailsFromSettings(data) {
  if (!data || typeof data !== "object") return [];
  const seen = new Set();
  const list = [];
  for (let i = 1; i <= 16; i++) {
    const raw = data[`smtp_user_${i}`];
    const e = raw == null ? "" : String(raw).trim();
    if (!e) continue;
    const key = e.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    list.push(e);
  }
  list.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
  return list;
}

const STREAM_OPTIONS_FALLBACK = emailSettingsKeysFromStreams(FALLBACK_STREAMS);

const EXTRA_EMAIL_SLOTS = [
  { checkKey: "extraEmail1", addrKey: "extraEmail1Address", label: "Extra Email 1" },
  { checkKey: "extraEmail2", addrKey: "extraEmail2Address", label: "Extra Email 2" },
  { checkKey: "extraEmail3", addrKey: "extraEmail3Address", label: "Extra Email 3" },
];

/** Send-client style sections: extra rows with optional prefix (`""` = legacy `extraEmail1` keys). */
function drawingsSendClientExtraSlotDefs(prefix) {
  if (!prefix) return EXTRA_EMAIL_SLOTS;
  return [1, 2, 3].map((n) => ({
    checkKey: `${prefix}ExtraEmail${n}`,
    addrKey: `${prefix}ExtraEmail${n}Address`,
    label: `Extra Email ${n}`,
  }));
}

/** QLD `drawings` key from camelCase base key (e.g. `extraEmail1` → `qldExtraEmail1`). */
function qldDrawingsKey(baseKey) {
  return `qld${baseKey.charAt(0).toUpperCase()}${baseKey.slice(1)}`;
}

/** When Sales Notes From/To are empty, copy from Design Notes with From/To reversed (one-way seed). */
function seedSalesNotesFromDesignNotesReversed(d) {
  const T = (v) => (v == null ? "" : String(v).trim());
  if (!T(d.salesNotesFromEmail) && T(d.designNotesToEmail)) d.salesNotesFromEmail = d.designNotesToEmail;
  if (!T(d.salesNotesToEmail) && T(d.designNotesFromEmail)) d.salesNotesToEmail = d.designNotesFromEmail;
  if (!T(d.qldSalesNotesFromEmail) && T(d.qldDesignNotesToEmail)) d.qldSalesNotesFromEmail = d.qldDesignNotesToEmail;
  if (!T(d.qldSalesNotesToEmail) && T(d.qldDesignNotesFromEmail)) d.qldSalesNotesToEmail = d.qldDesignNotesFromEmail;
}

/** General Drawings Upload branch field keys (VIC/QLD nested under email_general_json). */
const GENERAL_DRAWINGS_UPLOAD_FIELDS = {
  label: "Drawings Upload",
  from: "fromEmail",
  toDesign: "toDesignEmail",
  toDesign2: "toDesignEmail2",
  toCrm: "toCrmEmail",
  toCrm2: "toCrmEmail2",
  toConstruction: "toConstructionEmail",
  toConstruction2: "toConstructionEmail2",
  toConstruction3: "toConstructionEmail3",
  toConstruction4: "toConstructionEmail4",
};

function drawingsSendClientFieldKeys(fieldGroup) {
  if (fieldGroup === "sendDrawingsToClient") {
    return {
      label: "Send Drawings to Client",
      fromVic: "salespersonToClientFromEmail",
      fromQld: "qldSalespersonToClientFromEmail",
      fromPermitVic: "salespersonToClientPermitFromEmail",
      fromPermitQld: "qldSalespersonToClientPermitFromEmail",
      sendVic: "sendToClients",
      sendQld: "qldSendToClients",
      extraPrefix: "",
    };
  }
  return null;
}

const NEW_PROJECT_CLIENT_TO_TOKEN = "{Contact1}";
const NEW_PROJECT_CLIENT_TO_TOKENS = ["{Contact1}", "{Contact2}", "{Contact3}"];

const NEW_PROJECT_SECTIONS = [
  {
    title: "Email to Client",
    fields: [
      { key: "clientEmailTo", label: "Client Email - To", selectKind: "client1ContactTo" },
      { key: "clientEmailTo2", label: "Client Email - To 2", selectKind: "smtp" },
      { key: "clientEmailFrom", label: "Client Email - From", selectKind: "smtp" },
    ],
  },
  {
    title: "Email to Team",
    fields: [
      { key: "teamEmailFrom", label: "Team Email - From", selectKind: "smtp" },
      { key: "teamEmailTo", label: "Team Email - To", selectKind: "teamEmailToList" },
    ],
  },
];

function defaultNewProjectSectionOpen() {
  const open = { vic: {}, qld: {} };
  for (const s of NEW_PROJECT_SECTIONS) {
    open.vic[s.title] = false;
    open.qld[s.title] = false;
  }
  return open;
}

const DEPOSIT_BALANCE_SECTIONS = [
  { title: "Email to Client", fromKey: "clientFromEmail" },
  { title: "Email to Team", fromKey: "teamFromEmail", toKey: "teamToEmail" },
];

function defaultDepositBalanceState() {
  return normalizeDepositBalanceBranch({});
}

function defaultDepositBalanceSectionOpen() {
  const open = { vic: {}, qld: {} };
  for (const s of DEPOSIT_BALANCE_SECTIONS) {
    open.vic[s.title] = false;
    open.qld[s.title] = false;
  }
  return open;
}

/** Per-stream Drawings — only Send Drawings to Client stays stream-specific. */
const DRAWING_EMAIL_SECTIONS = [
  { id: "sendDrawingsToClient", title: "Send Drawings to Client", kind: "sendClient", fieldGroup: "sendDrawingsToClient" },
];

/** General → Drawings subsections (shared by all streams; VIC/QLD by project state). */
const GENERAL_DRAWINGS_SECTIONS = [
  { id: "drawingsUpload", title: "Drawings Upload", kind: "upload", rootKey: "drawingsUpload" },
  { id: "designNotes", title: "Design Notes", kind: "fromTo", rootKey: "designNotes" },
  { id: "salesNotes", title: "Sales Notes", kind: "fromTo", rootKey: "salesNotes" },
  { id: "conceptApproved", title: "Concept Approved", kind: "fromTo", rootKey: "conceptApproved" },
  { id: "wdsApproved", title: "WDs Approved", kind: "fromToExtra", rootKey: "wdsApproved" },
  { id: "postApproved", title: "Post Approval", kind: "fromToExtra", rootKey: "postApproved" },
];

function defaultGeneralDrawingsSectionOpen() {
  const open = { vic: {}, qld: {} };
  for (const s of GENERAL_DRAWINGS_SECTIONS) {
    open.vic[s.id] = false;
    open.qld[s.id] = false;
  }
  return open;
}

function defaultDrawingsUploadBranch() {
  return normalizeDrawingsUploadBranch({});
}

function defaultDrawingsFromToBranch() {
  return normalizeDrawingsFromToBranch({});
}

function defaultDrawingsWdsApprovedBranch() {
  return normalizeDrawingsWdsApprovedBranch({});
}

function emptyGeneralDrawingsRoot(rootKey) {
  if (rootKey === "drawingsUpload") {
    return { vic: defaultDrawingsUploadBranch(), qld: defaultDrawingsUploadBranch() };
  }
  if (rootKey === "wdsApproved" || rootKey === "postApproved") {
    return { vic: defaultDrawingsWdsApprovedBranch(), qld: defaultDrawingsWdsApprovedBranch() };
  }
  return { vic: defaultDrawingsFromToBranch(), qld: defaultDrawingsFromToBranch() };
}

function normalizeGeneralDrawingsBranch(rootKey, raw) {
  if (rootKey === "drawingsUpload") return normalizeDrawingsUploadBranch(raw);
  if (rootKey === "wdsApproved" || rootKey === "postApproved") {
    return normalizeDrawingsWdsApprovedBranch(raw);
  }
  return normalizeDrawingsFromToBranch(raw);
}

function defaultDrawingSectionOpen() {
  const open = { vic: {}, qld: {} };
  for (const s of DRAWING_EMAIL_SECTIONS) {
    open.vic[s.id] = false;
    open.qld[s.id] = false;
  }
  return open;
}

function parseStreamSettingsRaw(raw) {
  if (raw == null || raw === "") return {};
  if (typeof raw === "object" && !Array.isArray(raw)) return { ...raw };
  if (typeof raw === "string") {
    try {
      const o = JSON.parse(raw);
      return o && typeof o === "object" && !Array.isArray(o) ? o : {};
    } catch {
      return {};
    }
  }
  return {};
}

/** Payload for PUT: normalized map (no per-stream `newProject`; that lives in General). */
function streamSettingsMapForPersist(map, streamOptions) {
  const options =
    Array.isArray(streamOptions) && streamOptions.length
      ? streamOptions
      : Object.keys(map && typeof map === "object" ? map : {});
  return normalizeStreamSettingsMap(map, options.length ? options : STREAM_OPTIONS_FALLBACK, {});
}

function defaultNewProjectState() {
  return {
    clientEmailFrom: "",
    clientEmailFromSalesManager: "",
    clientEmailFromOther: "",
    clientEmailTo: "",
    clientEmailTo2: "",
    teamEmailFrom: "",
    teamEmailFromSalesManager: "",
    teamEmailFromOther: "",
    teamEmailTo: [],
  };
}

function defaultDrawingsState() {
  return {
    designToSalespersonFromEmail: "",
    designToSalespersonToEmail: "",
    /** VIC: second Drawings Upload To slot [DESIGN] (merged with primary at send time). */
    designToSalespersonToEmail2: "",
    /** VIC: Drawings Upload To [CRM] */
    designToSalespersonCrmToEmail: "",
    /** VIC: Drawings Upload To [CONSTRUCTION] */
    designToSalespersonConstructionToEmail: "",
    /** VIC: Drawings Upload To (additional) [CONSTRUCTION] */
    designToSalespersonConstructionToEmail2: "",
    /** VIC: Drawings Upload To (additional 2) [CONSTRUCTION] */
    designToSalespersonConstructionToEmail3: "",
    /** VIC: Drawings Upload To (additional 3) [CONSTRUCTION] */
    designToSalespersonConstructionToEmail4: "",
    salespersonToClientFromEmail: "",
    salespersonToClientPermitFromEmail: "",
    sendToClients: false,
    extraEmail1: false,
    extraEmail1Address: "",
    extraEmail2: false,
    extraEmail2Address: "",
    extraEmail3: false,
    extraEmail3Address: "",
    qldSendToClients: false,
    qldExtraEmail1: false,
    qldExtraEmail1Address: "",
    qldExtraEmail2: false,
    qldExtraEmail2Address: "",
    qldExtraEmail3: false,
    qldExtraEmail3Address: "",
    qldDesignToSalespersonFromEmail: "",
    qldDesignToSalespersonToEmail: "",
    /** QLD: second Drawings Upload To slot [DESIGN] (merged with primary at send time). */
    qldDesignToSalespersonToEmail2: "",
    /** QLD: Drawings Upload To [CRM] */
    qldDesignToSalespersonCrmToEmail: "",
    /** QLD: Drawings Upload To [CONSTRUCTION] */
    qldDesignToSalespersonConstructionToEmail: "",
    /** QLD: Drawings Upload To (additional) [CONSTRUCTION] */
    qldDesignToSalespersonConstructionToEmail2: "",
    /** QLD: Drawings Upload To (additional 2) [CONSTRUCTION] */
    qldDesignToSalespersonConstructionToEmail3: "",
    /** QLD: Drawings Upload To (additional 3) [CONSTRUCTION] */
    qldDesignToSalespersonConstructionToEmail4: "",
    qldSalespersonToClientFromEmail: "",
    qldSalespersonToClientPermitFromEmail: "",
    designNotesFromEmail: "",
    designNotesToEmail: "",
    qldDesignNotesFromEmail: "",
    qldDesignNotesToEmail: "",
    salesNotesFromEmail: "",
    salesNotesToEmail: "",
    qldSalesNotesFromEmail: "",
    qldSalesNotesToEmail: "",
    conceptApprovedFromEmail: "",
    conceptApprovedToEmail: "",
    conceptApprovedSendToClients: false,
    conceptApprovedExtraEmail1: false,
    conceptApprovedExtraEmail1Address: "",
    conceptApprovedExtraEmail2: false,
    conceptApprovedExtraEmail2Address: "",
    conceptApprovedExtraEmail3: false,
    conceptApprovedExtraEmail3Address: "",
    qldConceptApprovedFromEmail: "",
    qldConceptApprovedToEmail: "",
    qldConceptApprovedSendToClients: false,
    qldConceptApprovedExtraEmail1: false,
    qldConceptApprovedExtraEmail1Address: "",
    qldConceptApprovedExtraEmail2: false,
    qldConceptApprovedExtraEmail2Address: "",
    qldConceptApprovedExtraEmail3: false,
    qldConceptApprovedExtraEmail3Address: "",
    wdsApprovedFromEmail: "",
    wdsApprovedToEmail: "",
    wdsApprovedToEmail2: "",
    wdsApprovedSendToClients: false,
    wdsApprovedExtraEmail1: false,
    wdsApprovedExtraEmail1Address: "",
    wdsApprovedExtraEmail2: false,
    wdsApprovedExtraEmail2Address: "",
    wdsApprovedExtraEmail3: false,
    wdsApprovedExtraEmail3Address: "",
    qldWdsApprovedFromEmail: "",
    qldWdsApprovedToEmail: "",
    qldWdsApprovedToEmail2: "",
    qldWdsApprovedSendToClients: false,
    qldWdsApprovedExtraEmail1: false,
    qldWdsApprovedExtraEmail1Address: "",
    qldWdsApprovedExtraEmail2: false,
    qldWdsApprovedExtraEmail2Address: "",
    qldWdsApprovedExtraEmail3: false,
    qldWdsApprovedExtraEmail3Address: "",
  };
}

function normalizeStreamSettingsMap(raw, streamOptions = STREAM_OPTIONS_FALLBACK, legacyToVic = {}) {
  let parsed = raw;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = {};
    }
  }
  const src = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  const out = {};
  const options = Array.isArray(streamOptions) && streamOptions.length ? streamOptions : STREAM_OPTIONS_FALLBACK;
  for (const stream of options) {
    const legacyKey = Object.keys(legacyToVic).find((k) => legacyToVic[k] === stream) || null;
    const sourceRow =
      (src[stream] && typeof src[stream] === "object" && src[stream]) ||
      (legacyKey && src[legacyKey] && typeof src[legacyKey] === "object" ? src[legacyKey] : null) ||
      {};
    const row = { ...sourceRow };
    row.drawings = { ...defaultDrawingsState(), ...(row.drawings && typeof row.drawings === "object" ? row.drawings : {}) };
    // Keep current values and seed the duplicated QLD-side fields from existing values.
    if (!row.drawings.qldDesignToSalespersonFromEmail) {
      row.drawings.qldDesignToSalespersonFromEmail = row.drawings.designToSalespersonFromEmail || "";
    }
    if (!row.drawings.qldDesignToSalespersonToEmail) {
      row.drawings.qldDesignToSalespersonToEmail = row.drawings.designToSalespersonToEmail || "";
    }
    if (!row.drawings.qldDesignToSalespersonToEmail2) {
      row.drawings.qldDesignToSalespersonToEmail2 = row.drawings.designToSalespersonToEmail2 || "";
    }
    if (!row.drawings.qldDesignToSalespersonCrmToEmail) {
      row.drawings.qldDesignToSalespersonCrmToEmail = row.drawings.designToSalespersonCrmToEmail || "";
    }
    if (!row.drawings.qldDesignToSalespersonConstructionToEmail) {
      row.drawings.qldDesignToSalespersonConstructionToEmail =
        row.drawings.designToSalespersonConstructionToEmail || "";
    }
    if (!row.drawings.qldDesignToSalespersonConstructionToEmail2) {
      row.drawings.qldDesignToSalespersonConstructionToEmail2 =
        row.drawings.designToSalespersonConstructionToEmail2 || "";
    }
    if (!row.drawings.qldDesignToSalespersonConstructionToEmail3) {
      row.drawings.qldDesignToSalespersonConstructionToEmail3 =
        row.drawings.designToSalespersonConstructionToEmail3 || "";
    }
    if (!row.drawings.qldDesignToSalespersonConstructionToEmail4) {
      row.drawings.qldDesignToSalespersonConstructionToEmail4 =
        row.drawings.designToSalespersonConstructionToEmail4 || "";
    }
    if (!row.drawings.qldSalespersonToClientFromEmail) {
      row.drawings.qldSalespersonToClientFromEmail = row.drawings.salespersonToClientFromEmail || "";
    }
    if (!row.drawings.salespersonToClientPermitFromEmail) {
      row.drawings.salespersonToClientPermitFromEmail = row.drawings.salespersonToClientFromEmail || "";
    }
    if (!row.drawings.qldSalespersonToClientPermitFromEmail) {
      row.drawings.qldSalespersonToClientPermitFromEmail =
        row.drawings.qldSalespersonToClientFromEmail || row.drawings.salespersonToClientFromEmail || "";
    }
    if (row.drawings.qldSendToClients == null) {
      row.drawings.qldSendToClients = !!row.drawings.sendToClients;
    }
    if (row.drawings.qldExtraEmail1 == null) row.drawings.qldExtraEmail1 = !!row.drawings.extraEmail1;
    if (!row.drawings.qldExtraEmail1Address) row.drawings.qldExtraEmail1Address = row.drawings.extraEmail1Address || "";
    if (row.drawings.qldExtraEmail2 == null) row.drawings.qldExtraEmail2 = !!row.drawings.extraEmail2;
    if (!row.drawings.qldExtraEmail2Address) row.drawings.qldExtraEmail2Address = row.drawings.extraEmail2Address || "";
    if (row.drawings.qldExtraEmail3 == null) row.drawings.qldExtraEmail3 = !!row.drawings.extraEmail3;
    if (!row.drawings.qldExtraEmail3Address) row.drawings.qldExtraEmail3Address = row.drawings.extraEmail3Address || "";
    seedSalesNotesFromDesignNotesReversed(row.drawings);
    delete row.newProject;
    out[stream] = row;
  }
  return out;
}

/** Map selected stream row to the VIC and QLD settings keys (e.g. `ATA - VIC` / `ATA - QLD`). */
function resolveVicQldStreamKeys(streamKey) {
  const s = String(streamKey || "").trim();
  if (/ - VIC$/i.test(s)) {
    return { vicKey: s, qldKey: s.replace(/ - VIC$/i, " - QLD") };
  }
  if (/ - QLD$/i.test(s)) {
    return { vicKey: s.replace(/ - QLD$/i, " - VIC"), qldKey: s };
  }
  return { vicKey: s, qldKey: s };
}

function streamBaseLabel(streamKey, streamsCatalog = FALLBACK_STREAMS) {
  const s = String(streamKey || "").trim();
  const match = (streamsCatalog || []).find((row) => {
    const keys = row.is_sgf || /\s-\s*(VIC|QLD)$/i.test(row.name)
      ? [row.name]
      : [`${row.name} - VIC`, `${row.name} - QLD`];
    return keys.includes(s);
  });
  if (match?.display_name) return match.display_name;
  if (s === "SGF - VIC" || s === "SGF - QLD") return "SGF - Retail";
  if (s.startsWith("Dual Dwelling -")) return "Dual Dwelling Investments";
  return s.replace(/\s*-\s*(VIC|QLD)\s*$/i, "");
}

const columnPanelStyle = {
  background: WHITE,
  borderRadius: "10px",
  padding: "12px 14px",
  border: `1px solid ${MONUMENT}33`,
  boxSizing: "border-box",
  minHeight: "120px",
  display: "flex",
  flexDirection: "column",
  gap: "10px",
};

const columnTitleStyle = {
  margin: 0,
  fontSize: "0.95rem",
  fontWeight: 700,
  color: MONUMENT,
  paddingBottom: "6px",
  borderBottom: `1px solid ${MONUMENT}22`,
};

const inputStyle = {
  width: "100%",
  padding: "8px 10px",
  borderRadius: "8px",
  border: `1px solid ${MONUMENT}33`,
  fontSize: "0.88rem",
  color: MONUMENT,
  background: WHITE,
  boxSizing: "border-box",
};

const selectStyle = {
  ...inputStyle,
  cursor: "pointer",
};

function NewProjectTeamEmailToListEditor({ emails, disabled, onListChange, onCommit }) {
  const externalList = coerceNewProjectTeamEmailToArray(emails);
  const [list, setList] = useState(externalList);
  const externalKey = JSON.stringify(externalList);

  useEffect(() => {
    setList(coerceNewProjectTeamEmailToArray(emails));
  }, [externalKey, emails]);

  function updateAt(i, val) {
    const next = [...list];
    next[i] = val;
    setList(next);
    onListChange(next);
  }

  function addRow(e) {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    const next = [...list, ""];
    setList(next);
    onListChange(next);
  }

  function removeAt(i) {
    const next = list.filter((_, j) => j !== i);
    setList(next);
    onListChange(next);
    onCommit();
  }

  const btnStyle = {
    fontSize: "0.82rem",
    fontWeight: 600,
    padding: "6px 10px",
    borderRadius: "8px",
    border: `1px solid ${MONUMENT}55`,
    background: WHITE,
    color: MONUMENT,
    cursor: disabled ? "not-allowed" : "pointer",
    opacity: disabled ? 0.55 : 1,
  };

  const scrollAreaStyle = {
    maxHeight: "min(28vh, 200px)",
    overflowY: "auto",
    overflowX: "hidden",
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    minHeight: 0,
    paddingRight: "6px",
    boxSizing: "border-box",
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "8px", minWidth: 0 }}>
      <div style={scrollAreaStyle}>
        {list.length === 0 ? (
          <span style={{ fontSize: "0.82rem", color: `${MONUMENT}99` }}>No addresses yet.</span>
        ) : null}
        {list.map((email, i) => (
          <div key={i} style={{ display: "flex", gap: "8px", alignItems: "center", minWidth: 0 }}>
            <input
              type="text"
              autoComplete="off"
              value={email}
              onChange={(e) => updateAt(i, e.target.value)}
              onBlur={onCommit}
              disabled={disabled}
              placeholder="name@example.com"
              style={{ ...inputStyle, flex: 1, minWidth: 0 }}
            />
            <button type="button" disabled={disabled} style={btnStyle} onClick={() => removeAt(i)}>
              Remove
            </button>
          </div>
        ))}
      </div>
      <div style={{ flexShrink: 0 }}>
        <button type="button" disabled={disabled} style={btnStyle} onClick={addRow}>
          Add email
        </button>
      </div>
    </div>
  );
}

const TEAM_TO_MANUAL = "__manual__";

/** Multi-To list: pick an SMTP address or enter one manually. */
function TeamEmailToSmtpListEditor({ emails, smtpOptions, disabled, onListChange, onCommit }) {
  const externalList = coerceNewProjectTeamEmailToArray(emails);
  const [list, setList] = useState(externalList);
  const [manualByIndex, setManualByIndex] = useState({});
  const externalKey = JSON.stringify(externalList);

  useEffect(() => {
    const next = coerceNewProjectTeamEmailToArray(emails);
    setList(next);
    setManualByIndex((prev) => {
      const mapped = {};
      next.forEach((email, i) => {
        const t = String(email || "").trim();
        const inSmtp =
          t !== "" && smtpOptions.some((o) => o.toLowerCase() === t.toLowerCase());
        mapped[i] = prev[i] === true ? true : t !== "" && !inSmtp;
      });
      return mapped;
    });
  }, [externalKey, emails, smtpOptions]);

  function updateAt(i, val) {
    const next = [...list];
    next[i] = val;
    setList(next);
    onListChange(next);
  }

  function addRow(e) {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    const next = [...list, ""];
    setList(next);
    onListChange(next);
    setManualByIndex((prev) => ({ ...prev, [next.length - 1]: false }));
  }

  function removeAt(i) {
    const next = list.filter((_, j) => j !== i);
    setList(next);
    onListChange(next);
    setManualByIndex((prev) => {
      const mapped = {};
      next.forEach((_, j) => {
        const old = j < i ? j : j + 1;
        mapped[j] = !!prev[old];
      });
      return mapped;
    });
    onCommit();
  }

  function selectModeValue(email, isManual) {
    const t = String(email || "").trim();
    if (isManual) return TEAM_TO_MANUAL;
    if (!t) return "";
    const match = smtpOptions.find((o) => o.toLowerCase() === t.toLowerCase());
    return match || TEAM_TO_MANUAL;
  }

  function onModeChange(i, selected) {
    if (selected === TEAM_TO_MANUAL) {
      setManualByIndex((prev) => ({ ...prev, [i]: true }));
      return;
    }
    setManualByIndex((prev) => ({ ...prev, [i]: false }));
    updateAt(i, selected);
    onCommit();
  }

  const btnStyle = {
    fontSize: "0.82rem",
    fontWeight: 600,
    padding: "6px 10px",
    borderRadius: "8px",
    border: `1px solid ${MONUMENT}55`,
    background: WHITE,
    color: MONUMENT,
    cursor: disabled ? "not-allowed" : "pointer",
    opacity: disabled ? 0.55 : 1,
  };

  const scrollAreaStyle = {
    maxHeight: "min(28vh, 200px)",
    overflowY: "auto",
    overflowX: "hidden",
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    minHeight: 0,
    paddingRight: "6px",
    boxSizing: "border-box",
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "8px", minWidth: 0 }}>
      <div style={scrollAreaStyle}>
        {list.length === 0 ? (
          <span style={{ fontSize: "0.82rem", color: `${MONUMENT}99` }}>No addresses yet.</span>
        ) : null}
        {list.map((email, i) => {
          const isManual = !!manualByIndex[i];
          const modeValue = selectModeValue(email, isManual);
          return (
            <div
              key={i}
              style={{ display: "flex", flexDirection: "column", gap: "6px", minWidth: 0 }}
            >
              <div style={{ display: "flex", gap: "8px", alignItems: "center", minWidth: 0 }}>
                <select
                  value={modeValue}
                  disabled={disabled}
                  onChange={(e) => onModeChange(i, e.target.value)}
                  style={{ ...selectStyle, flex: 1, minWidth: 0 }}
                >
                  <option value="">— None —</option>
                  {smtpOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                  <option value={TEAM_TO_MANUAL}>Enter manually…</option>
                </select>
                <button type="button" disabled={disabled} style={btnStyle} onClick={() => removeAt(i)}>
                  Remove
                </button>
              </div>
              {isManual || modeValue === TEAM_TO_MANUAL ? (
                <input
                  type="text"
                  autoComplete="off"
                  value={email}
                  onChange={(e) => updateAt(i, e.target.value)}
                  onBlur={onCommit}
                  disabled={disabled}
                  placeholder="name@example.com"
                  style={{ ...inputStyle, width: "100%", boxSizing: "border-box" }}
                />
              ) : null}
            </div>
          );
        })}
      </div>
      <div style={{ flexShrink: 0 }}>
        <button type="button" disabled={disabled} style={btnStyle} onClick={addRow}>
          Add email
        </button>
      </div>
    </div>
  );
}

function canonicalizeNewProjectClientToToken(raw) {
  const v = raw == null ? "" : String(raw).trim();
  if (!v) return "";
  const match = NEW_PROJECT_CLIENT_TO_TOKENS.find((t) => t.toLowerCase() === v.toLowerCase());
  return match || "";
}

function NewProjectClientEmailToSelect({ value, disabled, onValueChange, onCommit }) {
  const v = value == null ? "" : String(value).trim();
  const canonical = canonicalizeNewProjectClientToToken(v);
  const orphan = v !== "" && canonical === "";

  return (
    <select
      value={canonical || (orphan ? v : "")}
      disabled={disabled}
      onChange={(e) => {
        onValueChange(canonicalizeNewProjectClientToToken(e.target.value));
        if (typeof onCommit === "function") onCommit();
      }}
      onBlur={onCommit}
      style={selectStyle}
    >
      <option value="">— None —</option>
      <option value="{Contact1}">Client 1 contact email ({"{Contact1}"})</option>
      <option value="{Contact2}">Client 2 contact email ({"{Contact2}"})</option>
      <option value="{Contact3}">Client 3 contact email ({"{Contact3}"})</option>
      {orphan ? (
        <option value={v}>
          {v} (legacy — pick a Contact token or None)
        </option>
      ) : null}
    </select>
  );
}

function investorLeadTemplateLabel(template) {
  const name = String(template?.name || "").trim() || "Untitled";
  const group = String(template?.template_group || "").trim();
  return group ? `${group} — ${name}` : name;
}

function InvestorLeadTemplateSelect({ templates, templateId, templateName, disabled, onCommit }) {
  const savedId = templateId == null ? "" : String(templateId).trim();
  const list = Array.isArray(templates) ? templates : [];
  const sorted = [...list].sort((a, b) =>
    investorLeadTemplateLabel(a).localeCompare(investorLeadTemplateLabel(b), undefined, { sensitivity: "base" })
  );
  const known = savedId !== "" && sorted.some((t) => String(t.id) === savedId);
  const orphan = savedId !== "" && !known;

  return (
    <select
      value={savedId}
      disabled={disabled}
      onChange={(e) => {
        const id = e.target.value;
        const tpl = sorted.find((t) => String(t.id) === id);
        onCommit(id, tpl ? String(tpl.name || "").trim() : "");
      }}
      style={selectStyle}
    >
      <option value="">— None —</option>
      {sorted.map((template) => (
        <option key={template.id} value={String(template.id)}>
          {investorLeadTemplateLabel(template)}
        </option>
      ))}
      {orphan ? (
        <option value={savedId}>
          {templateName ? `${templateName} (not in template list)` : "Saved template (not in template list)"}
        </option>
      ) : null}
    </select>
  );
}

function DrawingNotifySmtpSelect({ smtpOptions, value, disabled, onValueChange, onCommit }) {
  const v = value == null ? "" : String(value).trim();
  const resolved =
    v === "" ? "" : smtpOptions.find((o) => o.toLowerCase() === v.toLowerCase()) ?? v;
  const orphan = v !== "" && !smtpOptions.some((o) => o.toLowerCase() === v.toLowerCase());

  return (
    <select
      value={resolved}
      disabled={disabled}
      onChange={(e) => {
        onValueChange(e.target.value);
        // Persist on change — blur alone can miss saves when the section collapses/unmounts
        if (typeof onCommit === "function") onCommit();
      }}
      onBlur={onCommit}
      style={selectStyle}
    >
      <option value="">— None —</option>
      {smtpOptions.map((email) => (
        <option key={email} value={email}>
          {email}
        </option>
      ))}
      {orphan ? (
        <option value={v}>
          {v} (not in SMTP list)
        </option>
      ) : null}
    </select>
  );
}

/** Left column: global email settings (not tied to a stream row). */
const EMAIL_NAV_GENERAL = "general";

const GLOBAL_EMAIL_SECTIONS = [
  { key: "colours", label: "Colours" },
  { key: "drawings", label: "Drawings" },
  { key: "hotList", label: "Hot List" },
  { key: "depositBalance", label: "Deposit Balance" },
  { key: "windows", label: "Windows" },
  { key: "newProject", label: "New Project" },
  { key: "cancelledProject", label: "Cancelled Project" },
  { key: "finalCertificates", label: "Final Certificates" },
  { key: "dj", label: "D&J" },
];

const CANCELLED_PROJECT_SECTIONS = [
  {
    title: "Email to Team",
    fields: [
      { key: "teamEmailFrom", label: "Team Email - From", selectKind: "smtp" },
      { key: "teamEmailTo", label: "Team Email - To", selectKind: "teamEmailToSmtpList" },
    ],
  },
];

function defaultCancelledProjectState() {
  return normalizeCancelledProjectBranch({});
}

function defaultCancelledProjectSectionOpen() {
  const open = { vic: {}, qld: {} };
  for (const s of CANCELLED_PROJECT_SECTIONS) {
    open.vic[s.title] = false;
    open.qld[s.title] = false;
  }
  return open;
}

export default function StreamSettings() {
  const [emailNavScope, setEmailNavScope] = useState(EMAIL_NAV_GENERAL);
  const [streamsCatalog, setStreamsCatalog] = useState(FALLBACK_STREAMS);
  const [streamOptions, setStreamOptions] = useState(STREAM_OPTIONS_FALLBACK);
  const [selectedStream, setSelectedStream] = useState(STREAM_OPTIONS_FALLBACK[0]);
  const [activeSection, setActiveSection] = useState("drawings");
  const [globalEmailSection, setGlobalEmailSection] = useState("colours");
  const [streamSettingsMap, setStreamSettingsMap] = useState(() =>
    normalizeStreamSettingsMap({}, STREAM_OPTIONS_FALLBACK, buildLegacyStreamToVicMap(FALLBACK_STREAMS))
  );
  const streamSettingsMapRef = useRef(streamSettingsMap);
  streamSettingsMapRef.current = streamSettingsMap;
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [smtpSlotEmails, setSmtpSlotEmails] = useState([]);
  const [newProjectSectionOpen, setNewProjectSectionOpen] = useState(defaultNewProjectSectionOpen);
  const [cancelledProjectSectionOpen, setCancelledProjectSectionOpen] = useState(
    defaultCancelledProjectSectionOpen
  );
  const [depositBalanceSectionOpen, setDepositBalanceSectionOpen] = useState(defaultDepositBalanceSectionOpen);
  const [generalDrawingsSectionOpen, setGeneralDrawingsSectionOpen] = useState(defaultGeneralDrawingsSectionOpen);
  const [drawingSectionOpen, setDrawingSectionOpen] = useState(defaultDrawingSectionOpen);
  const [hotListSoldSectionOpen, setHotListSoldSectionOpen] = useState(false);
  const [windowsOrderingSectionOpen, setWindowsOrderingSectionOpen] = useState(false);
  const [finalCertificatesSectionOpen, setFinalCertificatesSectionOpen] = useState(false);
  const [investorLeadSectionOpen, setInvestorLeadSectionOpen] = useState(false);
  const [emailTemplates, setEmailTemplates] = useState([]);
  const [emailGeneral, setEmailGeneral] = useState(() => parseEmailGeneralJson(null));
  const emailGeneralRef = useRef(emailGeneral);
  const streamDisplayList = emailSettingsDisplayItems(streamsCatalog);

  useEffect(() => {
    if (emailNavScope === EMAIL_NAV_GENERAL && globalEmailSection === "newProject") {
      setNewProjectSectionOpen(defaultNewProjectSectionOpen());
    }
    if (emailNavScope === EMAIL_NAV_GENERAL && globalEmailSection === "cancelledProject") {
      setCancelledProjectSectionOpen(defaultCancelledProjectSectionOpen());
    }
    if (emailNavScope === EMAIL_NAV_GENERAL && globalEmailSection === "depositBalance") {
      setDepositBalanceSectionOpen(defaultDepositBalanceSectionOpen());
    }
    if (emailNavScope === EMAIL_NAV_GENERAL && globalEmailSection === "drawings") {
      setGeneralDrawingsSectionOpen(defaultGeneralDrawingsSectionOpen());
    }
    if (emailNavScope !== "stream") return;
    if (activeSection === "drawings") {
      setDrawingSectionOpen(defaultDrawingSectionOpen());
    }
  }, [activeSection, emailNavScope, globalEmailSection]);

  useEffect(() => {
    if (activeSection === "colours") {
      setActiveSection("drawings");
    }
  }, [activeSection]);

  const loadSettings = useCallback(async () => {
    try {
      setLoading(true);
      const catalog = await fetchStreams(API_URL);
      const options = emailSettingsKeysFromStreams(catalog);
      const legacyMap = buildLegacyStreamToVicMap(catalog);
      setStreamsCatalog(catalog);
      setStreamOptions(options);
      setSelectedStream((prev) => (options.includes(prev) ? prev : options[0]));

      const res = await fetch(`${API_URL}/api/settings`);
      if (!res.ok) throw new Error("Failed to load settings");
      let data = await res.json();
      const rawStreamMap = parseStreamSettingsRaw(data.stream_settings_json);
      let eg = parseEmailGeneralJson(data.email_general_json);
      if (isGeneralNewProjectConfigEmpty(eg)) {
        const vicL = rawStreamMap["SGF - VIC"]?.newProject;
        const qldL = rawStreamMap["SGF - QLD"]?.newProject;
        const migrated = {
          ...eg,
          newProject: {
            vic: normalizeNewProjectBranchFromRaw(vicL),
            qld: normalizeNewProjectBranchFromRaw(qldL),
          },
        };
        if (!isGeneralNewProjectConfigEmpty(migrated)) {
          try {
            setSaving(true);
            const putRes = await fetch(`${API_URL}/api/settings`, {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ email_general_json: migrated }),
            });
            if (putRes.ok) {
              data = await putRes.json();
              eg = parseEmailGeneralJson(data.email_general_json);
            } else {
              console.warn("Could not persist migrated New Project general settings:", await putRes.text());
            }
          } catch (migErr) {
            console.warn("Could not persist migrated New Project general settings:", migErr);
          } finally {
            setSaving(false);
          }
        }
      }
      if (isGeneralDrawingsUploadConfigEmpty(eg)) {
        const migratedDrawings = {
          ...eg,
          drawingsUpload: {
            vic: drawingsUploadBranchFromStreamDrawings(rawStreamMap["SGF - VIC"]?.drawings, "vic"),
            qld: drawingsUploadBranchFromStreamDrawings(rawStreamMap["SGF - QLD"]?.drawings, "qld"),
          },
        };
        if (!isGeneralDrawingsUploadConfigEmpty(migratedDrawings)) {
          try {
            setSaving(true);
            const putRes = await fetch(`${API_URL}/api/settings`, {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ email_general_json: migratedDrawings }),
            });
            if (putRes.ok) {
              data = await putRes.json();
              eg = parseEmailGeneralJson(data.email_general_json);
            } else {
              console.warn("Could not persist migrated Drawings Upload general settings:", await putRes.text());
            }
          } catch (migErr) {
            console.warn("Could not persist migrated Drawings Upload general settings:", migErr);
          } finally {
            setSaving(false);
          }
        }
      }
      {
        const { next: migratedRest, changed: restChanged } = migrateRemainingGeneralDrawingsFromStream(
          eg,
          rawStreamMap
        );
        if (restChanged) {
          try {
            setSaving(true);
            const putRes = await fetch(`${API_URL}/api/settings`, {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ email_general_json: migratedRest }),
            });
            if (putRes.ok) {
              data = await putRes.json();
              eg = parseEmailGeneralJson(data.email_general_json);
            } else {
              console.warn("Could not persist migrated General Drawings settings:", await putRes.text());
            }
          } catch (migErr) {
            console.warn("Could not persist migrated General Drawings settings:", migErr);
          } finally {
            setSaving(false);
          }
        }
      }
      setStreamSettingsMap(normalizeStreamSettingsMap(data.stream_settings_json, options, legacyMap));
      setSmtpSlotEmails(smtpSlotEmailsFromSettings(data));
      setEmailGeneral(eg);
      emailGeneralRef.current = eg;
      try {
        const templateRes = await fetch(`${API_URL}/api/email-templates`, { headers: getApiHeaders() });
        if (templateRes.ok) {
          const templateData = await templateRes.json();
          setEmailTemplates(Array.isArray(templateData) ? templateData : []);
        } else {
          setEmailTemplates([]);
        }
      } catch (templateErr) {
        console.error("Error fetching email templates:", templateErr);
        setEmailTemplates([]);
      }
    } catch (e) {
      console.error(e);
      setStreamSettingsMap(
        normalizeStreamSettingsMap(
          {},
          STREAM_OPTIONS_FALLBACK,
          buildLegacyStreamToVicMap(FALLBACK_STREAMS)
        )
      );
      setSmtpSlotEmails([]);
      const eg = parseEmailGeneralJson(null);
      setEmailGeneral(eg);
      emailGeneralRef.current = eg;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  async function persistStreamSettings(nextMap) {
    try {
      setSaving(true);
      const res = await fetch(`${API_URL}/api/settings`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stream_settings_json: streamSettingsMapForPersist(nextMap, streamOptions) }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || res.statusText);
      }
      const data = await res.json();
      const legacyMap = buildLegacyStreamToVicMap(streamsCatalog);
      setStreamSettingsMap(
        normalizeStreamSettingsMap(data.stream_settings_json, streamOptions, legacyMap)
      );
      setSmtpSlotEmails(smtpSlotEmailsFromSettings(data));
      const eg = parseEmailGeneralJson(data.email_general_json);
      setEmailGeneral(eg);
      emailGeneralRef.current = eg;
    } catch (e) {
      console.error(e);
      alert(`Could not save stream settings: ${e.message}`);
      await loadSettings();
    } finally {
      setSaving(false);
    }
  }

  async function persistEmailGeneral(nextJson) {
    try {
      setSaving(true);
      const res = await fetch(`${API_URL}/api/settings`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email_general_json: emailGeneralJsonForPersist(nextJson) }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || res.statusText);
      }
      const data = await res.json();
      const eg = parseEmailGeneralJson(data.email_general_json);
      setEmailGeneral(eg);
      emailGeneralRef.current = eg;
      setSmtpSlotEmails(smtpSlotEmailsFromSettings(data));
    } catch (e) {
      console.error(e);
      alert(`Could not save General email settings: ${e.message}`);
      await loadSettings();
    } finally {
      setSaving(false);
    }
  }

  function updateHotListSoldField(fieldKey, value) {
    setEmailGeneral((prev) => {
      const next = {
        ...prev,
        hotList: { ...prev.hotList, [fieldKey]: value },
      };
      emailGeneralRef.current = next;
      return next;
    });
  }

  function flushPersistHotListEmail() {
    void persistEmailGeneral(emailGeneralRef.current);
  }

  function patchInvestorLead(patch) {
    const prev = emailGeneralRef.current || {};
    const next = {
      ...prev,
      investorLead: { ...(prev.investorLead || {}), ...patch },
    };
    emailGeneralRef.current = next;
    setEmailGeneral(next);
    return next;
  }

  function updateInvestorLeadField(fieldKey, value) {
    return patchInvestorLead({ [fieldKey]: value });
  }

  function flushPersistInvestorLeadEmail(nextJson) {
    void persistEmailGeneral(nextJson || emailGeneralRef.current);
  }

  function updateWindowsField(fieldKey, value) {
    setEmailGeneral((prev) => {
      const next = {
        ...prev,
        windows: { ...(prev.windows || {}), [fieldKey]: value },
      };
      emailGeneralRef.current = next;
      return next;
    });
  }

  function flushPersistWindowsEmail() {
    void persistEmailGeneral(emailGeneralRef.current);
  }

  function updateFinalCertificatesField(region, fieldKey, value) {
    const branchKey = region === "qld" ? "qld" : "vic";
    // Build next synchronously so onChange → onCommit can persist the new value immediately
    const prev = emailGeneralRef.current || parseEmailGeneralJson(null);
    const root = normalizeFinalCertificatesRoot(prev.finalCertificates);
    const mergedBranch = {
      ...normalizeFinalCertificatesBranch(root[branchKey]),
      [fieldKey]:
        fieldKey === "includeClient"
          ? value === true || value === "true" || value === 1
          : value == null
            ? ""
            : String(value).trim(),
    };
    const next = {
      ...prev,
      finalCertificates: {
        ...root,
        [branchKey]: normalizeFinalCertificatesBranch(mergedBranch),
      },
    };
    emailGeneralRef.current = next;
    setEmailGeneral(next);
  }

  function flushPersistFinalCertificatesEmail() {
    void persistEmailGeneral(emailGeneralRef.current);
  }

  function updateDepositBalanceField(region, fieldKey, value) {
    const branchKey = region === "qld" ? "qld" : "vic";
    setEmailGeneral((prev) => {
      const dbRoot =
        prev.depositBalance && typeof prev.depositBalance === "object"
          ? prev.depositBalance
          : { vic: defaultDepositBalanceState(), qld: defaultDepositBalanceState() };
      const mergedBranch = {
        ...defaultDepositBalanceState(),
        ...(dbRoot[branchKey] && typeof dbRoot[branchKey] === "object" ? dbRoot[branchKey] : {}),
        [fieldKey]: value == null ? "" : String(value).trim(),
      };
      const next = {
        ...prev,
        depositBalance: {
          ...dbRoot,
          [branchKey]: mergedBranch,
        },
      };
      emailGeneralRef.current = next;
      return next;
    });
  }

  function flushPersistDepositBalanceEmail() {
    void persistEmailGeneral(emailGeneralRef.current);
  }

  function updateGeneralDrawingsSectionField(rootKey, region, fieldKey, value) {
    const branchKey = region === "qld" ? "qld" : "vic";
    // Build next synchronously so onChange → onCommit can persist the new value immediately
    const prev = emailGeneralRef.current || parseEmailGeneralJson(null);
    const root =
      prev[rootKey] && typeof prev[rootKey] === "object"
        ? prev[rootKey]
        : emptyGeneralDrawingsRoot(rootKey);
    const mergedBranch = {
      ...normalizeGeneralDrawingsBranch(rootKey, {}),
      ...(root[branchKey] && typeof root[branchKey] === "object" ? root[branchKey] : {}),
      [fieldKey]: value == null ? "" : String(value).trim(),
    };
    const next = {
      ...prev,
      [rootKey]: {
        ...root,
        [branchKey]: normalizeGeneralDrawingsBranch(rootKey, mergedBranch),
      },
    };
    emailGeneralRef.current = next;
    setEmailGeneral(next);
  }

  function flushPersistGeneralDrawings() {
    void persistEmailGeneral(emailGeneralRef.current);
  }

  function updateGeneralNewProjectField(region, fieldKey, value) {
    let v = value;
    if (fieldKey === "clientEmailTo") {
      v = canonicalizeNewProjectClientToToken(v);
    }
    if (
      fieldKey === "clientEmailTo2" ||
      fieldKey === "clientEmailFrom" ||
      fieldKey === "teamEmailFrom"
    ) {
      v = v == null ? "" : String(v).trim();
    }
    if (fieldKey === "teamEmailTo") {
      v = coerceNewProjectTeamEmailToArray(v);
    }
    const branchKey = region === "qld" ? "qld" : "vic";
    // Build next synchronously so onChange → onCommit can persist the new value immediately
    const prev = emailGeneralRef.current || parseEmailGeneralJson(null);
    const npRoot =
      prev.newProject && typeof prev.newProject === "object"
        ? prev.newProject
        : { vic: defaultNewProjectState(), qld: defaultNewProjectState() };
    const mergedBranch = {
      ...defaultNewProjectState(),
      ...(npRoot[branchKey] && typeof npRoot[branchKey] === "object" ? npRoot[branchKey] : {}),
      [fieldKey]: v,
    };
    const next = {
      ...prev,
      newProject: { ...npRoot, [branchKey]: mergedBranch },
    };
    emailGeneralRef.current = next;
    setEmailGeneral(next);
  }

  function flushPersistGeneralNewProject() {
    void persistEmailGeneral(emailGeneralRef.current);
  }

  function updateGeneralCancelledProjectField(region, fieldKey, value) {
    let v = value;
    if (fieldKey === "teamEmailFrom") {
      v = v == null ? "" : String(v).trim();
    }
    if (fieldKey === "teamEmailTo") {
      v = coerceNewProjectTeamEmailToArray(v);
    }
    const branchKey = region === "qld" ? "qld" : "vic";
    const prev = emailGeneralRef.current || parseEmailGeneralJson(null);
    const cpRoot =
      prev.cancelledProject && typeof prev.cancelledProject === "object"
        ? prev.cancelledProject
        : { vic: defaultCancelledProjectState(), qld: defaultCancelledProjectState() };
    const mergedBranch = {
      ...defaultCancelledProjectState(),
      ...(cpRoot[branchKey] && typeof cpRoot[branchKey] === "object" ? cpRoot[branchKey] : {}),
      [fieldKey]: v,
    };
    const next = {
      ...prev,
      cancelledProject: { ...cpRoot, [branchKey]: mergedBranch },
    };
    emailGeneralRef.current = next;
    setEmailGeneral(next);
  }

  function flushPersistGeneralCancelledProject() {
    void persistEmailGeneral(emailGeneralRef.current);
  }

  function toggleDrawingOption(stream, optionKey) {
    const next = normalizeStreamSettingsMap(streamSettingsMapRef.current, streamOptions);
    const row = next[stream] || { drawings: defaultDrawingsState() };
    const drawings = { ...defaultDrawingsState(), ...(row.drawings || {}) };
    const cur = !!drawings[optionKey];
    next[stream] = {
      ...row,
      drawings: { ...drawings, [optionKey]: !cur },
    };
    streamSettingsMapRef.current = next;
    setStreamSettingsMap(next);
    void persistStreamSettings(next);
  }

  function updateDrawingText(stream, addrKey, value) {
    const next = normalizeStreamSettingsMap(streamSettingsMapRef.current, streamOptions);
    const row = next[stream] || { drawings: defaultDrawingsState() };
    next[stream] = {
      ...row,
      drawings: { ...defaultDrawingsState(), ...(row.drawings || {}), [addrKey]: value },
    };
    streamSettingsMapRef.current = next;
    setStreamSettingsMap(next);
  }

  function flushPersist() {
    void persistStreamSettings(normalizeStreamSettingsMap(streamSettingsMapRef.current, streamOptions));
  }

  const selectedStreamLabel = streamBaseLabel(selectedStream, streamsCatalog);
  const { vicKey, qldKey } = resolveVicQldStreamKeys(selectedStream);
  const npRoot =
    emailGeneral.newProject && typeof emailGeneral.newProject === "object"
      ? emailGeneral.newProject
      : { vic: defaultNewProjectState(), qld: defaultNewProjectState() };
  const vicGenNp = {
    ...defaultNewProjectState(),
    ...(npRoot.vic && typeof npRoot.vic === "object" ? npRoot.vic : {}),
  };
  const qldGenNp = {
    ...defaultNewProjectState(),
    ...(npRoot.qld && typeof npRoot.qld === "object" ? npRoot.qld : {}),
  };
  const cpRoot =
    emailGeneral.cancelledProject && typeof emailGeneral.cancelledProject === "object"
      ? emailGeneral.cancelledProject
      : { vic: defaultCancelledProjectState(), qld: defaultCancelledProjectState() };
  const vicGenCp = {
    ...defaultCancelledProjectState(),
    ...(cpRoot.vic && typeof cpRoot.vic === "object" ? cpRoot.vic : {}),
  };
  const qldGenCp = {
    ...defaultCancelledProjectState(),
    ...(cpRoot.qld && typeof cpRoot.qld === "object" ? cpRoot.qld : {}),
  };
  const dbRoot =
    emailGeneral.depositBalance && typeof emailGeneral.depositBalance === "object"
      ? emailGeneral.depositBalance
      : { vic: defaultDepositBalanceState(), qld: defaultDepositBalanceState() };
  const vicGenDb = {
    ...defaultDepositBalanceState(),
    ...(dbRoot.vic && typeof dbRoot.vic === "object" ? dbRoot.vic : {}),
  };
  const qldGenDb = {
    ...defaultDepositBalanceState(),
    ...(dbRoot.qld && typeof dbRoot.qld === "object" ? dbRoot.qld : {}),
  };
  function generalDrawingsBranchFor(rootKey, region) {
    const root =
      emailGeneral[rootKey] && typeof emailGeneral[rootKey] === "object"
        ? emailGeneral[rootKey]
        : emptyGeneralDrawingsRoot(rootKey);
    return {
      ...normalizeGeneralDrawingsBranch(rootKey, {}),
      ...(root[region] && typeof root[region] === "object" ? root[region] : {}),
    };
  }
  const drawingsVicRow = streamSettingsMap[vicKey]?.drawings || defaultDrawingsState();
  const drawingsQldRow = streamSettingsMap[qldKey]?.drawings || defaultDrawingsState();

  return (
    <>
    <div
      style={{
        width: "100%",
        height: "100%",
        minWidth: 0,
        minHeight: 0,
        flex: 1,
        display: "grid",
        gridTemplateColumns: "max-content max-content minmax(0, 1fr)",
        alignItems: "stretch",
        padding: "16px",
        gap: "16px",
        boxSizing: "border-box",
        overflow: "auto",
      }}
    >
      <div
        style={{
          width: "max-content",
          maxWidth: "100%",
          alignSelf: "stretch",
          display: "flex",
          flexDirection: "column",
          gap: "16px",
          minHeight: 0,
          boxSizing: "border-box",
        }}
      >
        <button
          type="button"
          onClick={() => {
            setEmailNavScope(EMAIL_NAV_GENERAL);
            setGlobalEmailSection("colours");
          }}
          style={{
            flex: 1,
            minHeight: 0,
            width: "100%",
            backgroundColor: "#E5E5E7",
            border: `1px solid ${UI.outline}`,
            borderRadius: "10px",
            padding: "14px 16px",
            color: MONUMENT,
            boxSizing: "border-box",
            display: "flex",
            flexDirection: "column",
            alignItems: "stretch",
            cursor: "pointer",
            outline: emailNavScope === EMAIL_NAV_GENERAL ? `2px solid ${UI.outline}` : "none",
            boxShadow: emailNavScope === EMAIL_NAV_GENERAL ? "0 2px 4px rgba(50,50,51,.04)" : "none",
            textAlign: "left",
            whiteSpace: "nowrap",
          }}
        >
          <h3
            style={{
              margin: 0,
              fontSize: "1rem",
              fontWeight: 700,
              color: emailNavScope === EMAIL_NAV_GENERAL ? MONUMENT : UI.textSecondary,
              whiteSpace: "nowrap",
            }}
          >
            General
          </h3>
        </button>
        <button
          type="button"
          onClick={() => {
            setEmailNavScope("stream");
            setActiveSection("drawings");
            setSelectedStream((prev) =>
              streamOptions.includes(prev) ? prev : streamOptions[0] || prev
            );
          }}
          style={{
            flex: 1,
            minHeight: 0,
            width: "100%",
            backgroundColor: "#E5E5E7",
            border: `1px solid ${UI.outline}`,
            borderRadius: "10px",
            padding: "14px 16px",
            color: MONUMENT,
            boxSizing: "border-box",
            display: "flex",
            flexDirection: "column",
            alignItems: "stretch",
            cursor: "pointer",
            outline: emailNavScope === "stream" ? `2px solid ${UI.outline}` : "none",
            boxShadow: emailNavScope === "stream" ? "0 2px 4px rgba(50,50,51,.04)" : "none",
            textAlign: "left",
            whiteSpace: "nowrap",
          }}
        >
          <h3
            style={{
              margin: 0,
              fontSize: "1rem",
              fontWeight: 700,
              color: emailNavScope === "stream" ? MONUMENT : UI.textSecondary,
              whiteSpace: "nowrap",
            }}
          >
            By Stream
          </h3>
        </button>
      </div>

      <div
        style={{
          width: "max-content",
          maxWidth: "100%",
          alignSelf: "stretch",
          backgroundColor: "#E5E5E7",
          border: `1px solid ${UI.outline}`,
          borderRadius: "10px",
          padding: "14px 12px",
          color: MONUMENT,
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          gap: "8px",
        }}
      >
        <div
          aria-hidden
          style={{
            height: 0,
            overflow: "hidden",
            visibility: "hidden",
            pointerEvents: "none",
            display: "flex",
            flexDirection: "column",
            alignItems: "flex-start",
          }}
        >
          <div style={{ margin: "0 0 4px 0", fontSize: "0.92rem", fontWeight: 700, whiteSpace: "nowrap" }}>
            Sections
          </div>
          <div style={{ margin: "0 0 4px 0", fontSize: "0.92rem", fontWeight: 700, whiteSpace: "nowrap" }}>
            Streams
          </div>
          {GLOBAL_EMAIL_SECTIONS.map((section) => (
            <div
              key={`nav-size-${section.key}`}
              style={{
                padding: "10px 8px",
                fontSize: "0.92rem",
                fontWeight: 500,
                letterSpacing: "0.2px",
                whiteSpace: "nowrap",
              }}
            >
              {section.label} ▾
            </div>
          ))}
          {streamDisplayList.map(({ label }) => (
            <div
              key={`nav-size-stream-${label}`}
              style={{
                padding: "10px 8px",
                fontSize: "0.92rem",
                fontWeight: 500,
                letterSpacing: "0.2px",
                whiteSpace: "nowrap",
              }}
            >
              {label}
            </div>
          ))}
        </div>
        {emailNavScope === EMAIL_NAV_GENERAL ? (
          <>
            <h4 style={{ margin: "0 0 4px 0", fontSize: "0.92rem", fontWeight: 700, whiteSpace: "nowrap" }}>Sections</h4>
            {GLOBAL_EMAIL_SECTIONS.map((section) => {
              const isOpen = globalEmailSection === section.key;
              return (
                <button
                  key={section.key}
                  type="button"
                  onClick={() =>
                    setGlobalEmailSection((prev) => (prev === section.key ? null : section.key))
                  }
                  style={{
                    width: "100%",
                    background: isOpen ? WHITE : "transparent",
                    color: isOpen ? MONUMENT : UI.textSecondary,
                    border: "none",
                    borderRadius: "10px",
                    padding: "10px 8px",
                    fontSize: "0.92rem",
                    fontWeight: 500,
                    textAlign: "left",
                    letterSpacing: "0.2px",
                    cursor: "pointer",
                    outline: isOpen ? `1px solid ${UI.outline}` : "none",
                    whiteSpace: "nowrap",
                  }}
                >
                  {section.label} {isOpen ? "▾" : "▸"}
                </button>
              );
            })}
          </>
        ) : (
          <>
            <h4 style={{ margin: "0 0 4px 0", fontSize: "0.92rem", fontWeight: 700, whiteSpace: "nowrap" }}>Streams</h4>
            {streamDisplayList.map(({ label, keys }) => {
              const isSelected = keys.includes(selectedStream);
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => {
                    setSelectedStream(isSelected ? selectedStream : keys[0]);
                    setActiveSection("drawings");
                  }}
                  style={{
                    width: "100%",
                    background: isSelected ? WHITE : "transparent",
                    color: isSelected ? MONUMENT : UI.textSecondary,
                    border: "none",
                    borderRadius: "10px",
                    padding: "10px 8px",
                    fontSize: "0.92rem",
                    fontWeight: 500,
                    textAlign: "left",
                    letterSpacing: "0.2px",
                    cursor: "pointer",
                    outline: isSelected ? `1px solid ${UI.outline}` : "none",
                    whiteSpace: "nowrap",
                  }}
                >
                  {label}
                </button>
              );
            })}
          </>
        )}
      </div>

      <div
        style={{
          alignSelf: "stretch",
          backgroundColor: "#E5E5E7",
          border: `1px solid ${UI.outline}`,
          borderRadius: "10px",
          padding: "16px",
          color: MONUMENT,
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          minHeight: 0,
          minWidth: 0,
        }}
      >
        <h3 style={{ margin: "0 0 12px 0", fontSize: "1.05rem", fontWeight: 700 }}>
          {emailNavScope === EMAIL_NAV_GENERAL ? "General" : selectedStreamLabel}
        </h3>

        {loading ? (
          <div style={{ fontSize: "0.95rem", color: UI.textMuted }}>Loading stream settings…</div>
        ) : emailNavScope === EMAIL_NAV_GENERAL ? (
          !globalEmailSection ? (
            <div style={{ fontSize: "0.95rem", color: UI.textMuted }}>Select a section in column 2.</div>
          ) : globalEmailSection === "colours" ? (
            <div style={{ flex: 1, minHeight: 0, minWidth: 0, display: "flex", flexDirection: "column" }}>
              <div style={{ ...columnPanelStyle, minHeight: "100%" }}>
                <h4 style={{ ...columnTitleStyle, marginBottom: "10px" }}>Colours</h4>
                <p style={{ margin: 0, fontSize: "0.88rem", color: UI.textMuted, lineHeight: 1.45 }}>
                  Colour email options will go here.
                </p>
              </div>
            </div>
          ) : globalEmailSection === "drawings" ? (
            <div style={{ flex: 1, minHeight: 0, minWidth: 0, display: "flex", flexDirection: "column" }}>
              <div style={{ ...columnPanelStyle, minHeight: "100%" }}>
                <h4 style={{ ...columnTitleStyle, marginBottom: "10px" }}>Drawings</h4>
                <p style={{ margin: "0 0 12px", fontSize: "0.86rem", color: UI.textMuted, lineHeight: 1.45 }}>
                  Shared by all streams. VIC vs QLD follows the project&apos;s state. Send Drawings to Client stays
                  under each stream.
                </p>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "12px" }}>
                  {[
                    { title: "VIC", region: "vic" },
                    { title: "QLD", region: "qld" },
                  ].map(({ title, region }) => {
                    const columnKey = region;
                    const K = GENERAL_DRAWINGS_UPLOAD_FIELDS;
                    return (
                      <div key={title} style={{ ...columnPanelStyle, minHeight: 0 }}>
                        <h5 style={{ margin: "0 0 8px 0", fontSize: "0.9rem", fontWeight: 700, color: MONUMENT }}>{title}</h5>
                        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                          {GENERAL_DRAWINGS_SECTIONS.map((section) => {
                            const sectionExpanded = !!generalDrawingsSectionOpen[columnKey]?.[section.id];
                            const data = generalDrawingsBranchFor(section.rootKey, region);
                            return (
                              <div
                                key={section.id}
                                style={{
                                  display: "flex",
                                  flexDirection: "column",
                                  gap: sectionExpanded ? "10px" : "0",
                                  ...NEW_PROJECT_SECTION_BLUE,
                                }}
                              >
                                <div
                                  style={{
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "space-between",
                                    gap: "8px",
                                    padding: "2px 0 8px 0",
                                    borderBottom: sectionExpanded ? "1px solid #4d93d955" : "none",
                                  }}
                                >
                                  <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => {
                                      setGeneralDrawingsSectionOpen((prev) => {
                                        const currentlyOpen = !!prev[columnKey]?.[section.id];
                                        const nextColumnState = {};
                                        for (const s of GENERAL_DRAWINGS_SECTIONS) {
                                          nextColumnState[s.id] = false;
                                        }
                                        if (!currentlyOpen) {
                                          nextColumnState[section.id] = true;
                                        }
                                        return {
                                          ...prev,
                                          [columnKey]: nextColumnState,
                                        };
                                      });
                                    }}
                                    style={{
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "space-between",
                                      gap: "8px",
                                      flex: 1,
                                      minWidth: 0,
                                      margin: 0,
                                      padding: 0,
                                      border: "none",
                                      background: "transparent",
                                      cursor: saving ? "wait" : "pointer",
                                      textAlign: "left",
                                      fontFamily: "inherit",
                                    }}
                                  >
                                    <span
                                      style={{
                                        fontSize: "0.82rem",
                                        fontWeight: 700,
                                        color: "var(--sgf-text-primary)",
                                        letterSpacing: "0.02em",
                                      }}
                                    >
                                      {section.title}
                                    </span>
                                    <span aria-hidden style={{ fontSize: "0.75rem", color: "var(--sgf-text-primary)", flexShrink: 0 }}>
                                      {sectionExpanded ? "▾" : "▸"}
                                    </span>
                                  </button>
                                </div>
                                {sectionExpanded && section.kind === "upload" ? (
                                  <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                                    <div style={DRAWINGS_UPLOAD_FROM_GROUP}>
                                      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                                        <span style={{ fontSize: "0.78rem", fontWeight: 600, color: `${MONUMENT}b3` }}>
                                          {K.label} — From
                                        </span>
                                        <DrawingNotifySmtpSelect
                                          smtpOptions={smtpSlotEmails}
                                          value={data[K.from] || ""}
                                          disabled={saving}
                                          onValueChange={(next) =>
                                            updateGeneralDrawingsSectionField(section.rootKey, region, K.from, next)
                                          }
                                          onCommit={flushPersistGeneralDrawings}
                                        />
                                      </div>
                                    </div>
                                    <div style={DRAWINGS_UPLOAD_DESIGN_GROUP}>
                                      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                                        <span style={{ fontSize: "0.78rem", fontWeight: 600, color: `${MONUMENT}b3` }}>
                                          [DESIGN PHASE] - 1
                                        </span>
                                        <DrawingNotifySmtpSelect
                                          smtpOptions={smtpSlotEmails}
                                          value={data[K.toDesign] || ""}
                                          disabled={saving}
                                          onValueChange={(next) =>
                                            updateGeneralDrawingsSectionField(section.rootKey, region, K.toDesign, next)
                                          }
                                          onCommit={flushPersistGeneralDrawings}
                                        />
                                      </div>
                                      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                                        <span style={{ fontSize: "0.78rem", fontWeight: 600, color: `${MONUMENT}b3` }}>
                                          [DESIGN PHASE] - 2
                                        </span>
                                        <DrawingNotifySmtpSelect
                                          smtpOptions={smtpSlotEmails}
                                          value={data[K.toDesign2] || ""}
                                          disabled={saving}
                                          onValueChange={(next) =>
                                            updateGeneralDrawingsSectionField(section.rootKey, region, K.toDesign2, next)
                                          }
                                          onCommit={flushPersistGeneralDrawings}
                                        />
                                      </div>
                                    </div>
                                    <div style={DRAWINGS_UPLOAD_PERMIT_GROUP}>
                                      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                                        <span style={{ fontSize: "0.78rem", fontWeight: 600, color: `${MONUMENT}b3` }}>
                                          [PERMIT PHASE] - 1
                                        </span>
                                        <DrawingNotifySmtpSelect
                                          smtpOptions={smtpSlotEmails}
                                          value={data[K.toCrm] || ""}
                                          disabled={saving}
                                          onValueChange={(next) =>
                                            updateGeneralDrawingsSectionField(section.rootKey, region, K.toCrm, next)
                                          }
                                          onCommit={flushPersistGeneralDrawings}
                                        />
                                      </div>
                                      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                                        <span style={{ fontSize: "0.78rem", fontWeight: 600, color: `${MONUMENT}b3` }}>
                                          [PERMIT PHASE] - 2
                                        </span>
                                        <DrawingNotifySmtpSelect
                                          smtpOptions={smtpSlotEmails}
                                          value={data[K.toCrm2] || ""}
                                          disabled={saving}
                                          onValueChange={(next) =>
                                            updateGeneralDrawingsSectionField(section.rootKey, region, K.toCrm2, next)
                                          }
                                          onCommit={flushPersistGeneralDrawings}
                                        />
                                      </div>
                                    </div>
                                    <div style={DRAWINGS_UPLOAD_CONSTRUCTION_GROUP}>
                                      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                                        <span style={{ fontSize: "0.78rem", fontWeight: 600, color: `${MONUMENT}b3` }}>
                                          [READY TO BUILD / CONSTRUCTION] - 1
                                        </span>
                                        <DrawingNotifySmtpSelect
                                          smtpOptions={smtpSlotEmails}
                                          value={data[K.toConstruction] || ""}
                                          disabled={saving}
                                          onValueChange={(next) =>
                                            updateGeneralDrawingsSectionField(
                                              section.rootKey,
                                              region,
                                              K.toConstruction,
                                              next
                                            )
                                          }
                                          onCommit={flushPersistGeneralDrawings}
                                        />
                                      </div>
                                      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                                        <span style={{ fontSize: "0.78rem", fontWeight: 600, color: `${MONUMENT}b3` }}>
                                          [READY TO BUILD / CONSTRUCTION] - 2
                                        </span>
                                        <DrawingNotifySmtpSelect
                                          smtpOptions={smtpSlotEmails}
                                          value={data[K.toConstruction2] || ""}
                                          disabled={saving}
                                          onValueChange={(next) =>
                                            updateGeneralDrawingsSectionField(
                                              section.rootKey,
                                              region,
                                              K.toConstruction2,
                                              next
                                            )
                                          }
                                          onCommit={flushPersistGeneralDrawings}
                                        />
                                      </div>
                                      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                                        <span style={{ fontSize: "0.78rem", fontWeight: 600, color: `${MONUMENT}b3` }}>
                                          [READY TO BUILD / CONSTRUCTION] - 3
                                        </span>
                                        <DrawingNotifySmtpSelect
                                          smtpOptions={smtpSlotEmails}
                                          value={data[K.toConstruction3] || ""}
                                          disabled={saving}
                                          onValueChange={(next) =>
                                            updateGeneralDrawingsSectionField(
                                              section.rootKey,
                                              region,
                                              K.toConstruction3,
                                              next
                                            )
                                          }
                                          onCommit={flushPersistGeneralDrawings}
                                        />
                                      </div>
                                      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                                        <span style={{ fontSize: "0.78rem", fontWeight: 600, color: `${MONUMENT}b3` }}>
                                          [READY TO BUILD / CONSTRUCTION] - 4
                                        </span>
                                        <DrawingNotifySmtpSelect
                                          smtpOptions={smtpSlotEmails}
                                          value={data[K.toConstruction4] || ""}
                                          disabled={saving}
                                          onValueChange={(next) =>
                                            updateGeneralDrawingsSectionField(
                                              section.rootKey,
                                              region,
                                              K.toConstruction4,
                                              next
                                            )
                                          }
                                          onCommit={flushPersistGeneralDrawings}
                                        />
                                      </div>
                                    </div>
                                  </div>
                                ) : null}
                                {sectionExpanded && (section.kind === "fromTo" || section.kind === "fromToExtra") ? (
                                  <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                                    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                                      <span style={{ fontSize: "0.78rem", fontWeight: 600, color: `${MONUMENT}b3` }}>
                                        {section.title} — From
                                      </span>
                                      <DrawingNotifySmtpSelect
                                        smtpOptions={smtpSlotEmails}
                                        value={data.fromEmail || ""}
                                        disabled={saving}
                                        onValueChange={(next) =>
                                          updateGeneralDrawingsSectionField(section.rootKey, region, "fromEmail", next)
                                        }
                                        onCommit={flushPersistGeneralDrawings}
                                      />
                                    </div>
                                    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                                      <span style={{ fontSize: "0.78rem", fontWeight: 600, color: `${MONUMENT}b3` }}>
                                        {section.title} — To
                                      </span>
                                      <DrawingNotifySmtpSelect
                                        smtpOptions={smtpSlotEmails}
                                        value={data.toEmail || ""}
                                        disabled={saving}
                                        onValueChange={(next) =>
                                          updateGeneralDrawingsSectionField(section.rootKey, region, "toEmail", next)
                                        }
                                        onCommit={flushPersistGeneralDrawings}
                                      />
                                    </div>
                                    {section.kind === "fromToExtra" ? (
                                      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                                        <span style={{ fontSize: "0.78rem", fontWeight: 600, color: `${MONUMENT}b3` }}>
                                          {section.title} — To (additional)
                                        </span>
                                        <DrawingNotifySmtpSelect
                                          smtpOptions={smtpSlotEmails}
                                          value={data.toEmail2 || ""}
                                          disabled={saving}
                                          onValueChange={(next) =>
                                            updateGeneralDrawingsSectionField(section.rootKey, region, "toEmail2", next)
                                          }
                                          onCommit={flushPersistGeneralDrawings}
                                        />
                                      </div>
                                    ) : null}
                                  </div>
                                ) : null}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : globalEmailSection === "hotList" ? (
            <div style={{ flex: 1, minHeight: 0, minWidth: 0, display: "flex", flexDirection: "column" }}>
              <div style={{ ...columnPanelStyle, minHeight: "100%" }}>
                <h4 style={{ ...columnTitleStyle, marginBottom: "10px" }}>Hot List</h4>
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: hotListSoldSectionOpen ? "10px" : "0",
                    ...NEW_PROJECT_SECTION_BLUE,
                  }}
                >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "8px",
                    padding: "2px 0 8px 0",
                    borderBottom: hotListSoldSectionOpen ? "1px solid #4d93d955" : "none",
                  }}
                >
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setHotListSoldSectionOpen((o) => !o)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "8px",
                      flex: 1,
                      minWidth: 0,
                      margin: 0,
                      padding: 0,
                      border: "none",
                      background: "transparent",
                      cursor: saving ? "wait" : "pointer",
                      textAlign: "left",
                      fontFamily: "inherit",
                    }}
                  >
                    <span
                      style={{
                        fontSize: "0.82rem",
                        fontWeight: 700,
                        color: "var(--sgf-text-primary)",
                        letterSpacing: "0.02em",
                      }}
                    >
                      Sold email
                    </span>
                    <span aria-hidden style={{ fontSize: "0.75rem", color: "var(--sgf-text-primary)", flexShrink: 0 }}>
                      {hotListSoldSectionOpen ? "▾" : "▸"}
                    </span>
                  </button>
                </div>
                {hotListSoldSectionOpen ? (
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                      gap: "12px",
                    }}
                  >
                    <div style={{ ...columnPanelStyle, minHeight: 0, margin: 0 }}>
                      <h5 style={{ margin: "0 0 10px 0", fontSize: "0.9rem", fontWeight: 700, color: MONUMENT }}>VIC</h5>
                      <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                        <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                          <span style={{ fontSize: "0.78rem", fontWeight: 600, color: `${MONUMENT}b3` }}>From</span>
                          <DrawingNotifySmtpSelect
                            smtpOptions={smtpSlotEmails}
                            value={emailGeneral.hotList?.soldFromEmail || ""}
                            disabled={saving}
                            onValueChange={(next) => updateHotListSoldField("soldFromEmail", next)}
                            onCommit={flushPersistHotListEmail}
                          />
                        </div>
                        <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                          <span style={{ fontSize: "0.78rem", fontWeight: 600, color: `${MONUMENT}b3` }}>To</span>
                          <DrawingNotifySmtpSelect
                            smtpOptions={smtpSlotEmails}
                            value={emailGeneral.hotList?.soldToEmail || ""}
                            disabled={saving}
                            onValueChange={(next) => updateHotListSoldField("soldToEmail", next)}
                            onCommit={flushPersistHotListEmail}
                          />
                        </div>
                      </div>
                    </div>
                    <div style={{ ...columnPanelStyle, minHeight: 0, margin: 0 }}>
                      <h5 style={{ margin: "0 0 10px 0", fontSize: "0.9rem", fontWeight: 700, color: MONUMENT }}>QLD</h5>
                      <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                        <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                          <span style={{ fontSize: "0.78rem", fontWeight: 600, color: `${MONUMENT}b3` }}>From</span>
                          <DrawingNotifySmtpSelect
                            smtpOptions={smtpSlotEmails}
                            value={emailGeneral.hotList?.qldSoldFromEmail || ""}
                            disabled={saving}
                            onValueChange={(next) => updateHotListSoldField("qldSoldFromEmail", next)}
                            onCommit={flushPersistHotListEmail}
                          />
                        </div>
                        <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                          <span style={{ fontSize: "0.78rem", fontWeight: 600, color: `${MONUMENT}b3` }}>To</span>
                          <DrawingNotifySmtpSelect
                            smtpOptions={smtpSlotEmails}
                            value={emailGeneral.hotList?.qldSoldToEmail || ""}
                            disabled={saving}
                            onValueChange={(next) => updateHotListSoldField("qldSoldToEmail", next)}
                            onCommit={flushPersistHotListEmail}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                ) : null}
                </div>
              </div>
            </div>
          ) : globalEmailSection === "depositBalance" ? (
            <div style={{ flex: 1, minHeight: 0, minWidth: 0, display: "flex", flexDirection: "column" }}>
              <div style={{ ...columnPanelStyle, minHeight: "100%" }}>
                <h4 style={{ ...columnTitleStyle, marginBottom: "10px" }}>Deposit Balance</h4>
                <p style={{ margin: "0 0 12px", fontSize: "0.86rem", color: UI.textMuted, lineHeight: 1.45 }}>
                  VIC vs QLD follows the project&apos;s state when sending deposit balance emails. Client emails go to
                  the active contacts ticked in Client Info (no To field here).
                </p>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "12px" }}>
                  {[
                    { title: "VIC", region: "vic", data: vicGenDb },
                    { title: "QLD", region: "qld", data: qldGenDb },
                  ].map(({ title, region, data }) => {
                    const columnKey = region;
                    return (
                      <div key={title} style={{ ...columnPanelStyle, minHeight: 0 }}>
                        <h5 style={{ margin: "0 0 8px 0", fontSize: "0.9rem", fontWeight: 700, color: MONUMENT }}>{title}</h5>
                        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                          {DEPOSIT_BALANCE_SECTIONS.map((section) => {
                            const sectionExpanded = !!depositBalanceSectionOpen[columnKey]?.[section.title];
                            return (
                              <div
                                key={section.title}
                                style={{
                                  display: "flex",
                                  flexDirection: "column",
                                  gap: sectionExpanded ? "10px" : "0",
                                  ...NEW_PROJECT_SECTION_BLUE,
                                }}
                              >
                                <div
                                  style={{
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "space-between",
                                    gap: "8px",
                                    padding: "2px 0 8px 0",
                                    borderBottom: sectionExpanded ? "1px solid #4d93d955" : "none",
                                  }}
                                >
                                  <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => {
                                      setDepositBalanceSectionOpen((prev) => {
                                        const currentlyOpen = !!prev[columnKey]?.[section.title];
                                        const nextColumnState = {};
                                        for (const s of DEPOSIT_BALANCE_SECTIONS) {
                                          nextColumnState[s.title] = false;
                                        }
                                        if (!currentlyOpen) {
                                          nextColumnState[section.title] = true;
                                        }
                                        return {
                                          ...prev,
                                          [columnKey]: nextColumnState,
                                        };
                                      });
                                    }}
                                    style={{
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "space-between",
                                      gap: "8px",
                                      flex: 1,
                                      minWidth: 0,
                                      margin: 0,
                                      padding: 0,
                                      border: "none",
                                      background: "transparent",
                                      cursor: saving ? "wait" : "pointer",
                                      textAlign: "left",
                                      fontFamily: "inherit",
                                    }}
                                  >
                                    <span
                                      style={{
                                        fontSize: "0.82rem",
                                        fontWeight: 700,
                                        color: "var(--sgf-text-primary)",
                                        letterSpacing: "0.02em",
                                      }}
                                    >
                                      {section.title}
                                    </span>
                                    <span aria-hidden style={{ fontSize: "0.75rem", color: "var(--sgf-text-primary)", flexShrink: 0 }}>
                                      {sectionExpanded ? "▾" : "▸"}
                                    </span>
                                  </button>
                                </div>
                                {sectionExpanded ? (
                                  <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                                    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                                      <span style={{ fontSize: "0.78rem", fontWeight: 600, color: `${MONUMENT}b3` }}>From</span>
                                      <DrawingNotifySmtpSelect
                                        smtpOptions={smtpSlotEmails}
                                        value={data[section.fromKey] || ""}
                                        disabled={saving}
                                        onValueChange={(next) =>
                                          updateDepositBalanceField(region, section.fromKey, next)
                                        }
                                        onCommit={flushPersistDepositBalanceEmail}
                                      />
                                    </div>
                                    {section.toKey ? (
                                      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                                        <span style={{ fontSize: "0.78rem", fontWeight: 600, color: `${MONUMENT}b3` }}>To</span>
                                        <DrawingNotifySmtpSelect
                                          smtpOptions={smtpSlotEmails}
                                          value={data[section.toKey] || ""}
                                          disabled={saving}
                                          onValueChange={(next) =>
                                            updateDepositBalanceField(region, section.toKey, next)
                                          }
                                          onCommit={flushPersistDepositBalanceEmail}
                                        />
                                      </div>
                                    ) : null}
                                  </div>
                                ) : null}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : globalEmailSection === "windows" ? (
            <div style={{ flex: 1, minHeight: 0, minWidth: 0, display: "flex", flexDirection: "column" }}>
              <div style={{ ...columnPanelStyle, minHeight: "100%" }}>
                <h4 style={{ ...columnTitleStyle, marginBottom: "10px" }}>Windows</h4>
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: windowsOrderingSectionOpen ? "10px" : "0",
                    ...NEW_PROJECT_SECTION_BLUE,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "8px",
                      padding: "2px 0 8px 0",
                      borderBottom: windowsOrderingSectionOpen ? "1px solid #4d93d955" : "none",
                    }}
                  >
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setWindowsOrderingSectionOpen((o) => !o)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "8px",
                        flex: 1,
                        minWidth: 0,
                        margin: 0,
                        padding: 0,
                        border: "none",
                        background: "transparent",
                        cursor: saving ? "wait" : "pointer",
                        textAlign: "left",
                        fontFamily: "inherit",
                      }}
                    >
                      <span
                        style={{
                          fontSize: "0.82rem",
                          fontWeight: 700,
                          color: "var(--sgf-text-primary)",
                          letterSpacing: "0.02em",
                        }}
                      >
                        Ordering Windows
                      </span>
                      <span aria-hidden style={{ fontSize: "0.75rem", color: "var(--sgf-text-primary)", flexShrink: 0 }}>
                        {windowsOrderingSectionOpen ? "▾" : "▸"}
                      </span>
                    </button>
                  </div>
                  {windowsOrderingSectionOpen ? (
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                        gap: "12px",
                      }}
                    >
                      <div style={{ ...columnPanelStyle, minHeight: 0, margin: 0 }}>
                        <h5 style={{ margin: "0 0 10px 0", fontSize: "0.9rem", fontWeight: 700, color: MONUMENT }}>VIC</h5>
                        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                            <span style={{ fontSize: "0.78rem", fontWeight: 600, color: `${MONUMENT}b3` }}>From</span>
                            <DrawingNotifySmtpSelect
                              smtpOptions={smtpSlotEmails}
                              value={emailGeneral.windows?.vicFromEmail || ""}
                              disabled={saving}
                              onValueChange={(next) => updateWindowsField("vicFromEmail", next)}
                              onCommit={flushPersistWindowsEmail}
                            />
                          </div>
                          {[1, 2, 3].map((n) => (
                            <div key={`vic-to-${n}`} style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                              <span style={{ fontSize: "0.78rem", fontWeight: 600, color: `${MONUMENT}b3` }}>{`To ${n}`}</span>
                              <input
                                type="text"
                                autoComplete="off"
                                disabled={saving}
                                value={emailGeneral.windows?.[`vicToEmail${n}`] || ""}
                                onChange={(e) => updateWindowsField(`vicToEmail${n}`, e.target.value)}
                                onBlur={flushPersistWindowsEmail}
                                placeholder="name@example.com"
                                style={inputStyle}
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                      <div style={{ ...columnPanelStyle, minHeight: 0, margin: 0 }}>
                        <h5 style={{ margin: "0 0 10px 0", fontSize: "0.9rem", fontWeight: 700, color: MONUMENT }}>QLD</h5>
                        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                            <span style={{ fontSize: "0.78rem", fontWeight: 600, color: `${MONUMENT}b3` }}>From</span>
                            <DrawingNotifySmtpSelect
                              smtpOptions={smtpSlotEmails}
                              value={emailGeneral.windows?.qldFromEmail || ""}
                              disabled={saving}
                              onValueChange={(next) => updateWindowsField("qldFromEmail", next)}
                              onCommit={flushPersistWindowsEmail}
                            />
                          </div>
                          {[1, 2, 3].map((n) => (
                            <div key={`qld-to-${n}`} style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                              <span style={{ fontSize: "0.78rem", fontWeight: 600, color: `${MONUMENT}b3` }}>{`To ${n}`}</span>
                              <input
                                type="text"
                                autoComplete="off"
                                disabled={saving}
                                value={emailGeneral.windows?.[`qldToEmail${n}`] || ""}
                                onChange={(e) => updateWindowsField(`qldToEmail${n}`, e.target.value)}
                                onBlur={flushPersistWindowsEmail}
                                placeholder="name@example.com"
                                style={inputStyle}
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          ) : globalEmailSection === "newProject" ? (
            <div style={{ flex: 1, minHeight: 0, minWidth: 0, display: "flex", flexDirection: "column" }}>
              <div style={{ ...columnPanelStyle, minHeight: "100%" }}>
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "10px",
                    paddingBottom: "6px",
                    borderBottom: `1px solid ${MONUMENT}22`,
                    marginBottom: "10px",
                  }}
                >
                  <h4 style={{ ...columnTitleStyle, margin: 0, paddingBottom: 0, borderBottom: "none", flex: "1 1 140px" }}>
                    New Project
                  </h4>
                </div>
                <p style={{ margin: "0 0 12px", fontSize: "0.86rem", color: UI.textMuted, lineHeight: 1.45 }}>
                  One set of addresses for all streams. VIC vs QLD follows the project&apos;s state when sending.
                  Email to Client uses two To dropdowns (both recipients are included) and one From. Email to Team uses one
                  From and the existing Team Email — To list. New-job client templates follow state and deposit type.
                </p>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "12px" }}>
                  {[
                    { title: "VIC", region: "vic", data: vicGenNp },
                    { title: "QLD", region: "qld", data: qldGenNp },
                  ].map(({ title, region, data }) => {
                    const columnKey = region;
                    return (
                      <div key={title} style={{ ...columnPanelStyle, minHeight: 0 }}>
                        <h5 style={{ margin: "0 0 8px 0", fontSize: "0.9rem", fontWeight: 700, color: MONUMENT }}>{title}</h5>
                        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                          {NEW_PROJECT_SECTIONS.map((section) => {
                            const sectionExpanded = !!newProjectSectionOpen[columnKey]?.[section.title];
                            return (
                              <div
                                key={section.title}
                                style={{
                                  display: "flex",
                                  flexDirection: "column",
                                  gap: sectionExpanded ? "10px" : "0",
                                  ...NEW_PROJECT_SECTION_BLUE,
                                }}
                              >
                                <div
                                  style={{
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "space-between",
                                    gap: "8px",
                                    padding: "2px 0 8px 0",
                                    borderBottom: sectionExpanded ? "1px solid #4d93d955" : "none",
                                  }}
                                >
                                  <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => {
                                      setNewProjectSectionOpen((prev) => {
                                        const currentlyOpen = !!prev[columnKey]?.[section.title];
                                        const nextColumnState = {};
                                        for (const s of NEW_PROJECT_SECTIONS) {
                                          nextColumnState[s.title] = false;
                                        }
                                        if (!currentlyOpen) {
                                          nextColumnState[section.title] = true;
                                        }
                                        return {
                                          ...prev,
                                          [columnKey]: nextColumnState,
                                        };
                                      });
                                    }}
                                    style={{
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "space-between",
                                      gap: "8px",
                                      flex: 1,
                                      minWidth: 0,
                                      margin: 0,
                                      padding: 0,
                                      border: "none",
                                      background: "transparent",
                                      cursor: saving ? "wait" : "pointer",
                                      textAlign: "left",
                                      fontFamily: "inherit",
                                    }}
                                  >
                                    <span
                                      style={{
                                        fontSize: "0.82rem",
                                        fontWeight: 700,
                                        color: "var(--sgf-text-primary)",
                                        letterSpacing: "0.02em",
                                      }}
                                    >
                                      {section.title}
                                    </span>
                                    <span aria-hidden style={{ fontSize: "0.75rem", color: "var(--sgf-text-primary)", flexShrink: 0 }}>
                                      {sectionExpanded ? "▾" : "▸"}
                                    </span>
                                  </button>
                                </div>
                                {sectionExpanded ? (
                                  <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                                    {section.title === "Email to Client" || section.title === "Email to Team" ? (
                                      <>
                                        {section.fields.map(({ key, label, selectKind = "smtp" }) => (
                                          <div key={key} style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                                            <span
                                              style={{ fontSize: "0.78rem", fontWeight: 600, color: `${MONUMENT}b3` }}
                                            >
                                              {label}
                                            </span>
                                            {selectKind === "client1ContactTo" ? (
                                              <NewProjectClientEmailToSelect
                                                value={data[key] || ""}
                                                disabled={saving}
                                                onValueChange={(next) =>
                                                  updateGeneralNewProjectField(region, key, next)
                                                }
                                                onCommit={flushPersistGeneralNewProject}
                                              />
                                            ) : selectKind === "teamEmailToList" ? (
                                              <NewProjectTeamEmailToListEditor
                                                emails={data.teamEmailTo}
                                                disabled={saving}
                                                onListChange={(next) =>
                                                  updateGeneralNewProjectField(region, "teamEmailTo", next)
                                                }
                                                onCommit={flushPersistGeneralNewProject}
                                              />
                                            ) : (
                                              <DrawingNotifySmtpSelect
                                                smtpOptions={smtpSlotEmails}
                                                value={data[key] || ""}
                                                disabled={saving}
                                                onValueChange={(next) =>
                                                  updateGeneralNewProjectField(region, key, next)
                                                }
                                                onCommit={flushPersistGeneralNewProject}
                                              />
                                            )}
                                          </div>
                                        ))}
                                      </>
                                    ) : (
                                      section.fields.map(({ key, label, selectKind = "smtp" }) => (
                                        <div key={key} style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                                          <span
                                            style={{ fontSize: "0.78rem", fontWeight: 600, color: `${MONUMENT}b3` }}
                                          >
                                            {label}
                                          </span>
                                          {selectKind === "client1ContactTo" ? (
                                            <NewProjectClientEmailToSelect
                                              value={data[key] || ""}
                                              disabled={saving}
                                              onValueChange={(next) =>
                                                updateGeneralNewProjectField(region, key, next)
                                              }
                                              onCommit={flushPersistGeneralNewProject}
                                            />
                                          ) : selectKind === "teamEmailToList" ? (
                                            <NewProjectTeamEmailToListEditor
                                              emails={data.teamEmailTo}
                                              disabled={saving}
                                              onListChange={(next) =>
                                                updateGeneralNewProjectField(region, "teamEmailTo", next)
                                              }
                                              onCommit={flushPersistGeneralNewProject}
                                            />
                                          ) : (
                                            <DrawingNotifySmtpSelect
                                              smtpOptions={smtpSlotEmails}
                                              value={data[key] || ""}
                                              disabled={saving}
                                              onValueChange={(next) =>
                                                updateGeneralNewProjectField(region, key, next)
                                              }
                                              onCommit={flushPersistGeneralNewProject}
                                            />
                                          )}
                                        </div>
                                      ))
                                    )}
                                  </div>
                                ) : null}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : globalEmailSection === "cancelledProject" ? (
            <div style={{ flex: 1, minHeight: 0, minWidth: 0, display: "flex", flexDirection: "column" }}>
              <div style={{ ...columnPanelStyle, minHeight: "100%" }}>
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "10px",
                    paddingBottom: "6px",
                    borderBottom: `1px solid ${MONUMENT}22`,
                    marginBottom: "10px",
                  }}
                >
                  <h4 style={{ ...columnTitleStyle, margin: 0, paddingBottom: 0, borderBottom: "none", flex: "1 1 140px" }}>
                    Cancelled Project
                  </h4>
                </div>
                <p style={{ margin: "0 0 12px", fontSize: "0.86rem", color: UI.textMuted, lineHeight: 1.45 }}>
                  Used when a project status is set to Cancelled. VIC vs QLD follows the project&apos;s state. Email to
                  Team uses one From and an unlimited Team Email — To list.
                </p>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "12px" }}>
                  {[
                    { title: "VIC", region: "vic", data: vicGenCp },
                    { title: "QLD", region: "qld", data: qldGenCp },
                  ].map(({ title, region, data }) => {
                    const columnKey = region;
                    return (
                      <div key={title} style={{ ...columnPanelStyle, minHeight: 0 }}>
                        <h5 style={{ margin: "0 0 8px 0", fontSize: "0.9rem", fontWeight: 700, color: MONUMENT }}>
                          {title}
                        </h5>
                        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                          {CANCELLED_PROJECT_SECTIONS.map((section) => {
                            const sectionExpanded = !!cancelledProjectSectionOpen[columnKey]?.[section.title];
                            return (
                              <div
                                key={section.title}
                                style={{
                                  display: "flex",
                                  flexDirection: "column",
                                  gap: sectionExpanded ? "10px" : "0",
                                  ...NEW_PROJECT_SECTION_BLUE,
                                }}
                              >
                                <div
                                  style={{
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "space-between",
                                    gap: "8px",
                                    padding: "2px 0 8px 0",
                                    borderBottom: sectionExpanded ? "1px solid #4d93d955" : "none",
                                  }}
                                >
                                  <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => {
                                      setCancelledProjectSectionOpen((prev) => {
                                        const currentlyOpen = !!prev[columnKey]?.[section.title];
                                        const nextColumnState = {};
                                        for (const s of CANCELLED_PROJECT_SECTIONS) {
                                          nextColumnState[s.title] = false;
                                        }
                                        if (!currentlyOpen) {
                                          nextColumnState[section.title] = true;
                                        }
                                        return {
                                          ...prev,
                                          [columnKey]: nextColumnState,
                                        };
                                      });
                                    }}
                                    style={{
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "space-between",
                                      gap: "8px",
                                      flex: 1,
                                      minWidth: 0,
                                      margin: 0,
                                      padding: 0,
                                      border: "none",
                                      background: "transparent",
                                      cursor: saving ? "wait" : "pointer",
                                      textAlign: "left",
                                      fontFamily: "inherit",
                                    }}
                                  >
                                    <span
                                      style={{
                                        fontSize: "0.82rem",
                                        fontWeight: 700,
                                        color: "var(--sgf-text-primary)",
                                        letterSpacing: "0.02em",
                                      }}
                                    >
                                      {section.title}
                                    </span>
                                    <span
                                      aria-hidden
                                      style={{ fontSize: "0.75rem", color: "var(--sgf-text-primary)", flexShrink: 0 }}
                                    >
                                      {sectionExpanded ? "▾" : "▸"}
                                    </span>
                                  </button>
                                </div>
                                {sectionExpanded ? (
                                  <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                                    {section.fields.map(({ key, label, selectKind = "smtp" }) => (
                                      <div key={key} style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                                        <span
                                          style={{ fontSize: "0.78rem", fontWeight: 600, color: `${MONUMENT}b3` }}
                                        >
                                          {label}
                                        </span>
                                        {selectKind === "teamEmailToSmtpList" ? (
                                          <TeamEmailToSmtpListEditor
                                            emails={data.teamEmailTo}
                                            smtpOptions={smtpSlotEmails}
                                            disabled={saving}
                                            onListChange={(next) =>
                                              updateGeneralCancelledProjectField(region, "teamEmailTo", next)
                                            }
                                            onCommit={flushPersistGeneralCancelledProject}
                                          />
                                        ) : (
                                          <DrawingNotifySmtpSelect
                                            smtpOptions={smtpSlotEmails}
                                            value={data[key] || ""}
                                            disabled={saving}
                                            onValueChange={(next) =>
                                              updateGeneralCancelledProjectField(region, key, next)
                                            }
                                            onCommit={flushPersistGeneralCancelledProject}
                                          />
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                ) : null}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : globalEmailSection === "finalCertificates" ? (
            <div style={{ flex: 1, minHeight: 0, minWidth: 0, display: "flex", flexDirection: "column" }}>
              <div style={{ ...columnPanelStyle, minHeight: "100%" }}>
                <h4 style={{ ...columnTitleStyle, marginBottom: "10px" }}>Final Certificates</h4>
                <p style={{ margin: "0 0 12px", fontSize: "0.86rem", color: UI.textMuted, lineHeight: 1.45 }}>
                  Used when sending the Final Certificates handover email (PDF and ZIP). VIC vs QLD follows the
                  project&apos;s state. To can include active client contacts and one SMTP address. From is chosen from
                  the SMTP list.
                </p>
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: finalCertificatesSectionOpen ? "10px" : "0",
                    ...NEW_PROJECT_SECTION_BLUE,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "8px",
                      padding: "2px 0 8px 0",
                      borderBottom: finalCertificatesSectionOpen ? "1px solid #4d93d955" : "none",
                    }}
                  >
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setFinalCertificatesSectionOpen((o) => !o)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "8px",
                        flex: 1,
                        minWidth: 0,
                        margin: 0,
                        padding: 0,
                        border: "none",
                        background: "transparent",
                        cursor: saving ? "wait" : "pointer",
                        textAlign: "left",
                        fontFamily: "inherit",
                      }}
                    >
                      <span
                        style={{
                          fontSize: "0.82rem",
                          fontWeight: 700,
                          color: "var(--sgf-text-primary)",
                          letterSpacing: "0.02em",
                        }}
                      >
                        Handover email
                      </span>
                      <span aria-hidden style={{ fontSize: "0.75rem", color: "var(--sgf-text-primary)", flexShrink: 0 }}>
                        {finalCertificatesSectionOpen ? "▾" : "▸"}
                      </span>
                    </button>
                  </div>
                  {finalCertificatesSectionOpen ? (
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                        gap: "12px",
                      }}
                    >
                      {[
                        { title: "VIC", region: "vic" },
                        { title: "QLD", region: "qld" },
                      ].map(({ title, region }) => {
                        const branch = emailGeneral.finalCertificates?.[region] || {};
                        return (
                          <div key={region} style={{ ...columnPanelStyle, minHeight: 0, margin: 0 }}>
                            <h5 style={{ margin: "0 0 10px 0", fontSize: "0.9rem", fontWeight: 700, color: MONUMENT }}>
                              {title}
                            </h5>
                            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                              <div style={DRAWINGS_UPLOAD_DESIGN_GROUP}>
                                <span style={{ fontSize: "0.78rem", fontWeight: 600, color: `${MONUMENT}b3` }}>To</span>
                                <label
                                  style={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: "10px",
                                    fontSize: "0.9rem",
                                    fontWeight: 600,
                                    color: MONUMENT,
                                    cursor: saving ? "wait" : "pointer",
                                  }}
                                >
                                  <input
                                    type="checkbox"
                                    disabled={saving}
                                    checked={!!branch.includeClient}
                                    onChange={(e) => {
                                      updateFinalCertificatesField(region, "includeClient", e.target.checked);
                                      flushPersistFinalCertificatesEmail();
                                    }}
                                    style={{ width: "18px", height: "18px", cursor: saving ? "wait" : "pointer" }}
                                  />
                                  Client
                                </label>
                                <span style={{ fontSize: "0.78rem", color: UI.textMuted, lineHeight: 1.35 }}>
                                  When on, active Client Info emails are included as recipients.
                                </span>
                                <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                                  <span style={{ fontSize: "0.78rem", fontWeight: 600, color: `${MONUMENT}b3` }}>
                                    SMTP To
                                  </span>
                                  <DrawingNotifySmtpSelect
                                    smtpOptions={smtpSlotEmails}
                                    value={branch.toEmail || ""}
                                    disabled={saving}
                                    onValueChange={(next) => updateFinalCertificatesField(region, "toEmail", next)}
                                    onCommit={flushPersistFinalCertificatesEmail}
                                  />
                                </div>
                              </div>
                              <div style={DRAWINGS_UPLOAD_FROM_GROUP}>
                                <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                                  <span style={{ fontSize: "0.78rem", fontWeight: 600, color: `${MONUMENT}b3` }}>From</span>
                                  <DrawingNotifySmtpSelect
                                    smtpOptions={smtpSlotEmails}
                                    value={branch.fromEmail || ""}
                                    disabled={saving}
                                    onValueChange={(next) => updateFinalCertificatesField(region, "fromEmail", next)}
                                    onCommit={flushPersistFinalCertificatesEmail}
                                  />
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          ) : globalEmailSection === "dj" ? (
            <div style={{ flex: 1, minHeight: 0, minWidth: 0, display: "flex", flexDirection: "column" }}>
              <div style={{ ...columnPanelStyle, minHeight: "100%" }}>
                <h4 style={{ ...columnTitleStyle, marginBottom: "10px" }}>D&J</h4>
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: investorLeadSectionOpen ? "10px" : "0",
                    maxWidth: "420px",
                    ...NEW_PROJECT_SECTION_BLUE,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "8px",
                      padding: "2px 0 8px 0",
                      borderBottom: investorLeadSectionOpen ? "1px solid #4d93d955" : "none",
                    }}
                  >
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setInvestorLeadSectionOpen((o) => !o)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "8px",
                        flex: 1,
                        minWidth: 0,
                        margin: 0,
                        padding: 0,
                        border: "none",
                        background: "transparent",
                        cursor: saving ? "wait" : "pointer",
                        textAlign: "left",
                        fontFamily: "inherit",
                      }}
                    >
                      <span
                        style={{
                          fontSize: "0.82rem",
                          fontWeight: 700,
                          color: "var(--sgf-text-primary)",
                          letterSpacing: "0.02em",
                        }}
                      >
                        Investor Lead
                      </span>
                      <span aria-hidden style={{ fontSize: "0.75rem", color: "var(--sgf-text-primary)", flexShrink: 0 }}>
                        {investorLeadSectionOpen ? "▾" : "▸"}
                      </span>
                    </button>
                  </div>
                  {investorLeadSectionOpen ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                        <span style={{ fontSize: "0.78rem", fontWeight: 600, color: `${MONUMENT}b3` }}>From</span>
                        <DrawingNotifySmtpSelect
                          smtpOptions={smtpSlotEmails}
                          value={emailGeneral.investorLead?.fromEmail || ""}
                          disabled={saving}
                          onValueChange={(next) => updateInvestorLeadField("fromEmail", next)}
                          onCommit={flushPersistInvestorLeadEmail}
                        />
                      </div>
                      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                        <span style={{ fontSize: "0.78rem", fontWeight: 600, color: `${MONUMENT}b3` }}>To</span>
                        <input
                          type="text"
                          value={emailGeneral.investorLead?.toEmail || ""}
                          disabled={saving}
                          placeholder="name@example.com"
                          onChange={(e) => updateInvestorLeadField("toEmail", e.target.value)}
                          onBlur={() => flushPersistInvestorLeadEmail()}
                          style={inputStyle}
                        />
                      </div>
                      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                        <span style={{ fontSize: "0.78rem", fontWeight: 600, color: `${MONUMENT}b3` }}>Template</span>
                        <InvestorLeadTemplateSelect
                          templates={emailTemplates}
                          templateId={emailGeneral.investorLead?.templateId || ""}
                          templateName={emailGeneral.investorLead?.templateName || ""}
                          disabled={saving}
                          onCommit={(id, name) => {
                            const next = patchInvestorLead({ templateId: id, templateName: name });
                            flushPersistInvestorLeadEmail(next);
                          }}
                        />
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null
        ) : (
          <div style={{ flex: 1, minHeight: 0 }}>
              <div style={{ ...columnPanelStyle, minHeight: "100%" }}>
                <h4
                  style={{
                    ...columnTitleStyle,
                    margin: 0,
                    paddingBottom: "6px",
                    borderBottom: `1px solid ${MONUMENT}22`,
                    marginBottom: "10px",
                  }}
                >
                  Drawings
                </h4>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "12px" }}>
                  {["VIC", "QLD"].map((colTitle) => {
                    const columnKey = colTitle === "VIC" ? "vic" : "qld";
                    const isQld = colTitle === "QLD";
                    const rowKey = isQld ? qldKey : vicKey;
                    const d = isQld ? drawingsQldRow : drawingsVicRow;
                    return (
                      <div key={colTitle} style={{ ...columnPanelStyle, minHeight: 0 }}>
                        <h5 style={{ margin: "0 0 8px 0", fontSize: "0.9rem", fontWeight: 700, color: MONUMENT }}>{colTitle}</h5>
                        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                          {DRAWING_EMAIL_SECTIONS.map((section) => {
                            const sectionExpanded = !!drawingSectionOpen[columnKey]?.[section.id];
                            return (
                              <div
                                key={section.id}
                                style={{
                                  display: "flex",
                                  flexDirection: "column",
                                  gap: sectionExpanded ? "10px" : "0",
                                  ...NEW_PROJECT_SECTION_BLUE,
                                }}
                              >
                                <div
                                  style={{
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "space-between",
                                    gap: "8px",
                                    padding: "2px 0 8px 0",
                                    borderBottom: sectionExpanded ? "1px solid #4d93d955" : "none",
                                  }}
                                >
                                  <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => {
                                      setDrawingSectionOpen((prev) => {
                                        const currentlyOpen = !!prev[columnKey]?.[section.id];
                                        const nextColumnState = {};
                                        for (const s of DRAWING_EMAIL_SECTIONS) {
                                          nextColumnState[s.id] = false;
                                        }
                                        if (!currentlyOpen) {
                                          nextColumnState[section.id] = true;
                                        }
                                        return {
                                          ...prev,
                                          [columnKey]: nextColumnState,
                                        };
                                      });
                                    }}
                                    style={{
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "space-between",
                                      gap: "8px",
                                      flex: 1,
                                      minWidth: 0,
                                      margin: 0,
                                      padding: 0,
                                      border: "none",
                                      background: "transparent",
                                      cursor: saving ? "wait" : "pointer",
                                      textAlign: "left",
                                      fontFamily: "inherit",
                                    }}
                                  >
                                    <span
                                      style={{
                                        fontSize: "0.82rem",
                                        fontWeight: 700,
                                        color: "var(--sgf-text-primary)",
                                        letterSpacing: "0.02em",
                                      }}
                                    >
                                      {section.title}
                                    </span>
                                    <span aria-hidden style={{ fontSize: "0.75rem", color: "var(--sgf-text-primary)", flexShrink: 0 }}>
                                      {sectionExpanded ? "▾" : "▸"}
                                    </span>
                                  </button>
                                </div>
                                {sectionExpanded && section.kind === "sendClient" ? (
                                  <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                                    {(() => {
                                      const K = drawingsSendClientFieldKeys(section.fieldGroup);
                                      if (!K) return null;
                                      const fromKey = isQld ? K.fromQld : K.fromVic;
                                      const fromPermitKey = isQld ? K.fromPermitQld : K.fromPermitVic;
                                      const sendKey = isQld ? K.sendQld : K.sendVic;
                                      const slots = drawingsSendClientExtraSlotDefs(K.extraPrefix);
                                      const fromSelect = (fieldKey, heading) => (
                                          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                                            <span style={{ fontSize: "0.78rem", fontWeight: 600, color: `${MONUMENT}b3` }}>
                                              {heading}
                                            </span>
                                            <DrawingNotifySmtpSelect
                                              smtpOptions={smtpSlotEmails}
                                              value={d[fieldKey] || ""}
                                              disabled={saving}
                                              onValueChange={(next) => {
                                                updateDrawingText(rowKey, fieldKey, next);
                                              }}
                                              onCommit={flushPersist}
                                            />
                                          </div>
                                      );
                                      return (
                                        <>
                                          {fromSelect(fromKey, "Send Drawings to Client - From [DESIGN]")}
                                          {fromSelect(fromPermitKey, "Send Drawings to Client - From [PERMIT]")}
                                          <label
                                            style={{
                                              display: "flex",
                                              alignItems: "center",
                                              gap: "10px",
                                              fontSize: "0.92rem",
                                              color: MONUMENT,
                                              cursor: saving ? "wait" : "pointer",
                                              fontWeight: 500,
                                            }}
                                          >
                                            <input
                                              type="checkbox"
                                              checked={!!d[sendKey]}
                                              disabled={saving}
                                              onChange={() => toggleDrawingOption(rowKey, sendKey)}
                                              style={{ width: "18px", height: "18px", cursor: saving ? "wait" : "pointer" }}
                                            />
                                            Send to Clients
                                          </label>
                                          {slots.map(({ checkKey, addrKey, label }) => {
                                            const qldCheckKey = qldDrawingsKey(checkKey);
                                            const qldAddrKey = qldDrawingsKey(addrKey);
                                            const useCheckKey = isQld ? qldCheckKey : checkKey;
                                            const useAddrKey = isQld ? qldAddrKey : addrKey;
                                            return (
                                              <div key={`${colTitle}-${section.id}-${checkKey}`} style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                                                <label
                                                  style={{
                                                    display: "flex",
                                                    alignItems: "center",
                                                    gap: "10px",
                                                    fontSize: "0.92rem",
                                                    color: MONUMENT,
                                                    cursor: saving ? "wait" : "pointer",
                                                    fontWeight: 500,
                                                  }}
                                                >
                                                  <input
                                                    type="checkbox"
                                                    checked={!!d[useCheckKey]}
                                                    disabled={saving}
                                                    onChange={() => toggleDrawingOption(rowKey, useCheckKey)}
                                                    style={{ width: "18px", height: "18px", cursor: saving ? "wait" : "pointer" }}
                                                  />
                                                  {label}
                                                </label>
                                                <input
                                                  type="email"
                                                  autoComplete="off"
                                                  placeholder="email@example.com"
                                                  value={d[useAddrKey] || ""}
                                                  disabled={saving}
                                                  onChange={(e) => updateDrawingText(rowKey, useAddrKey, e.target.value)}
                                                  onBlur={() => flushPersist()}
                                                  style={inputStyle}
                                                />
                                              </div>
                                            );
                                          })}
                                        </>
                                      );
                                    })()}
                                  </div>
                                ) : null}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
          </div>
        )}
      </div>
    </div>
    </>
  );
}
