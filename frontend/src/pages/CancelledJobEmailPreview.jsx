import React, { useEffect, useRef, useState } from "react";
import ModalBackdrop from "../components/ModalBackdrop";
import { useEmailSendOverlay } from "../components/EmailSendOverlay";
import { prepareCancelledJobInternalEmail } from "../utils/cancelledProjectEmail";
import { UI } from "../utils/uiThemeTokens.js";

const MONUMENT = UI.textPrimary;
const SECTION_GREY = UI.panelBg;
const WHITE = UI.cardBg;
const API_URL = "";

export default function CancelledJobEmailPreview({
  isOpen,
  project,
  onClose,
  onSendSuccess,
}) {
  const { runWithEmailOverlay } = useEmailSendOverlay();
  const [emailTo, setEmailTo] = useState("");
  const [emailFrom, setEmailFrom] = useState("");
  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const emailBodyRef = useRef(null);
  const [isPreparing, setIsPreparing] = useState(false);

  useEffect(() => {
    if (isOpen && emailBodyRef.current && emailBody) {
      if (emailBodyRef.current.innerHTML !== emailBody) {
        emailBodyRef.current.innerHTML = emailBody;
      }
    }
  }, [isOpen, emailBody]);

  useEffect(() => {
    if (!isOpen || !project) return undefined;
    let cancelled = false;

    async function prepare() {
      setIsPreparing(true);
      try {
        const prepared = await prepareCancelledJobInternalEmail(project, { apiBaseUrl: API_URL });
        if (cancelled) return;
        setEmailTo((prepared.to || []).join(", "));
        setEmailFrom(prepared.from || "");
        setEmailSubject(prepared.subject || "");
        setEmailBody(prepared.htmlBody || "");
      } catch (err) {
        if (!cancelled) {
          alert(err.message || "Failed to prepare cancelled-job email.");
          onClose?.();
        }
      } finally {
        if (!cancelled) setIsPreparing(false);
      }
    }

    void prepare();
    return () => {
      cancelled = true;
    };
  }, [isOpen, project, onClose]);

  async function handleSendEmail() {
    const toAddresses = emailTo
      .split(",")
      .map((a) => a.trim())
      .filter((a) => a.length > 0);
    if (toAddresses.length === 0) {
      alert("Please enter at least one email address");
      return;
    }
    if (!emailFrom || !emailFrom.trim()) {
      alert("From address is required");
      return;
    }

    try {
      await runWithEmailOverlay(async () => {
        const requestBody = {
          to: toAddresses,
          from: emailFrom,
          subject: emailSubject,
          htmlBody: emailBody,
        };
        if (project?.id) requestBody.projectId = project.id;

        const res = await fetch(`${API_URL}/api/emails/send`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(requestBody),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || `Send failed (${res.status})`);
        }
        alert(data.message || "Email sent successfully!");
      });
      if (onSendSuccess) onSendSuccess(project);
      else onClose?.();
    } catch (err) {
      console.error("Send email error:", err);
      alert(err.message || "Failed to send email.");
    }
  }

  if (!isOpen) return null;

  return (
    <ModalBackdrop>
      <div
        style={{
          background: WHITE,
          borderRadius: "12px",
          padding: "24px",
          width: "90%",
          maxWidth: "800px",
          maxHeight: "90vh",
          overflowY: "auto",
          boxShadow: "0 8px 32px rgba(0, 0, 0, 0.2)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "20px",
          }}
        >
          <h2 style={{ margin: 0, fontSize: "1.5rem", color: MONUMENT }}>Preview & Send Email</h2>
          <button
            type="button"
            onClick={() => onClose?.()}
            style={{
              background: "transparent",
              border: "none",
              fontSize: "1.5rem",
              cursor: "pointer",
              color: MONUMENT,
              padding: "0",
              width: "30px",
              height: "30px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            ×
          </button>
        </div>

        {isPreparing ? (
          <div style={{ textAlign: "center", padding: "40px", color: MONUMENT }}>
            Preparing email...
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div>
              <label
                style={{
                  display: "block",
                  fontSize: "0.9rem",
                  color: UI.textMuted,
                  marginBottom: "6px",
                  fontWeight: 500,
                }}
              >
                To (comma-separated)
              </label>
              <input
                type="text"
                value={emailTo}
                onChange={(e) => setEmailTo(e.target.value)}
                style={{
                  width: "100%",
                  padding: "10px 12px",
                  borderRadius: "8px",
                  border: `1px solid ${SECTION_GREY}`,
                  fontSize: "1rem",
                  color: MONUMENT,
                  background: WHITE,
                  boxSizing: "border-box",
                }}
              />
            </div>

            <div>
              <label
                style={{
                  display: "block",
                  fontSize: "0.9rem",
                  color: UI.textMuted,
                  marginBottom: "6px",
                  fontWeight: 500,
                }}
              >
                From
              </label>
              <input
                type="text"
                value={emailFrom}
                onChange={(e) => setEmailFrom(e.target.value)}
                style={{
                  width: "100%",
                  padding: "10px 12px",
                  borderRadius: "8px",
                  border: `1px solid ${SECTION_GREY}`,
                  fontSize: "1rem",
                  color: MONUMENT,
                  background: WHITE,
                  boxSizing: "border-box",
                }}
              />
            </div>

            <div>
              <label
                style={{
                  display: "block",
                  fontSize: "0.9rem",
                  color: UI.textMuted,
                  marginBottom: "6px",
                  fontWeight: 500,
                }}
              >
                Subject
              </label>
              <input
                type="text"
                value={emailSubject}
                onChange={(e) => setEmailSubject(e.target.value)}
                style={{
                  width: "100%",
                  padding: "10px 12px",
                  borderRadius: "8px",
                  border: `1px solid ${SECTION_GREY}`,
                  fontSize: "1rem",
                  color: MONUMENT,
                  background: WHITE,
                  boxSizing: "border-box",
                }}
              />
            </div>

            <div>
              <label
                style={{
                  display: "block",
                  fontSize: "0.9rem",
                  color: UI.textMuted,
                  marginBottom: "6px",
                  fontWeight: 500,
                }}
              >
                Body
              </label>
              <div
                ref={emailBodyRef}
                contentEditable
                onInput={(e) => setEmailBody(e.currentTarget.innerHTML)}
                onBlur={(e) => setEmailBody(e.currentTarget.innerHTML)}
                style={{
                  width: "100%",
                  minHeight: "300px",
                  padding: "12px",
                  borderRadius: "8px",
                  border: `1px solid ${SECTION_GREY}`,
                  fontSize: "0.9rem",
                  color: MONUMENT,
                  background: WHITE,
                  boxSizing: "border-box",
                  lineHeight: "1.6",
                  outline: "none",
                }}
              />
            </div>

            <div style={{ display: "flex", gap: "12px", justifyContent: "flex-end", marginTop: "8px" }}>
              <button
                type="button"
                onClick={() => onClose?.()}
                style={{
                  padding: "10px 20px",
                  fontSize: "1rem",
                  fontWeight: 500,
                  color: MONUMENT,
                  background: "transparent",
                  border: `1px solid ${SECTION_GREY}`,
                  borderRadius: "8px",
                  cursor: "pointer",
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleSendEmail()}
                style={{
                  padding: "10px 20px",
                  fontSize: "1rem",
                  fontWeight: 500,
                  color: WHITE,
                  background: MONUMENT,
                  border: "none",
                  borderRadius: "8px",
                  cursor: "pointer",
                }}
              >
                Send Email
              </button>
            </div>
          </div>
        )}
      </div>
    </ModalBackdrop>
  );
}
