import React from "react";
import { Link } from "react-router-dom";
import { UI, MENU } from "../utils/uiThemeTokens";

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

/** Purple menu: Settings for admins (Tools lives under Settings). */
export default function AdminToolsSidebarSection({
  activePath = "",
  showTools = false,
  showSettings = false,
}) {
  void showTools;
  if (!showSettings) return null;

  const active = activePath === "/settings" || String(activePath).startsWith("/settings");

  return (
    <div
      style={{
        background: MENU.purpleLight,
        borderRadius: "10px",
        padding: "4px",
        display: "flex",
        flexDirection: "column",
        gap: "4px",
        border: `1px solid ${UI.outline}`,
      }}
    >
      <Link
        to="/settings"
        style={{
          ...LINK_BASE_STYLE,
          background: active ? MENU.purple : "transparent",
          color: active ? MENU.activeText : UI.textSecondary,
        }}
      >
        Settings
      </Link>
    </div>
  );
}
