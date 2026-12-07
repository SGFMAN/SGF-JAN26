import { NavLink, useLocation } from "react-router-dom";
import SalesPageLayout from "./SalesPageLayout";
import { UI, MENU } from "../utils/uiThemeTokens.js";

const TAB_LINKS = [
  { to: "/sales-totals", label: "Grand Total", match: (path) => path === "/sales-totals" },
  { to: "/sales", label: "Months", match: (path) => path === "/sales" },
  { to: "/sales-analytics", label: "Analytics", match: (path) => path === "/sales-analytics" },
  { to: "/sales-person-figures", label: "Sales Figures", match: (path) => path.startsWith("/sales-person-figures") },
  { to: "/sales-projects-overview", label: "Overview", match: (path) => path === "/sales-projects-overview" },
  { to: "/sales-breakdowns", label: "Breakdowns", match: (path) => path === "/sales-breakdowns" },
];

const tabBaseStyle = {
  border: `1px solid ${UI.outline}`,
  borderRadius: "6px",
  padding: "4px 10px",
  fontSize: "0.85rem",
  fontWeight: 500,
  textAlign: "center",
  textDecoration: "none",
  letterSpacing: "0.3px",
  cursor: "pointer",
  transition: "background 0.15s, color 0.15s, border-color 0.15s",
  lineHeight: "1.2",
  whiteSpace: "nowrap",
  display: "block",
  background: "transparent",
  color: UI.textSecondary,
  boxSizing: "border-box",
  flex: "1 1 0",
  minWidth: 0,
  overflow: "hidden",
  textOverflow: "ellipsis",
};

export default function SalesWorkspaceLayout({
  title,
  headerExtra = null,
  toolbar = null,
  onPdfSend = null,
  pdfSendLabel = "PDF & Send",
  pdfSendDisabled = false,
  contentOverflow = "auto",
  children,
}) {
  const location = useLocation();

  return (
    <SalesPageLayout
      title={title}
      headerBesideTitle={headerExtra}
      contentStyle={{ overflow: contentOverflow }}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "nowrap",
          gap: "4px",
          alignItems: "stretch",
          width: "100%",
          marginBottom: toolbar ? "6px" : "8px",
          padding: "4px",
          border: `1px solid ${UI.outline}`,
          borderRadius: "8px",
          boxSizing: "border-box",
          flexShrink: 0,
        }}
      >
        {TAB_LINKS.map((tab) => {
          const active = tab.match(location.pathname);
          return (
            <NavLink
              key={tab.to}
              to={tab.to}
              style={{
                ...tabBaseStyle,
                background: active ? MENU.blueActive : "transparent",
                color: active ? MENU.activeText : UI.textSecondary,
              }}
            >
              {tab.label}
            </NavLink>
          );
        })}
        {typeof onPdfSend === "function" ? (
          <button
            type="button"
            onClick={onPdfSend}
            disabled={pdfSendDisabled}
            style={{
              ...tabBaseStyle,
              opacity: pdfSendDisabled ? 0.65 : 1,
              cursor: pdfSendDisabled ? "wait" : "pointer",
            }}
          >
            {pdfSendLabel}
          </button>
        ) : null}
      </div>

      {toolbar ? <div style={{ marginBottom: "16px", flexShrink: 0 }}>{toolbar}</div> : null}

      <div
        style={{
          flex: 1,
          minWidth: 0,
          minHeight: 0,
          overflow: contentOverflow,
          display: "flex",
          flexDirection: "column",
        }}
      >
        {children}
      </div>
    </SalesPageLayout>
  );
}
