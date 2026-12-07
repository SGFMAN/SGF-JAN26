import React, { useEffect, useState } from "react";
import ModalBackdrop from "../components/ModalBackdrop";
import { UI } from "../utils/uiThemeTokens.js";

const MONUMENT = UI.textPrimary;
const SECTION_GREY = UI.panelBg;
const WHITE = UI.cardBg;
const PAGE_TEXT = UI.pageText;
const ERROR_BORDER = "1px solid #cc3333";
const ERROR_TEXT = "#cc3333";
const GRID_LINE = "#c5c9ce";
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE_RE = /(?:\+?61|0)[\s-]?(?:\(?\d{1,4}\)?[\s-]?){2,4}\d{2,4}/g;

/** Label row — when errored, show red message in the same space (no modal resize). */
function FieldLabel({ children, error }) {
  return (
    <label
      style={{
        display: "block",
        fontSize: "0.9rem",
        color: error ? ERROR_TEXT : UI.textMuted,
        marginBottom: "6px",
        fontWeight: 500,
        lineHeight: 1.25,
        minHeight: "1.125rem",
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis",
      }}
    >
      {error || children}
    </label>
  );
}

function looksLikeEmail(value) {
  const s = String(value || "").trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
}

function normalizePhoneDigits(raw) {
  let digits = String(raw || "").replace(/\D/g, "");
  if (digits.startsWith("61") && digits.length >= 11) {
    digits = `0${digits.slice(2)}`;
  }
  return digits.slice(0, 10);
}

function valueAfterLabel(text, labelPattern) {
  const re = new RegExp(
    `(?:^|[\\n\\r]|\\b)${labelPattern}\\s*[:\\-]\\s*(.+?)(?=(?:\\n|\\r|$|(?:\\b(?:name|email|e-?mail|phone|mobile|tel|contact|customer)\\b\\s*[:\\-])))`,
    "i"
  );
  const match = String(text || "").match(re);
  return match ? String(match[1] || "").trim() : "";
}

