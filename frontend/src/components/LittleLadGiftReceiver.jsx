import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import LittleLad from "../sandpit/LittleLad.jsx";
import { getApiHeaders, getLoggedInUserId, isAuthenticated } from "../utils/auth";
import {
  displayLittleLadGiftBody,
  isLittleLadGiftMessage,
  isLittleLadGiftOpened,
  LITTLE_LAD_GIFT_EVENT,
  markLittleLadGiftOpened,
} from "../utils/littleLadGift";
import { UI } from "../utils/uiThemeTokens";

const API_URL = "";
const POLL_MS = 2500;

/**
 * Global Little Lad gift popup.
 * Polls for pending gifts and shows a modal over whatever the user is doing.
 * Also runs immediately after login.
 */
export default function LittleLadGiftReceiver() {
  const navigate = useNavigate();
  const [giftMessage, setGiftMessage] = useState(null);
  const [phase, setPhase] = useState("idle"); // idle | modal | fading | playing
  const [fadeOpacity, setFadeOpacity] = useState(0);
  const [authTick, setAuthTick] = useState(0);
  const phaseRef = useRef(phase);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    function onAuthChange() {
      setAuthTick((n) => n + 1);
    }
    window.addEventListener("sgf-auth-session-change", onAuthChange);
    return () => window.removeEventListener("sgf-auth-session-change", onAuthChange);
  }, []);

  const markRead = useCallback(async (message) => {
    if (!message?.id) return;
    try {
      await fetch(`${API_URL}/api/messages/${message.id}/read`, {
        method: "PATCH",
        headers: getApiHeaders(),
      });
    } catch {
      /* ignore */
    }
  }, []);

  const presentGift = useCallback((message) => {
    if (!message) return;
    if (message.id != null && isLittleLadGiftOpened(message.id)) return;
    if (phaseRef.current !== "idle") return;
    setGiftMessage(message);
    setPhase("modal");
  }, []);

  const checkInbox = useCallback(async () => {
    if (!isAuthenticated() || !getLoggedInUserId()) return;
    if (phaseRef.current !== "idle") return;
    try {
      const response = await fetch(`${API_URL}/api/messages/inbox`, {
        headers: getApiHeaders(),
      });
      if (!response.ok) return;
      const data = await response.json().catch(() => []);
      const list = Array.isArray(data) ? data : [];
      const gift = list.find(
        (m) => isLittleLadGiftMessage(m) && !isLittleLadGiftOpened(m.id)
      );
      if (gift) presentGift(gift);
    } catch {
      /* ignore */
    }
  }, [presentGift]);

  useEffect(() => {
    if (!isAuthenticated()) return undefined;
    checkInbox();
    const id = window.setInterval(checkInbox, POLL_MS);
    const onFocus = () => checkInbox();
    const onVisibility = () => {
      if (document.visibilityState === "visible") checkInbox();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [checkInbox, authTick]);

  useEffect(() => {
    function onOpenGift(event) {
      const message = event?.detail?.message;
      if (message && isLittleLadGiftMessage(message)) {
        if (phaseRef.current === "idle" || phaseRef.current === "modal") {
          setGiftMessage(message);
          setPhase("modal");
        }
        return;
      }
      if (phaseRef.current === "idle" || phaseRef.current === "modal") {
        checkInbox();
        setGiftMessage((prev) => prev || { id: null, body: "You've been sent a Christmas gift!" });
        setPhase("modal");
      }
    }
    window.addEventListener(LITTLE_LAD_GIFT_EVENT, onOpenGift);
    return () => window.removeEventListener(LITTLE_LAD_GIFT_EVENT, onOpenGift);
  }, [checkInbox]);

  async function handleOk() {
    if (giftMessage?.id != null) {
      markLittleLadGiftOpened(giftMessage.id);
      await markRead(giftMessage);
    }
    setPhase("fading");
    setFadeOpacity(0);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => setFadeOpacity(1));
    });
    window.setTimeout(() => {
      setPhase("playing");
      setFadeOpacity(1);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => setFadeOpacity(0));
      });
    }, 1800);
  }

  function handleExit() {
    setPhase("idle");
    setGiftMessage(null);
    setFadeOpacity(0);
    navigate("/projects");
  }

  const modalCopy =
    giftMessage && isLittleLadGiftMessage(giftMessage)
      ? displayLittleLadGiftBody(giftMessage) || "You have received a gift"
      : "You have received a gift";

  if (phase === "idle") return null;

  return (
    <>
      {phase === "modal" ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="You have received a gift"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 100000,
            display: "grid",
            placeItems: "center",
            background: "rgba(0,0,0,0.62)",
            padding: 20,
          }}
        >
          <div
            style={{
              width: "min(400px, 100%)",
              padding: "28px 26px 22px",
              borderRadius: 16,
              background: "linear-gradient(160deg, #2a1218 0%, #120a0e 100%)",
              border: "1px solid rgba(212,160,23,0.55)",
              boxShadow: "0 24px 60px rgba(0,0,0,0.55)",
              color: "#f7efe0",
              textAlign: "center",
            }}
          >
            <div
              style={{
                fontFamily: "Georgia, serif",
                fontSize: "0.75rem",
                letterSpacing: "0.22em",
                textTransform: "uppercase",
                color: "#d4a017",
                marginBottom: 12,
              }}
            >
              Special delivery
            </div>
            <div
              style={{
                fontFamily: "Georgia, serif",
                fontSize: "1.45rem",
                fontStyle: "italic",
                lineHeight: 1.35,
                marginBottom: 22,
              }}
            >
              {modalCopy}
            </div>
            <button
              type="button"
              onClick={handleOk}
              style={{
                border: "1px solid rgba(212,160,23,0.7)",
                borderRadius: 10,
                padding: "10px 28px",
                background: "rgba(212,160,23,0.18)",
                color: "#f7efe0",
                fontSize: "1rem",
                fontWeight: 600,
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              SHOW ME
            </button>
          </div>
        </div>
      ) : null}

      {phase === "playing" ? (
        <div style={{ position: "fixed", inset: 0, zIndex: 100001 }}>
          <LittleLad />
          <button
            type="button"
            onClick={handleExit}
            style={{
              position: "absolute",
              top: 16,
              left: 16,
              zIndex: 6,
              color: UI.pageText,
              fontSize: "0.8rem",
              border: "1px solid rgba(255,255,255,0.4)",
              borderRadius: 8,
              padding: "6px 12px",
              background: "rgba(6, 17, 39, 0.55)",
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            EXIT
          </button>
        </div>
      ) : null}

      {phase === "fading" || phase === "playing" ? (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 100002,
            background: "#000",
            opacity: fadeOpacity,
            pointerEvents: fadeOpacity > 0.05 ? "auto" : "none",
            transition: "opacity 1.6s ease",
          }}
        />
      ) : null}
    </>
  );
}
