import React from "react";
import { Link, useLocation } from "react-router-dom";
import { useToolsAccess } from "../hooks/useToolsAccess";
import { UI, STREAM, MENU } from "../utils/uiThemeTokens";

const LINK_BASE_STYLE = {
  border: "none",
  borderRadius: "10px",
  padding: "8px 8px",
  fontSize: "0.95rem",
  fontWeight: 500,
  textAlign: "center",
  textDecoration: "none",
  letterSpacing: "0.5px",
  cursor: "pointer",
  transition: "background 0.18s, color 0.15s",
  marginBottom: "0px",
  lineHeight: "1.4",
  display: "block",
};

const QUICK_CONCEPT_PATH = "/quick-concept";

/** Standalone QLD-red Sales menu button for Quick Concept. */
export default function QuickConceptSidebarSection() {
  const { ready, isAdmin, hasQuickConcept } = useToolsAccess();
  const location = useLocation();

  if (!ready || !(isAdmin || hasQuickConcept)) {
    return null;
  }

  const active =
    location.pathname === QUICK_CONCEPT_PATH ||
    String(location.pathname).startsWith(`${QUICK_CONCEPT_PATH}/`);

  return (
    <div
      style={{
        background: STREAM.qldRedLight,
        borderRadius: "10px",
        padding: "4px",
        border: `1px solid ${UI.outline}`,
        display: "flex",
        flexDirection: "column",
        gap: "2px",
      }}
    >
      <Link
        to={QUICK_CONCEPT_PATH}
        style={{
          ...LINK_BASE_STYLE,
          background: active ? STREAM.qldRed : "transparent",
          color: active ? MENU.activeText : UI.textSecondary,
        }}
      >
        Quick Concept
      </Link>
    </div>
  );
}
