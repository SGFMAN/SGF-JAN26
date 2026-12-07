/**
 * Project statuses — a project has exactly one status.
 * The `on_hold` column is the only overlay (blue sash + On Hold list); it is NOT a status.
 *
 * Sales funnel statuses (Enquiry / Quote / Hotlist / On Ice) are excluded from normal
 * project lists and the Project Info status dropdown.
 */

export const ENQUIRY = "Enquiry";
export const QUOTE = "Quote";
export const HOTLIST = "Hotlist";
export const ON_ICE = "On Ice";
/** Post-sale stage (formerly "Pre-Engagement Phase"). */
export const SOLD_STATUS = "Sold";
/** @deprecated Use SOLD_STATUS — kept so older imports keep working. */
export const PRE_ENGAGEMENT_PHASE = SOLD_STATUS;
export const DESIGN_PHASE = "Design Phase";
export const PERMIT_PHASE = "Permit Phase";
export const READY_TO_BUILD = "Ready to Build";
export const CONSTRUCTION_PHASE = "Construction Phase";

export const PROJECT_STATUS_OPTIONS = [
  SOLD_STATUS,
  DESIGN_PHASE,
  PERMIT_PHASE,
  READY_TO_BUILD,
  CONSTRUCTION_PHASE,
  "Cancelled",
  "Complete",
];

export function normalizeStatus(status) {
  return status == null ? "" : String(status).trim();
}

function statusKey(status) {
  return normalizeStatus(status).toLowerCase();
}

export function isEnquiryStatus(status) {
  return statusKey(status) === "enquiry";
}

export function isHotlistStatus(status) {
  return statusKey(status) === "hotlist";
}

export function isOnIceStatus(status) {
  return statusKey(status) === "on ice";
}

/** Sales quotes (New page) — projects with status Quote; not in status dropdowns. */
export function isQuoteStatus(status) {
  return statusKey(status) === "quote";
}

/**
 * Hotlist page family: active Hotlist + On Ice.
 * (On Ice is its own status, not a Hotlist flag.)
 */
export function isHotlistFamilyStatus(status) {
  return isHotlistStatus(status) || isOnIceStatus(status);
}

/** Enquiry + Quote + Hotlist + On Ice — hidden from normal project lists / managers / sales totals. */
export function isExcludedFromProjectLists(status) {
  return (
    isEnquiryStatus(status) ||
    isQuoteStatus(status) ||
    isHotlistStatus(status) ||
    isOnIceStatus(status)
  );
}

export function isCancelledStatus(status) {
  return statusKey(status) === "cancelled";
}

export function isCompleteStatus(status) {
  const s = statusKey(status);
  return s === "complete" || s === "completed";
}

export function isConstructionPhaseStatus(status) {
  const s = statusKey(status);
  return s === "construction phase" || s === "in construction";
}

/** True only when `project.status` is Design Phase. */
export function isDesignPhaseStatus(status) {
  return statusKey(status) === "design phase";
}

/** Sold stage (also accepts legacy "Pre-Engagement Phase" rows before migration). */
export function isSoldStatus(status) {
  const s = statusKey(status);
  return s === "sold" || s === "pre-engagement phase";
}

/** @deprecated Use isSoldStatus */
export function isPreEngagementPhaseStatus(status) {
  return isSoldStatus(status);
}

export function isPermitPhaseStatus(status) {
  return statusKey(status) === "permit phase";
}

export function isReadyToBuildStatus(status) {
  return statusKey(status) === "ready to build";
}

export function shouldPromoteToReadyToBuild(status) {
  return isSoldStatus(status) || isDesignPhaseStatus(status) || isPermitPhaseStatus(status);
}

/**
 * Sold + Design + Permit — used by managers / pipeline lists.
 * Does NOT change the Design Phase page filter (keep using isDesignPhaseStatus there).
 */
export function isDesignPipelineStatus(status) {
  return isSoldStatus(status) || isDesignPhaseStatus(status) || isPermitPhaseStatus(status);
}

/** Default status for newly created (non-hotlist) projects. */
export const DEFAULT_NEW_PROJECT_STATUS = SOLD_STATUS;

/** on_hold checkbox / API flag (blue sash). Cancelled jobs are never treated as on hold. */
export function isOnHoldFlag(project) {
  if (!project) return false;
  if (isCancelledStatus(project.status)) return false;
  return project.on_hold === true || project.on_hold === "true";
}