/** Guess name / email / phone from a pasted contact blob. Prefer labeled fields. */
export function extractContactFromPaste(text) {
  const raw = String(text || "");

  // Prefer explicit labels: "name:", "email:", "phone:", etc.
  const labeledName = valueAfterLabel(raw, "(?:client\\s*)?name|customer(?:\\s*name)?|contact(?:\\s*name)?");
  const labeledEmail = valueAfterLabel(raw, "e-?mail");
  const labeledPhone = valueAfterLabel(raw, "phone|mobile|tel(?:ephone)?");

  let email = "";
  if (labeledEmail) {
    const fromLabel = labeledEmail.match(EMAIL_RE);
    EMAIL_RE.lastIndex = 0;
    email = fromLabel ? fromLabel[0] : (looksLikeEmail(labeledEmail) ? labeledEmail : "");
  }
  if (!email) {
    const emailMatch = raw.match(EMAIL_RE);
    EMAIL_RE.lastIndex = 0;
    email = emailMatch ? emailMatch[0] : "";
  }

  let phone = "";
  if (labeledPhone) {
    const fromLabel = labeledPhone.match(PHONE_RE);
    PHONE_RE.lastIndex = 0;
    phone = normalizePhoneDigits(fromLabel ? fromLabel[0] : labeledPhone);
  }
  if (!phone) {
    const phoneMatch = raw.match(PHONE_RE);
    PHONE_RE.lastIndex = 0;
    phone = phoneMatch ? normalizePhoneDigits(phoneMatch[0]) : "";
  }

  let clientName = "";
  if (labeledName) {
    clientName = labeledName
      .replace(EMAIL_RE, " ")
      .replace(PHONE_RE, " ")
      .replace(/[^\p{L}\p{N}\s'-]/gu, " ")
      .replace(/\s+/g, " ")
      .trim();
    EMAIL_RE.lastIndex = 0;
    PHONE_RE.lastIndex = 0;
  }

  if (!clientName) {
    const lines = raw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    for (const line of lines) {
      if (/^\s*(?:e-?mail|phone|mobile|tel)\s*[:\-]/i.test(line)) continue;
      if (EMAIL_RE.test(line) || PHONE_RE.test(line)) {
        EMAIL_RE.lastIndex = 0;
        PHONE_RE.lastIndex = 0;
        continue;
      }
      const cleaned = line
        .replace(/^\s*(?:(?:client\s*)?name|customer(?:\s*name)?|contact(?:\s*name)?)\s*[:\-]?\s*/i, "")
        .replace(/[^\p{L}\p{N}\s'-]/gu, " ")
        .replace(/\s+/g, " ")
        .trim();
      if (cleaned && cleaned.length >= 2) {
        clientName = cleaned;
        break;
      }
    }
  }

  if (!clientName) {
    let working = raw;
    if (email) working = working.replace(new RegExp(email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), " ");
    working = working
      .replace(EMAIL_RE, " ")
      .replace(PHONE_RE, " ")
      .replace(/\b(?:name|email|e-?mail|phone|mobile|tel|contact|customer)\b\s*[:\-]?\s*/gi, " ")
      .replace(/[^\p{L}\p{N}\s'-]/gu, " ")
      .replace(/\s+/g, " ")
      .trim();
    EMAIL_RE.lastIndex = 0;
    PHONE_RE.lastIndex = 0;
    clientName = working;
  }

  return { clientName, email, phone };
}

export default function NewProject2({
  isOpen,
  onClose,
  closeOnBackdropClick = true,
  formData,
  onFormDataChange,
  onBack,
  onNext,
  onDelete,
  deleteDisabled = false,
  deleteButtonStyle,
  nextLabel = "Next",
  enableTextPasteDetect = false,
}) {
  const [fieldErrors, setFieldErrors] = useState({});
  const [pasteBox, setPasteBox] = useState("");
  const [pasteDragOver, setPasteDragOver] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setPasteBox("");
      setPasteDragOver(false);
      setFieldErrors({});
    }
  }, [isOpen]);

  if (!isOpen) return null;

  function clearError(name) {
    setFieldErrors((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  }

  function handleChange(e) {
    const { name, value } = e.target;
    clearError(name);
    const nextValue = name === "phone" ? value.replace(/\D/g, "") : value;
    onFormDataChange({
      ...formData,
      [name]: nextValue,
    });
  }

  function applyPasteDetection(text) {
    const trimmed = String(text || "").trim();
    setPasteBox(trimmed);
    if (!trimmed) return;
    const found = extractContactFromPaste(trimmed);
    setFieldErrors({});
    onFormDataChange({
      ...formData,
      clientName: found.clientName || formData.clientName || "",
      email: found.email || formData.email || "",
      phone: found.phone || formData.phone || "",
    });
  }

  function handlePasteBoxPaste(e) {
    const text = e.clipboardData?.getData("text") ?? "";
    if (!String(text).trim()) return;
    e.preventDefault();
    applyPasteDetection(text);
  }

  function handleClearDetectedFields() {
    setPasteBox("");
    setFieldErrors({});
    onFormDataChange({
      ...formData,
      clientName: "",
      email: "",
      phone: "",
    });
  }

  function handleNext() {
    const clientName = String(formData.clientName || "").trim();
    const email = String(formData.email || "").trim();

    // One field at a time — highlight only the first problem.
    if (!clientName) {
      setFieldErrors({ clientName: "Please enter name" });
      return;
    }
    if (!email) {
      setFieldErrors({ email: "Please enter email" });
      return;
    }
    if (!looksLikeEmail(email)) {
      setFieldErrors({ email: "Please enter a valid email" });
      return;
    }

    const phone = String(formData.phone || "").replace(/\D/g, "");
    setFieldErrors({});
    if (
      formData.clientName !== clientName ||
      formData.email !== email ||
      formData.phone !== phone
    ) {
      onFormDataChange({ ...formData, clientName, email, phone });
    }
    onNext();
  }

  const inputStyle = (hasError) => ({
    width: "100%",
    padding: "10px 12px",
    borderRadius: "8px",
    border: hasError ? ERROR_BORDER : "none",
    fontSize: "1rem",
    color: MONUMENT,
    background: WHITE,
    boxSizing: "border-box",
  });

  return (
    <ModalBackdrop onClick={closeOnBackdropClick ? onClose : undefined}>
      <div
        style={{
          background: SECTION_GREY,
          borderRadius: "18px",
          padding: "32px",
          width: "90%",
          maxWidth: "500px",
          boxShadow: "0 4px 24px rgba(0,0,0,0.2)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <h2
          style={{
            fontSize: "1.5rem",
            fontWeight: 600,
            marginTop: 0,
            marginBottom: enableTextPasteDetect ? "16px" : "24px",
            color: MONUMENT,
          }}
        >
          Client Details
        </h2>

        {enableTextPasteDetect ? (
          <div
            style={{
              display: "flex",
              gap: "10px",
              alignItems: "stretch",
              marginBottom: "20px",
            }}
          >
            <div
              onDragEnter={(e) => {
                e.preventDefault();
                setPasteDragOver(true);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setPasteDragOver(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                setPasteDragOver(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setPasteDragOver(false);
                const text =
                  e.dataTransfer?.getData("text") ||
                  e.dataTransfer?.getData("text/plain") ||
                  "";
                if (String(text).trim()) applyPasteDetection(text);
              }}
              style={{
                flex: 1,
                minWidth: 0,
                borderRadius: "10px",
                border: `2px dashed ${pasteDragOver ? MONUMENT : GRID_LINE}`,
                background: pasteDragOver ? "#f0f2f4" : "#f6f6f7",
                padding: "10px 12px",
                boxSizing: "border-box",
              }}
            >
              <textarea
                value={pasteBox}
                placeholder="Paste name, email or phone here…"
                onChange={(e) => setPasteBox(e.target.value)}
                onPaste={handlePasteBoxPaste}
                onBlur={() => {
                  if (pasteBox.trim()) applyPasteDetection(pasteBox);
                }}
                rows={3}
                style={{
                  width: "100%",
                  border: "none",
                  outline: "none",
                  resize: "vertical",
                  minHeight: "64px",
                  background: "transparent",
                  fontSize: "0.95rem",
                  color: MONUMENT,
                  fontFamily: "inherit",
                  boxSizing: "border-box",
                }}
              />
              <div style={{ fontSize: "0.75rem", color: UI.textMuted, marginTop: "4px" }}>
                Paste or drop text and we’ll fill the fields below.
              </div>
            </div>
            <button
              type="button"
              onClick={handleClearDetectedFields}
              style={{
                flexShrink: 0,
                alignSelf: "stretch",
                background: UI.inputBg,
                color: MONUMENT,
                border: "none",
                borderRadius: "10px",
                padding: "10px 16px",
                fontSize: "0.95rem",
                fontWeight: 500,
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              Clear
            </button>
          </div>
        ) : null}

        <div style={{ marginBottom: "16px" }}>
          <FieldLabel error={fieldErrors.clientName}>Client Name</FieldLabel>
          <input
            type="text"
            name="clientName"
            value={formData.clientName}
            onChange={handleChange}
            style={inputStyle(!!fieldErrors.clientName)}
            autoComplete="off"
          />
        </div>
        <div style={{ marginBottom: "16px" }}>
          <FieldLabel error={fieldErrors.email}>Email</FieldLabel>
          <input
            type="email"
            name="email"
            value={formData.email}
            onChange={handleChange}
            style={inputStyle(!!fieldErrors.email)}
            autoComplete="off"
          />
        </div>
        <div style={{ marginBottom: "24px" }}>
          <FieldLabel>Phone</FieldLabel>
          <input
            type="tel"
            name="phone"
            value={formData.phone}
            onChange={handleChange}
            style={inputStyle(false)}
            autoComplete="off"
          />
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px" }}>
          <div>
            {onDelete ? (
              <button
                type="button"
                onClick={onDelete}
                disabled={deleteDisabled}
                style={{
                  ...(deleteButtonStyle || {
                    background: UI.inputBg,
                    color: MONUMENT,
                    border: "none",
                    borderRadius: "10px",
                    padding: "10px 20px",
                    fontSize: "1rem",
                    fontWeight: 500,
                    transition: "background 0.17s",
                  }),
                  cursor: deleteDisabled ? "default" : "pointer",
                  opacity: deleteDisabled ? 0.6 : 1,
                }}
              >
                Delete
              </button>
            ) : null}
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "12px" }}>
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              style={{
                background: UI.inputBg,
                color: MONUMENT,
                border: "none",
                borderRadius: "10px",
                padding: "10px 20px",
                fontSize: "1rem",
                fontWeight: 500,
                cursor: "pointer",
                transition: "background 0.17s",
              }}
            >
              Back
            </button>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            style={{
              background: UI.inputBg,
              color: MONUMENT,
              border: "none",
              borderRadius: "10px",
              padding: "10px 20px",
              fontSize: "1rem",
              fontWeight: 500,
              cursor: "pointer",
              transition: "background 0.17s",
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleNext}
            style={{
              background: MONUMENT,
              color: PAGE_TEXT,
              border: "none",
              borderRadius: "10px",
              padding: "10px 20px",
              fontSize: "1rem",
              fontWeight: 500,
              cursor: "pointer",
              transition: "background 0.17s",
            }}
          >
            {nextLabel}
          </button>
          </div>
        </div>
      </div>
    </ModalBackdrop>
  );
}
