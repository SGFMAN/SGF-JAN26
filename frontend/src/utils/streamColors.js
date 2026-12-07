import { INDICATOR, STREAM } from "./uiThemeTokens.js";
import {
  FALLBACK_STREAMS,
  SGF_NSW_STREAM,
  SGF_QLD_STREAM,
  SGF_VIC_STREAM,
  greenSalesStreams,
} from "./streamsCatalog.js";

/** @typedef {"vic" | "qld" | "nsw" | "green"} StreamColorGroup */

/** @type {Record<StreamColorGroup, { darker: string, lighter: string, outline?: string }>} */
export const STREAM_GROUP_COLORS = {
  vic: { darker: STREAM.vicBlue, lighter: STREAM.vicBlueLight },
  qld: { darker: STREAM.qldRed, lighter: STREAM.qldRedLight },
  nsw: {
    darker: INDICATOR.orangeDark,
    lighter: INDICATOR.orangeLight,
    outline: "#7A3E00",
  },
  green: { darker: STREAM.streamGreen, lighter: STREAM.streamGreenLight },
};

/** @returns {StreamColorGroup} */
export function getStreamColorGroup(stream) {
  const s = (stream || "").trim();
  if (s === "SGF - VIC") return "vic";
  if (s === "SGF - QLD") return "qld";
  if (s === "SGF - NSW") return "nsw";
  return "green";
}

/** @returns {StreamColorGroup} */
export function getStreamColorGroupFromState(state) {
  const s = (state || "").trim().toUpperCase();
  if (s === "VIC" || s === "VICTORIA") return "vic";
  if (s === "QLD" || s === "QUEENSLAND") return "qld";
  if (s === "NSW" || s === "NEW SOUTH WALES") return "nsw";
  return "green";
}

export function getStreamGroupColors(group) {
  return STREAM_GROUP_COLORS[group] || STREAM_GROUP_COLORS.green;
}

export function getStreamBadgeColor(stream) {
  return getStreamGroupColors(getStreamColorGroup(stream)).darker;
}

/** Resolve stream colour group for a project (stream field, then state fallback). */
export function getProjectStreamColorGroup(project) {
  if (!project) return "green";
  const stream = (project.stream || "").trim();
  if (stream) return getStreamColorGroup(stream);
  return getStreamColorGroupFromState(project.state);
}

export function getProjectStreamBadgeColor(project) {
  return getStreamGroupColors(getProjectStreamColorGroup(project)).darker;
}

/** Section headers, agreement-sent rows, and action buttons on the Hot List. */
export function getHotlistStreamAccent(group) {
  const colors = getStreamGroupColors(group);
  const darker = colors.darker;
  return {
    bar: darker,
    outline: `color-mix(in srgb, ${darker} 55%, black)`,
    agreementBg: darker,
    agreementHover: `color-mix(in srgb, ${darker} 82%, black)`,
  };
}

/** Agreement-sent row background from stream (falls back to Text - Dark). */
export function getHotlistAgreementRowBackground(item, { isGreenStream }) {
  const st = (item?.stream || "").trim();
  if (st === "SGF - VIC") return STREAM_GROUP_COLORS.vic.darker;
  if (st === "SGF - QLD") return STREAM_GROUP_COLORS.qld.darker;
  if (st === "SGF - NSW") return STREAM_GROUP_COLORS.nsw.darker;
  if (isGreenStream?.(item)) return STREAM_GROUP_COLORS.green.darker;
  return "var(--sgf-text-primary)";
}

/** Darken a themed stream / banner CSS variable for button hover. */
export function streamColorHover(colorVar) {
  return `color-mix(in srgb, ${colorVar} 82%, black)`;
}

/** Sales pages: stream name → { darker, lighter } using themed VIC / QLD / Stream Green. */
export function buildSalesStreamColors(streams = FALLBACK_STREAMS) {
  const catalog = Array.isArray(streams) && streams.length ? streams : FALLBACK_STREAMS;
  const colors = {
    [SGF_VIC_STREAM]: STREAM_GROUP_COLORS.vic,
    [SGF_QLD_STREAM]: STREAM_GROUP_COLORS.qld,
    [SGF_NSW_STREAM]: STREAM_GROUP_COLORS.nsw,
    "Green Streams": STREAM_GROUP_COLORS.green,
  };
  for (const stream of greenSalesStreams(catalog)) {
    colors[stream] = STREAM_GROUP_COLORS.green;
  }
  colors["Home Office / Studio"] = STREAM_GROUP_COLORS.green;
  return colors;
}

export { STREAM };
