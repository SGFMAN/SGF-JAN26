import React from "react";
import useIsMobile from "../hooks/useIsMobile";
import { TIMESHEET_GAP, MOBILE_TIMESHEET_CONTROL_HEIGHT_PX } from "../utils/timesheetLayout";
import { UI, TEXT, MENU, outlineBorder } from "../utils/uiThemeTokens";

const menuItemStyle = {
  background: "transparent",
  color: TEXT.dark,
  border: "none",
  borderRadius: "10px",
  padding: "8px 8px",
  fontSize: "0.95rem",
  fontWeight: 500,
  textAlign: "center",
  cursor: "pointer",
  width: "100%",
  lineHeight: 1.4,
  letterSpacing: "0.5px",
  transition: "background 0.18s, color 0.15s",
};

function hoverOn(e) {
  e.currentTarget.style.background = MENU.greenActive;
  e.currentTarget.style.color = MENU.activeText;
}

function hoverOff(e) {
  e.currentTarget.style.background = "transparent";
  e.currentTarget.style.color = TEXT.dark;
}

function MenuButton({ children, onClick, disabled = false }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      style={{
        ...menuItemStyle,
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.65 : 1,
      }}
      onMouseEnter={disabled ? undefined : hoverOn}
      onMouseLeave={disabled ? undefined : hoverOff}
    >
      {children}
    </button>
  );
}

function MenuGroup({ children }) {
  return (
    <div
      style={{
        background: MENU.green,
        borderRadius: "10px",
        padding: "4px",
        display: "flex",
        flexDirection: "column",
        gap: "4px",
        border: outlineBorder,
      }}
    >
      {children}
    </div>
  );
}

export default function TimeSheetSideMenu({ onSend, onReset, sending = false }) {
  const isMobile = useIsMobile();

  const mobileButtonStyle = {
    height: `${MOBILE_TIMESHEET_CONTROL_HEIGHT_PX}px`,
    padding: "0 12px",
    fontSize: "0.88rem",
    fontWeight: 600,
    lineHeight: 1,
    letterSpacing: "0.3px",
    textAlign: "center",
    color: TEXT.dark,
    boxSizing: "border-box",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  };

  return (
    <aside
      className="sidebar-menu"
      style={{
        background: isMobile ? "transparent" : UI.panelBg,
        borderRadius: isMobile ? 0 : "16px",
        width: isMobile ? "100%" : "160px",
        minWidth: isMobile ? 0 : "160px",
        alignSelf: isMobile ? "flex-start" : "stretch",
        boxShadow: isMobile ? "none" : "0 4px 24px rgba(0, 0, 0, 0.13)",
        padding: isMobile ? 0 : TIMESHEET_GAP,
        boxSizing: "border-box",
        flexShrink: 0,
        display: "flex",
        flexDirection: isMobile ? "row" : "column",
        alignItems: isMobile ? "center" : "stretch",
        gap: isMobile ? "8px" : TIMESHEET_GAP,
        border: isMobile ? "none" : outlineBorder,
      }}
    >
      {isMobile ? (
        <>
          <button
            type="button"
            onClick={onSend}
            disabled={sending}
            style={{
              ...mobileButtonStyle,
              flex: 1,
              background: MENU.green,
              border: outlineBorder,
              borderRadius: "8px",
              cursor: sending ? "not-allowed" : "pointer",
              opacity: sending ? 0.65 : 1,
            }}
          >
            {sending ? "Sending..." : "Send"}
          </button>
          <button
            type="button"
            onClick={onReset}
            disabled={sending}
            style={{
              ...mobileButtonStyle,
              flex: 1,
              background: MENU.green,
              border: outlineBorder,
              borderRadius: "8px",
              cursor: sending ? "not-allowed" : "pointer",
              opacity: sending ? 0.65 : 1,
            }}
          >
            Reset
          </button>
        </>
      ) : (
        <>
          <MenuGroup>
            <MenuButton onClick={onSend} disabled={sending}>
              {sending ? "Sending..." : "Send"}
            </MenuButton>
          </MenuGroup>
          <MenuGroup>
            <MenuButton onClick={onReset} disabled={sending}>
              Reset
            </MenuButton>
          </MenuGroup>
        </>
      )}
    </aside>
  );
}
