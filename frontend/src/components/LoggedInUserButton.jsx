import React, { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { getLoggedInUserId, getLoggedInUserName, isAuthenticated } from "../utils/auth";
import { useUnreadMessageCount } from "../hooks/useUnreadMessageCount";
import { prefetchConstructionProjectsForTimeSheet } from "../utils/timeSheetProjects";
import UserSettingsModal from "./UserSettingsModal";
import MessagesModal from "./MessagesModal";
import TimeSheetModal from "./TimeSheetModal";
import { useToolsAccess } from "../hooks/useToolsAccess.js";
import useIsMobile from "../hooks/useIsMobile";
import { MENU } from "../utils/uiThemeTokens";
import settingsImage from "../images/Settings.png";

const API_URL = "";
const PANEL_TRANSITION_MS = 300;

const AVATAR_COLORS = [
  "#E57373",
  "#F06292",
  "#BA68C8",
  "#7986CB",
  "#64B5F6",
  "#4DB6AC",
  "#81C784",
  "#FFD54F",
  "#FFB74D",
  "#A1887F",
];

function avatarColorForUser(userId) {
  const n = parseInt(userId, 10) || 0;
  return AVATAR_COLORS[Math.abs(n) % AVATAR_COLORS.length];
}

function initialFromName(name) {
  const trimmed = (name || "").trim();
  return trimmed ? trimmed.charAt(0).toUpperCase() : "?";
}

export default function LoggedInUserButton() {
  const location = useLocation();
  const isMobile = useIsMobile();
  const { ready: adminReady, isAdmin } = useToolsAccess();
  const [open, setOpen] = useState(false);
  const [slideIn, setSlideIn] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [messagesOpen, setMessagesOpen] = useState(false);
  const [timeSheetOpen, setTimeSheetOpen] = useState(false);
  const [userName, setUserName] = useState(() => getLoggedInUserName());

  // Mobile uses a simple "Logged in as" label on the menu — no avatar flyout.
  const show = !isMobile && isAuthenticated() && location.pathname !== "/";
  const showAppSettings = adminReady && isAdmin;
  const { hasUnread, refresh: refreshUnreadCount } = useUnreadMessageCount({ enabled: show });

  useEffect(() => {
    if (!show) return;
    prefetchConstructionProjectsForTimeSheet();
  }, [show]);

  useEffect(() => {
    if (!show) return;

    const storedName = getLoggedInUserName();
    if (storedName) {
      setUserName(storedName);
      return;
    }

    const userId = getLoggedInUserId();
    if (!userId) return;

    let cancelled = false;
    (async () => {
      try {
        const response = await fetch(`${API_URL}/api/users`);
        if (!response.ok) return;
        const users = await response.json();
        const user = users.find((u) => u.id === parseInt(userId, 10));
        if (!cancelled && user?.name) {
          setUserName(user.name);
        }
      } catch {
        // ignore
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [show, location.pathname]);

  useEffect(() => {
    if (!open) {
      setSlideIn(false);
      return;
    }

    setSlideIn(false);
    const frame = requestAnimationFrame(() => {
      requestAnimationFrame(() => setSlideIn(true));
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    if (!messagesOpen) {
      refreshUnreadCount();
    }
  }, [messagesOpen, refreshUnreadCount]);

  function closePanel() {
    setSlideIn(false);
    window.setTimeout(() => setOpen(false), PANEL_TRANSITION_MS);
  }

  if (!show) {
    return null;
  }

  const userId = getLoggedInUserId();
  const initial = initialFromName(userName);
  const bgColor = avatarColorForUser(userId);

  return (
    <>
      <div
        style={{
          position: "fixed",
          top: "16px",
          right: "16px",
          zIndex: 10001,
          width: "40px",
          height: "40px",
        }}
      >
        <button
          type="button"
          onClick={() => setOpen(true)}
          title={userName || "Account"}
          aria-label={
            hasUnread
              ? `${userName || "Account"} — unread messages`
              : userName
                ? `Account: ${userName}`
                : "Account"
          }
          style={{
            width: "40px",
            height: "40px",
            borderRadius: "50%",
            border: "none",
            background: bgColor,
            color: "var(--sgf-page-text)",
            fontSize: "1.1rem",
            fontWeight: 600,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "0 2px 8px rgba(0,0,0,0.25)",
            padding: 0,
          }}
        >
          {initial}
        </button>
        {hasUnread && (
          <span
            aria-hidden="true"
            style={{
              position: "absolute",
              top: "0",
              right: "0",
              width: "11px",
              height: "11px",
              borderRadius: "50%",
              background: "#e53935",
              border: "2px solid #fff",
              boxSizing: "border-box",
              pointerEvents: "none",
            }}
          />
        )}
      </div>

      {open && (
        <>
          <div
            role="presentation"
            style={{
              position: "fixed",
              inset: 0,
              background: slideIn ? "rgba(0, 0, 0, 0.4)" : "rgba(0, 0, 0, 0)",
              zIndex: 10002,
              transition: `background ${PANEL_TRANSITION_MS}ms ease-in-out`,
              pointerEvents: "none",
            }}
          />
          <aside
            onMouseLeave={closePanel}
            style={{
              position: "fixed",
              top: 0,
              right: 0,
              bottom: 0,
              width: "min(200px, 78vw)",
              background: "#2e2e2e",
              color: "#f0f0f0",
              zIndex: 10003,
              boxShadow: "-4px 0 24px rgba(0,0,0,0.35)",
              display: "flex",
              flexDirection: "column",
              padding: "18px 14px",
              boxSizing: "border-box",
              transform: slideIn ? "translateX(0)" : "translateX(100%)",
              transition: `transform ${PANEL_TRANSITION_MS}ms ease-in-out`,
            }}
          >
            <button
              type="button"
              onClick={closePanel}
              aria-label="Close"
              style={{
                alignSelf: "flex-end",
                border: "none",
                background: "transparent",
                fontSize: "1.5rem",
                lineHeight: 1,
                cursor: "pointer",
                color: "#f0f0f0",
                padding: "4px 8px",
                marginBottom: "12px",
              }}
            >
              ×
            </button>
            <div style={{ marginBottom: "24px" }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "12px",
                }}
              >
                <div
                  style={{
                    width: "48px",
                    height: "48px",
                    borderRadius: "50%",
                    background: bgColor,
                    color: "var(--sgf-page-text)",
                    fontSize: "1.35rem",
                    fontWeight: 600,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  {initial}
                </div>
                <div style={{ minWidth: 0 }}>
                  <p
                    style={{
                      margin: 0,
                      fontSize: "0.92rem",
                      color: "#f0f0f0",
                      lineHeight: 1.35,
                    }}
                  >
                    Logged in as:
                  </p>
                  <p
                    style={{
                      margin: "4px 0 0 0",
                      fontSize: "0.95rem",
                      color: "#f0f0f0",
                      lineHeight: 1.35,
                      fontWeight: 600,
                      overflowWrap: "anywhere",
                    }}
                  >
                    {userName || "Unknown user"}
                  </p>
                </div>
              </div>
              <div
                style={{
                  marginTop: "18px",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                }}
              >
              <div
                style={{
                  display: "inline-flex",
                  flexDirection: "column",
                  alignItems: "stretch",
                  gap: "10px",
                  maxWidth: "100%",
                }}
              >
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  style={{
                    background: MENU.greenActive,
                    color: MENU.activeText,
                    border: "none",
                    borderRadius: "10px",
                    padding: "10px 16px",
                    fontSize: "0.95rem",
                    fontWeight: 500,
                    cursor: "pointer",
                    width: "100%",
                    whiteSpace: "nowrap",
                    textAlign: "center",
                  }}
                >
                  My Settings...
                </button>
                <button
                  type="button"
                  onClick={() => {
                    closePanel();
                    setMessagesOpen(true);
                  }}
                  style={{
                    background: MENU.blueActive,
                    color: MENU.activeText,
                    border: "none",
                    borderRadius: "10px",
                    padding: "10px 16px",
                    fontSize: "0.95rem",
                    fontWeight: 500,
                    cursor: "pointer",
                    width: "100%",
                    whiteSpace: "nowrap",
                    textAlign: "center",
                  }}
                >
                  Messages
                </button>
                <button
                  type="button"
                  onClick={() => {
                    closePanel();
                    prefetchConstructionProjectsForTimeSheet().then(() => {
                      setTimeSheetOpen(true);
                    });
                  }}
                  style={{
                    background: MENU.purpleLight,
                    color: MENU.activeText,
                    border: "none",
                    borderRadius: "10px",
                    padding: "10px 16px",
                    fontSize: "0.95rem",
                    fontWeight: 500,
                    cursor: "pointer",
                    width: "100%",
                    whiteSpace: "nowrap",
                    textAlign: "center",
                  }}
                >
                  Time Sheet
                </button>
              </div>
              </div>
            </div>

            {showAppSettings ? (
              <div
                style={{
                  marginTop: "auto",
                  display: "flex",
                  justifyContent: "center",
                  paddingTop: "12px",
                }}
              >
                <Link
                  to="/settings"
                  aria-label="Settings"
                  onClick={closePanel}
                  style={{
                    display: "block",
                    lineHeight: 0,
                    textDecoration: "none",
                    transition: "transform 0.18s ease, opacity 0.18s ease",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = "scale(1.06)";
                    e.currentTarget.style.opacity = "0.92";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = "scale(1)";
                    e.currentTarget.style.opacity = "1";
                  }}
                >
                  <img
                    src={settingsImage}
                    alt="Settings"
                    draggable={false}
                    style={{
                      width: "64px",
                      height: "auto",
                      display: "block",
                      userSelect: "none",
                    }}
                  />
                </Link>
              </div>
            ) : null}
          </aside>
        </>
      )}

      <UserSettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        userName={userName}
      />

      <MessagesModal
        open={messagesOpen}
        onClose={() => setMessagesOpen(false)}
        onInboxChange={refreshUnreadCount}
      />

      <TimeSheetModal
        open={timeSheetOpen}
        onClose={() => setTimeSheetOpen(false)}
      />
    </>
  );
}
