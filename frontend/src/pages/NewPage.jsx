import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import SalesPageLayout from "../components/SalesPageLayout";
import ModalBackdrop from "../components/ModalBackdrop";
import NewProject2 from "./NewProject_2_ClientDetails";
import { getApiHeaders } from "../utils/auth";
import { useToolsAccess } from "../hooks/useToolsAccess.js";
import { extractQuoteDetailsFromPdf } from "../utils/extractQuoteDetailsFromPdf.js";
import { deriveStateFromText, STATE_OPTIONS } from "../utils/parseAustralianAddress.js";
import { buildSavedButtonStyle, ensureUiButtonStylesLoaded } from "../utils/uiButtonStyles.js";
import { UI, STREAM } from "../utils/uiThemeTokens.js";

const MONUMENT = UI.textPrimary;
const SECTION_GREY = UI.panelBg;
const WHITE = UI.cardBg;
const PAGE_TEXT = UI.pageText;
const GRID_LINE = "#c5c9ce";
const HEADER_BG = "#e8eaed";
const API_URL = "";
const QUOTE_DELETE_BUTTON_ID = 2;
const QUOTE_HOTLIST_BUTTON_ID = 3;
const PDF_DROP_ZONE_HEIGHT = 132;
const PDF_DROP_ZONE_WIDTH = PDF_DROP_ZONE_HEIGHT * 2;

function todayDateAdded() {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function emptyPdfQuoteForm() {
  return {
    dateAdded: todayDateAdded(),
    name: "",
    email: "",
    phone: "",
    street: "",
    suburb: "",
    state: "",
  };
}

/** Auto-format AU mobile as XXXX-XXX-XXX while typing / after PDF scan. */
function formatQuotePhoneDisplay(raw) {
  let digits = String(raw || "").replace(/\D/g, "");
  if (digits.startsWith("61") && digits.length >= 11) {
    digits = `0${digits.slice(2)}`;
  }
  digits = digits.slice(0, 10);
  if (!digits) return "";
  if (digits.length <= 4) return digits;
  if (digits.length <= 7) return `${digits.slice(0, 4)}-${digits.slice(4)}`;
  return `${digits.slice(0, 4)}-${digits.slice(4, 7)}-${digits.slice(7)}`;
}

/** Multi-word suburbs ok; strip commas/punctuation (e.g. "Juniper," → "Juniper"). */
function cleanQuoteSuburb(value) {
  return String(value || "")
    .replace(/[^\p{L}\p{N}\s'-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const emptyQuote = () => ({
  created_at: null,
  state: "",
  suburb: "",
  street: "",
  name: "",
  email: "",
  phone: "",
  active: true,
  contact: false,
  reminder_1_sent_at: null,
  reminder_2_sent_at: null,
  reminder_3_sent_at: null,
  reminder_4_sent_at: null,
});

const COLS = [
  { key: "created_at", label: "Date added", type: "date", width: "100px" },
  { key: "state", label: "State", type: "state", width: "auto" },
  { key: "suburb", label: "Suburb", type: "text", width: "12%" },
  { key: "street", label: "Street", type: "text", width: "16%" },
  { key: "name", label: "Name", type: "text", width: "12%" },
  { key: "email", label: "Email", type: "email", width: "16%" },
  { key: "phone", label: "Phone", type: "tel", width: "auto" },
  { key: "active", label: "Active", type: "activeCheck", width: "52px" },
  { key: "reminder_1_sent_at", label: "1", type: "reminderSent", width: "36px" },
  { key: "reminder_2_sent_at", label: "2", type: "reminderSent", width: "36px" },
  { key: "reminder_3_sent_at", label: "3", type: "reminderSent", width: "36px" },
  { key: "reminder_4_sent_at", label: "4", type: "reminderSent", width: "36px" },
  { key: "contact", label: "Contact", type: "contactCheck", width: "68px" },
];

const cellBorder = `1px solid ${GRID_LINE}`;

const thStyle = {
  background: HEADER_BG,
  color: MONUMENT,
  fontSize: "0.78rem",
  fontWeight: 700,
  textAlign: "left",
  padding: "6px 8px",
  border: cellBorder,
  whiteSpace: "nowrap",
  position: "sticky",
  top: 0,
  zIndex: 1,
};

const tdStyle = {
  padding: 0,
  border: cellBorder,
  background: WHITE,
  verticalAlign: "middle",
};

const cellTextStyle = {
  padding: "6px 8px",
  fontSize: "0.85rem",
  color: MONUMENT,
  boxSizing: "border-box",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};

const checkCellStyle = {
  ...tdStyle,
  textAlign: "center",
  padding: "4px 2px",
};

const modalInputStyle = {
  width: "100%",
  padding: "10px 12px",
  borderRadius: "8px",
  border: "none",
  fontSize: "1rem",
  color: MONUMENT,
  background: WHITE,
  boxSizing: "border-box",
};

function formatQuoteDateAdded(value) {
  if (!value) return "";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function formatQuoteDateTime(value) {
  if (!value) return "";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const time = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;
  return `${formatQuoteDateAdded(value)} ${time}`;
}

function quoteFromApi(q) {
  const stateRaw = String(q?.state ?? "").trim().toUpperCase();
  return {
    created_at: q.created_at || null,
    state: STATE_OPTIONS.includes(stateRaw) ? stateRaw : stateRaw,
    suburb: q.suburb || "",
    street: q.street || "",
    name: q.name || "",
    email: q.email || "",
    phone: q.phone || "",
    active: q.active !== false,
    contact: q.contact === true,
    reminder_1_sent_at: q.reminder_1_sent_at || null,
    reminder_2_sent_at: q.reminder_2_sent_at || null,
    reminder_3_sent_at: q.reminder_3_sent_at || null,
    reminder_4_sent_at: q.reminder_4_sent_at || null,
  };
}

/** Keep the current row order. New quotes go on top; checkboxes never reshuffle. */
function mergeQuoteListPreservingOrder(prev, incoming) {
  const byId = new Map((incoming || []).map((q) => [q.id, q]));
  const kept = [];
  const seen = new Set();
  for (const q of prev || []) {
    const next = byId.get(q.id);
    if (!next) continue;
    kept.push(next);
    seen.add(q.id);
  }
  const added = [];
  for (const q of incoming || []) {
    if (!seen.has(q.id)) added.push(q);
  }
  return [...added, ...kept];
}

function quoteMatchesSearch(value, query) {
  const raw = String(query || "").trim();
  if (!raw) return true;
  const lower = raw.toLowerCase();
  const digits = raw.replace(/\D/g, "");
  const name = String(value?.name || "").toLowerCase();
  const email = String(value?.email || "").toLowerCase();
  const street = String(value?.street || "").toLowerCase();
  const suburb = String(value?.suburb || "").toLowerCase();
  const state = String(value?.state || "").toLowerCase();
  const phone = String(value?.phone || "");
  const phoneDigits = phone.replace(/\D/g, "");
  const address = [street, suburb, state].filter(Boolean).join(" ");
  if (name.includes(lower) || email.includes(lower) || street.includes(lower) || suburb.includes(lower) || state.includes(lower) || address.includes(lower) || phone.toLowerCase().includes(lower)) {
    return true;
  }
  if (digits.length >= 2 && phoneDigits.includes(digits)) return true;
  return false;
}

function quoteHotlistButtonStyle() {
  const saved = buildSavedButtonStyle(QUOTE_HOTLIST_BUTTON_ID, true);
  const fallback = {
    background: MONUMENT,
    color: PAGE_TEXT,
    border: `1px solid ${MONUMENT}`,
    borderRadius: "6px",
    fontWeight: 600,
  };
  return {
    ...(saved || fallback),
    width: "auto",
    minWidth: "110px",
    height: "auto",
    padding: "4px 8px",
    fontSize: (saved && saved.fontSize) || "0.75rem",
    cursor: "pointer",
    whiteSpace: "nowrap",
    boxSizing: "border-box",
    lineHeight: 1.2,
  };
}

function quoteListDeleteButtonStyle() {
  return {
    ...quoteHotlistButtonStyle(),
    background: STREAM.qldRed,
    color: PAGE_TEXT,
    border: `1px solid ${STREAM.qldRed}`,
  };
}

function quoteModalDeleteButtonStyle() {
  const saved = buildSavedButtonStyle(QUOTE_DELETE_BUTTON_ID, true);
  const fallback = {
    background: MONUMENT,
    color: PAGE_TEXT,
    border: "none",
    borderRadius: "10px",
    fontWeight: 500,
  };
  return {
    ...(saved || fallback),
    width: "auto",
    height: "auto",
    padding: "10px 20px",
    fontSize: "1rem",
    cursor: "pointer",
    whiteSpace: "nowrap",
    boxSizing: "border-box",
  };
}

function QuoteSheetRow({ value, disabled, onActiveChange, onContactChange, trailing, onRowClick }) {
  const stateValue = STATE_OPTIONS.includes(String(value.state || "").trim().toUpperCase())
    ? String(value.state).trim().toUpperCase()
    : "";
  return (
    <tr
      className="quote-sheet-row"
      onClick={disabled ? undefined : onRowClick}
    >
      {COLS.map((col) => {
        if (col.type === "date") {
          return (
            <td
              key={col.key}
              style={{
                ...tdStyle,
                ...cellTextStyle,
                minWidth: 100,
              }}
            >
              {formatQuoteDateAdded(value.created_at)}
            </td>
          );
        }
        if (col.type === "state") {
          return (
            <td
              key={col.key}
              style={{
                ...tdStyle,
                ...cellTextStyle,
                width: "1%",
                whiteSpace: "nowrap",
                fontWeight: stateValue ? 700 : 400,
                color: stateValue ? MONUMENT : UI.textMuted,
              }}
            >
              {stateValue || "—"}
            </td>
          );
        }
        if (col.type === "activeCheck") {
          return (
            <td key={col.key} style={checkCellStyle} onClick={(e) => e.stopPropagation()}>
              <input
                type="checkbox"
                checked={value.active !== false}
                disabled={disabled}
                aria-label="Active"
                onChange={(e) => onActiveChange?.(e.target.checked)}
              />
            </td>
          );
        }
        if (col.type === "contactCheck") {
          return (
            <td key={col.key} style={checkCellStyle} onClick={(e) => e.stopPropagation()}>
              <input
                type="checkbox"
                checked={value.contact === true}
                disabled={disabled}
                aria-label="Contact"
                onChange={(e) => onContactChange?.(e.target.checked)}
              />
            </td>
          );
        }
        if (col.type === "reminderSent") {
          const sentAt = value[col.key];
          const sent = Boolean(sentAt);
          const n = Number(String(col.key).replace(/\D/g, "")) || 1;
          return (
            <td key={col.key} style={checkCellStyle}>
              <input
                type="checkbox"
                checked={sent}
                disabled
                readOnly
                tabIndex={-1}
                aria-label={sent ? `Reminder ${n} sent` : `Reminder ${n} not sent`}
                title={sent ? `Reminder ${n} sent ${formatQuoteDateTime(sentAt)}` : `Reminder ${n} not sent`}
                style={{ pointerEvents: "none", opacity: 1, cursor: "default", accentColor: MONUMENT }}
              />
            </td>
          );
        }
        return (
          <td
            key={col.key}
            style={{
              ...tdStyle,
              ...cellTextStyle,
              ...(col.width === "auto" ? { width: "1%", whiteSpace: "nowrap" } : null),
            }}
            title={value[col.key] || ""}
          >
            {value[col.key] || ""}
          </td>
        );
      })}
      {trailing ? (
        <td
          style={{ ...tdStyle, padding: "4px 6px 4px 4px", whiteSpace: "nowrap", width: "1%" }}
          onClick={(e) => e.stopPropagation()}
        >
          {trailing}
        </td>
      ) : null}
    </tr>
  );
}

/** Sales-only quotes (projects with status Quote) — Excel-style rows; drop PDF to add. */
export default function NewPage() {
  const { isAdmin } = useToolsAccess();
  const searchRef = useRef(null);
  const [quotes, setQuotes] = useState([]);
  const [edits, setEdits] = useState({});
  const [searchQuery, setSearchQuery] = useState("");
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [addressForm, setAddressForm] = useState({ state: "", street: "", suburb: "" });
  const [clientModalOpen, setClientModalOpen] = useState(false);
  const [clientForm, setClientForm] = useState({ clientName: "", email: "", phone: "" });
  const [editingQuoteId, setEditingQuoteId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState(null);
  const [savingAction, setSavingAction] = useState(null);
  const [error, setError] = useState(null);
  const [, setUiButtonStyleRevision] = useState(0);
  const [pdfDragOver, setPdfDragOver] = useState(false);
  const [pdfReading, setPdfReading] = useState(false);
  const [pdfFormOpen, setPdfFormOpen] = useState(false);
  const [pdfForm, setPdfForm] = useState(emptyPdfQuoteForm);
  const [pdfAddressPaste, setPdfAddressPaste] = useState("");
  const [pdfFileName, setPdfFileName] = useState("");
  const [pdfHint, setPdfHint] = useState("");

  useEffect(() => {
    void ensureUiButtonStylesLoaded();
    const refresh = () => setUiButtonStyleRevision((n) => n + 1);
    window.addEventListener("sgf-ui-button-styles-change", refresh);
    window.addEventListener("sgf-ui-theme-change", refresh);
    return () => {
      window.removeEventListener("sgf-ui-button-styles-change", refresh);
      window.removeEventListener("sgf-ui-theme-change", refresh);
    };
  }, []);

  const loadQuotes = useCallback(async ({ silent } = {}) => {
    try {
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      const res = await fetch(`${API_URL}/api/quotes`, { headers: getApiHeaders() });
      const data = await res.json().catch(() => []);
      if (!res.ok) throw new Error(data.error || `Failed (${res.status})`);
      const list = Array.isArray(data) ? data : [];
      setQuotes((prev) => (silent ? mergeQuoteListPreservingOrder(prev, list) : list));
      const nextEdits = {};
      for (const q of list) nextEdits[q.id] = quoteFromApi(q);
      setEdits(nextEdits);
    } catch (err) {
      if (!silent) {
        setError(err.message || "Failed to load quotes");
        setQuotes([]);
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadQuotes();
  }, [loadQuotes]);

  useEffect(() => {
    const timer = setInterval(() => {
      void loadQuotes({ silent: true });
    }, 20000);
    return () => clearInterval(timer);
  }, [loadQuotes]);

  const filteredQuotes = useMemo(
    () => quotes.filter((quote) => quoteMatchesSearch(edits[quote.id] || quote, searchQuery)),
    [quotes, edits, searchQuery]
  );

  function cancelQuoteModalFlow() {
    setClientModalOpen(false);
    setClientForm({ clientName: "", email: "", phone: "" });
    setAddressModalOpen(false);
    setEditingQuoteId(null);
    setAddressForm({ state: "", street: "", suburb: "" });
  }

  function openEmptyPdfQuoteForm() {
    setPdfForm(emptyPdfQuoteForm());
    setPdfAddressPaste("");
    setPdfFileName("");
    setPdfHint("Fill in the fields and press Add.");
    setPdfFormOpen(true);
  }

  function closePdfQuoteForm() {
    setPdfFormOpen(false);
    setPdfForm(emptyPdfQuoteForm());
    setPdfAddressPaste("");
    setPdfFileName("");
    setPdfHint("");
    setPdfDragOver(false);
  }

  function handlePdfAddressPasteChange(e) {
    const value = e.target.value;
    setPdfAddressPaste(value);

    let street = "";
    let suburb = "";
    let state = "";

    if (value.includes(",")) {
      const parts = value.split(",").map((part) => part.trim()).filter((part) => part);
      if (parts.length > 0) street = parts[0].replace(/[/\\]/g, "_");
      const suburbParts = [];
      for (let i = 1; i < parts.length; i += 1) {
        const derived = deriveStateFromText(parts[i]);
        if (derived) {
          state = derived;
          continue;
        }
        suburbParts.push(parts[i].replace(/[/\\]/g, "_"));
      }
      suburb = suburbParts.join(" ");
      if (!state) state = deriveStateFromText(value);
    } else {
      const parts = value.trim().split(/\s+/);
      if (parts.length >= 2) {
        let stateIndex = -1;
        for (let i = parts.length - 1; i >= 0; i -= 1) {
          const derived = deriveStateFromText(parts[i]);
          if (derived) {
            stateIndex = i;
            state = derived;
            break;
          }
        }
        if (stateIndex > 0) {
          suburb = parts.slice(stateIndex - 1, stateIndex).join(" ").replace(/[/\\]/g, "_");
          street = parts.slice(0, stateIndex - 1).join(" ").replace(/[/\\]/g, "_");
        } else {
          suburb = parts.slice(-1)[0].replace(/[/\\]/g, "_");
          street = parts.slice(0, -1).join(" ").replace(/[/\\]/g, "_");
          state = deriveStateFromText(value);
        }
      } else {
        street = value.replace(/[/\\]/g, "_");
        state = deriveStateFromText(value);
      }
    }

    setPdfForm((prev) => ({
      ...prev,
      street,
      suburb: cleanQuoteSuburb(suburb),
      state,
    }));
  }

  async function handlePdfFile(file) {
    if (!file) return;
    const isPdf =
      String(file.type || "").toLowerCase() === "application/pdf" ||
      String(file.name || "").toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      alert("Please drop a PDF file.");
      return;
    }
    try {
      setPdfReading(true);
      const found = await extractQuoteDetailsFromPdf(file);
      const stateRaw = String(found.state || "").trim().toUpperCase();
      setPdfForm({
        dateAdded: found.dateAdded || todayDateAdded(),
        name: found.name || "",
        email: found.email || "",
        phone: formatQuotePhoneDisplay(found.phone || ""),
        street: found.street || "",
        suburb: found.suburb || "",
        state: STATE_OPTIONS.includes(stateRaw) ? stateRaw : stateRaw,
      });
      setPdfAddressPaste("");
      setPdfFileName(found.fileName || file.name || "");
      const hasAny =
        found.name || found.email || found.phone || found.street || found.suburb || found.state || found.dateAdded;
      setPdfHint(
        hasAny
          ? "Here’s what I think I found — edit anything before adding."
          : "Couldn’t read much from this PDF — edit the fields and press Add."
      );
      setPdfFormOpen(true);
    } catch (err) {
      console.error(err);
      setPdfForm(emptyPdfQuoteForm());
      setPdfAddressPaste("");
      setPdfFileName(file.name || "");
      setPdfHint("Couldn’t read this PDF — edit the fields and press Add.");
      setPdfFormOpen(true);
    } finally {
      setPdfReading(false);
      setPdfDragOver(false);
    }
  }

  function handlePdfDragOver(e) {
    e.preventDefault();
    e.stopPropagation();
    setPdfDragOver(true);
  }

  function handlePdfDragLeave(e) {
    e.preventDefault();
    e.stopPropagation();
    setPdfDragOver(false);
  }

  function handlePdfDrop(e) {
    e.preventDefault();
    e.stopPropagation();
    setPdfDragOver(false);
    const file = e.dataTransfer?.files?.[0];
    void handlePdfFile(file);
  }

  async function handleAddQuoteFromPdfForm() {
    const state = String(pdfForm.state || "").trim().toUpperCase();
    const street = String(pdfForm.street || "").trim();
    const suburb = String(pdfForm.suburb || "").trim();
    const name = String(pdfForm.name || "").trim();
    const email = String(pdfForm.email || "").trim();
    const phone = String(pdfForm.phone || "").replace(/\D/g, "");
    const dateAdded = String(pdfForm.dateAdded || "").trim();

    if (!street) {
      alert("Please enter street");
      return;
    }
    if (!suburb) {
      alert("Please enter suburb");
      return;
    }
    if (!STATE_OPTIONS.includes(state)) {
      alert("Please select state (VIC or QLD)");
      return;
    }

    try {
      setSavingId("new");
      setError(null);
      const res = await fetch(`${API_URL}/api/quotes`, {
        method: "POST",
        headers: getApiHeaders(),
        body: JSON.stringify({
          state,
          street,
          suburb,
          name,
          email,
          phone,
          active: true,
          contact: false,
          created_at: dateAdded || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Failed (${res.status})`);
      const row = {
        ...data,
        state: data.state || state,
        street: data.street || street,
        suburb: data.suburb || suburb,
        name: data.name || name,
        email: data.email || email,
        phone: data.phone || phone,
      };
      const normalised = quoteFromApi(row);
      if (row.id != null) {
        setQuotes((prev) => [row, ...prev.filter((q) => q.id !== row.id)]);
        setEdits((prev) => ({ ...prev, [row.id]: normalised }));
      }
      closePdfQuoteForm();
    } catch (err) {
      alert(err.message || "Failed to add quote");
    } finally {
      setSavingId(null);
    }
  }

  function openEditQuote(quoteId) {
    const q = edits[quoteId] || emptyQuote();
    setEditingQuoteId(quoteId);
    setAddressForm({
      state: String(q.state || "").trim().toUpperCase(),
      street: q.street || "",
      suburb: q.suburb || "",
    });
    setClientForm({
      clientName: q.name || "",
      email: q.email || "",
      phone: q.phone || "",
    });
    setAddressModalOpen(true);
  }

  function handleConfirmAddress() {
    const state = String(addressForm.state || "").trim().toUpperCase();
    const street = String(addressForm.street || "").trim();
    const suburb = String(addressForm.suburb || "").trim();
    if (!street) {
      alert("Please enter street");
      return;
    }
    if (!suburb) {
      alert("Please enter suburb");
      return;
    }
    if (!STATE_OPTIONS.includes(state)) {
      alert("Please select state (VIC or QLD)");
      return;
    }
    setAddressForm({ state, street, suburb });
    setAddressModalOpen(false);
    setClientModalOpen(true);
  }

  function handleClientModalBack() {
    setClientModalOpen(false);
    setAddressModalOpen(true);
  }

  async function handleClientModalNext() {
    if (editingQuoteId == null) return;
    const state = String(addressForm.state || "").trim().toUpperCase();
    const street = String(addressForm.street || "").trim();
    const suburb = String(addressForm.suburb || "").trim();
    const name = String(clientForm.clientName || "").trim();
    const email = String(clientForm.email || "").trim();
    const phone = String(clientForm.phone || "").replace(/\D/g, "");
    if (!street || !suburb || !STATE_OPTIONS.includes(state)) {
      alert("Address is incomplete. Please go back and check State, Street and Suburb.");
      return;
    }

    const existing = edits[editingQuoteId] || emptyQuote();

    try {
      setSavingId(editingQuoteId);
      setError(null);
      const payload = {
        ...existing,
        state,
        street,
        suburb,
        name,
        email,
        phone,
      };
      const res = await fetch(`${API_URL}/api/quotes/${editingQuoteId}`, {
        method: "PUT",
        headers: getApiHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Failed (${res.status})`);
      const row = {
        ...data,
        state: data.state || state,
        street: data.street || street,
        suburb: data.suburb || suburb,
        name: data.name || name,
        email: data.email || email,
        phone: data.phone || phone,
      };
      const normalised = quoteFromApi(row);
      if (row.id != null) {
        setQuotes((prev) => prev.map((q) => (q.id === row.id ? row : q)));
        setEdits((prev) => ({ ...prev, [row.id]: normalised }));
      }
      cancelQuoteModalFlow();
    } catch (err) {
      alert(err.message || "Failed to update quote");
    } finally {
      setSavingId(null);
    }
  }

  async function handleAddToHotlist(id) {
    const row = edits[id];
    const label = [row?.suburb, row?.street, row?.name].filter(Boolean).join(" · ") || "this quote";
    if (!window.confirm(`Add “${label}” to Hotlist?`)) return;
    try {
      setSavingId(id);
      setSavingAction("hotlist");
      setError(null);
      const res = await fetch(`${API_URL}/api/quotes/${id}/add-to-hotlist`, {
        method: "POST",
        headers: getApiHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Failed (${res.status})`);
      setQuotes((prev) => prev.filter((q) => q.id !== id));
      setEdits((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    } catch (err) {
      alert(err.message || "Failed to add quote to hotlist");
    } finally {
      setSavingId(null);
      setSavingAction(null);
    }
  }

  async function handleDeleteQuote(id) {
    const row = edits[id];
    const label = [row?.suburb, row?.street, row?.name].filter(Boolean).join(" · ") || "this quote";
    if (!window.confirm(`Delete “${label}”? This cannot be undone.`)) return;
    try {
      setSavingId(id);
      setSavingAction("delete");
      setError(null);
      const res = await fetch(`${API_URL}/api/quotes/${id}`, {
        method: "DELETE",
        headers: getApiHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Failed (${res.status})`);
      setQuotes((prev) => prev.filter((q) => q.id !== id));
      setEdits((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      cancelQuoteModalFlow();
    } catch (err) {
      alert(err.message || "Failed to delete quote");
    } finally {
      setSavingId(null);
      setSavingAction(null);
    }
  }

  async function handleToggleQuoteActive(id, nextActive) {
    const previous = edits[id]?.active !== false;
    setEdits((prev) => ({
      ...prev,
      [id]: { ...(prev[id] || emptyQuote()), active: nextActive },
    }));
    setQuotes((prev) => prev.map((q) => (q.id === id ? { ...q, active: nextActive } : q)));
    try {
      const res = await fetch(`${API_URL}/api/quotes/${id}/active`, {
        method: "PUT",
        headers: getApiHeaders(),
        body: JSON.stringify({ active: nextActive }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Failed (${res.status})`);
      const normalised = quoteFromApi(data);
      setEdits((prev) => ({ ...prev, [id]: { ...(prev[id] || emptyQuote()), ...normalised } }));
      setQuotes((prev) => prev.map((q) => (q.id === id ? { ...q, active: normalised.active } : q)));
    } catch (err) {
      setEdits((prev) => ({
        ...prev,
        [id]: { ...(prev[id] || emptyQuote()), active: previous },
      }));
      setQuotes((prev) => prev.map((q) => (q.id === id ? { ...q, active: previous } : q)));
      alert(err.message || "Failed to update Active");
    }
  }

  async function handleToggleQuoteContact(id, nextContact) {
    const previous = edits[id]?.contact === true;
    setEdits((prev) => ({
      ...prev,
      [id]: { ...(prev[id] || emptyQuote()), contact: nextContact },
    }));
    setQuotes((prev) => prev.map((q) => (q.id === id ? { ...q, contact: nextContact } : q)));
    try {
      const res = await fetch(`${API_URL}/api/quotes/${id}/contact`, {
        method: "PUT",
        headers: getApiHeaders(),
        body: JSON.stringify({ contact: nextContact }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Failed (${res.status})`);
      const normalised = quoteFromApi(data);
      setEdits((prev) => ({ ...prev, [id]: { ...(prev[id] || emptyQuote()), ...normalised } }));
      setQuotes((prev) => prev.map((q) => (q.id === id ? { ...q, contact: normalised.contact } : q)));
    } catch (err) {
      setEdits((prev) => ({
        ...prev,
        [id]: { ...(prev[id] || emptyQuote()), contact: previous },
      }));
      setQuotes((prev) => prev.map((q) => (q.id === id ? { ...q, contact: previous } : q)));
      alert(err.message || "Failed to update Contact");
    }
  }

  const busy = savingId === "new" || (editingQuoteId != null && savingId === editingQuoteId);

  return (
    <>
      <style>{`
        .project-list-page tr.quote-sheet-row {
          cursor: pointer;
        }
        .project-list-page tr.quote-sheet-row:hover td {
          background: ${STREAM.vicBlue} !important;
        }
      `}</style>
      <SalesPageLayout title="Quotes" contentStyle={{ gap: "12px", overflow: "hidden" }}>
          <div
            style={{
              display: "flex",
              gap: "12px",
              alignItems: "flex-start",
              flexShrink: 0,
            }}
          >
            <div
              role="button"
              tabIndex={0}
              aria-label="Drop a quote PDF here"
              onClick={() => {
                if (!pdfReading && !busy) openEmptyPdfQuoteForm();
              }}
              onKeyDown={(e) => {
                if ((e.key === "Enter" || e.key === " ") && !pdfReading && !busy) {
                  e.preventDefault();
                  openEmptyPdfQuoteForm();
                }
              }}
              onDragEnter={handlePdfDragOver}
              onDragOver={handlePdfDragOver}
              onDragLeave={handlePdfDragLeave}
              onDrop={handlePdfDrop}
              style={{
                width: PDF_DROP_ZONE_WIDTH,
                height: PDF_DROP_ZONE_HEIGHT,
                borderRadius: "12px",
                border: `2px dashed ${pdfDragOver ? MONUMENT : GRID_LINE}`,
                background: pdfDragOver ? "#f0f2f4" : WHITE,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: "4px",
                padding: "10px",
                boxSizing: "border-box",
                textAlign: "center",
                color: MONUMENT,
                transition: "border-color 0.15s, background 0.15s",
                cursor: pdfReading || busy ? "default" : "pointer",
                opacity: pdfReading || busy ? 0.7 : 1,
                userSelect: "none",
                flexShrink: 0,
              }}
            >
              <div style={{ fontSize: "0.82rem", fontWeight: 700, lineHeight: 1.2 }}>
                {pdfReading ? "Reading…" : "Drop PDF"}
              </div>
              <div style={{ fontSize: "0.7rem", color: UI.textMuted, lineHeight: 1.25 }}>
                {pdfReading ? "Scanning quote" : "or click to add"}
              </div>
            </div>
            <input
              ref={searchRef}
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, email, address or phone"
              style={{
                width: "25%",
                maxWidth: "25%",
                minWidth: 0,
                padding: "10px 12px",
                borderRadius: "8px",
                border: `1px solid ${GRID_LINE}`,
                fontSize: "1rem",
                background: WHITE,
                color: MONUMENT,
                boxSizing: "border-box",
                alignSelf: "flex-start",
              }}
              autoComplete="off"
            />
          </div>

          {loading ? (
            <div style={{ fontSize: "1rem" }}>Loading…</div>
          ) : error ? (
            <div style={{ color: "#cc3333", fontSize: "1rem" }}>Error: {error}</div>
          ) : (
            <div
              className="project-list-scroll"
              style={{
                flex: 1,
                minHeight: 0,
                overflow: "auto",
                border: cellBorder,
                background: WHITE,
                borderRadius: "4px",
              }}
            >
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  tableLayout: "auto",
                }}
              >
                <colgroup>
                  {COLS.map((col) => (
                    <col
                      key={col.key}
                      style={col.width && col.width !== "auto" ? { width: col.width } : { width: "1%" }}
                    />
                  ))}
                  <col style={{ width: "1%" }} />
                </colgroup>
                <thead>
                  <tr>
                    {COLS.map((col) => (
                      <th
                        key={col.key}
                        style={{
                          ...thStyle,
                          textAlign:
                            col.type === "activeCheck" ||
                            col.type === "contactCheck" ||
                            col.type === "reminderSent"
                              ? "center"
                              : "left",
                          ...(col.width === "auto" ? { width: "1%", whiteSpace: "nowrap" } : null),
                        }}
                        title={col.type === "reminderSent" ? `Reminder ${col.label}` : undefined}
                      >
                        {col.label}
                      </th>
                    ))}
                    <th style={{ ...thStyle, textAlign: "center", width: "1%", whiteSpace: "nowrap" }}> </th>
                  </tr>
                </thead>
                <tbody>
                  {quotes.length === 0 ? (
                    <tr>
                      <td
                        colSpan={COLS.length + 1}
                        style={{
                          ...tdStyle,
                          padding: "12px 8px",
                          color: UI.textMuted,
                          fontSize: "0.9rem",
                        }}
                      >
                        No quotes yet — drop a PDF to add one.
                      </td>
                    </tr>
                  ) : filteredQuotes.length === 0 ? (
                    <tr>
                      <td
                        colSpan={COLS.length + 1}
                        style={{
                          ...tdStyle,
                          padding: "12px 8px",
                          color: UI.textMuted,
                          fontSize: "0.9rem",
                        }}
                      >
                        No matching quotes.
                      </td>
                    </tr>
                  ) : (
                    filteredQuotes.map((quote) => {
                      const value = edits[quote.id] || emptyQuote();
                      const rowBusy = savingId === quote.id;
                      return (
                        <QuoteSheetRow
                          key={quote.id}
                          value={value}
                          disabled={busy || rowBusy}
                          onActiveChange={(checked) => handleToggleQuoteActive(quote.id, checked)}
                          onContactChange={(checked) => handleToggleQuoteContact(quote.id, checked)}
                          onRowClick={() => openEditQuote(quote.id)}
                          trailing={
                            <div style={{ display: "flex", gap: "6px", alignItems: "center", justifyContent: "flex-start" }}>
                              <button
                                type="button"
                                disabled={busy || rowBusy}
                                onClick={() => handleAddToHotlist(quote.id)}
                                style={{
                                  ...quoteHotlistButtonStyle(),
                                  opacity: busy || rowBusy ? 0.6 : 1,
                                  cursor: busy || rowBusy ? "default" : "pointer",
                                }}
                              >
                                {rowBusy && savingAction === "hotlist" ? "Adding…" : "Add to Hotlist"}
                              </button>
                              {isAdmin ? (
                                <button
                                  type="button"
                                  disabled={busy || rowBusy}
                                  onClick={() => handleDeleteQuote(quote.id)}
                                  style={{
                                    ...quoteListDeleteButtonStyle(),
                                    opacity: busy || rowBusy ? 0.6 : 1,
                                    cursor: busy || rowBusy ? "default" : "pointer",
                                  }}
                                >
                                  {rowBusy && savingAction === "delete" ? "Deleting…" : "Delete"}
                                </button>
                              ) : null}
                            </div>
                          }
                        />
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
      </SalesPageLayout>

      {pdfFormOpen ? (
        <ModalBackdrop>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pdf-quote-form-title"
            style={{
              background: SECTION_GREY,
              borderRadius: "18px",
              padding: "32px",
              width: "90%",
              maxWidth: "520px",
              maxHeight: "85vh",
              overflow: "auto",
              boxShadow: "0 4px 24px rgba(0,0,0,0.2)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2
              id="pdf-quote-form-title"
              style={{
                fontSize: "1.5rem",
                fontWeight: 600,
                marginTop: 0,
                marginBottom: "8px",
                color: MONUMENT,
              }}
            >
              Add quote
            </h2>
            <p style={{ margin: "0 0 20px 0", fontSize: "0.9rem", color: UI.textMuted }}>
              {pdfHint || "Edit the fields and press Add."}
              {pdfFileName ? ` (${pdfFileName})` : ""}
            </p>

            <div style={{ marginBottom: "14px", display: "flex", gap: "12px", alignItems: "flex-end" }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <label style={{ display: "block", fontSize: "0.9rem", color: UI.textMuted, marginBottom: "6px" }}>
                  Name
                </label>
                <input
                  type="text"
                  value={pdfForm.name}
                  disabled={busy}
                  onChange={(e) => setPdfForm((prev) => ({ ...prev, name: e.target.value }))}
                  style={modalInputStyle}
                  autoComplete="off"
                />
              </div>
              <div style={{ flex: "0 0 auto" }}>
                <label style={{ display: "block", fontSize: "0.9rem", color: UI.textMuted, marginBottom: "6px" }}>
                  Phone
                </label>
                <input
                  type="tel"
                  value={pdfForm.phone}
                  disabled={busy}
                  onChange={(e) =>
                    setPdfForm((prev) => ({
                      ...prev,
                      phone: formatQuotePhoneDisplay(e.target.value),
                    }))
                  }
                  style={{
                    ...modalInputStyle,
                    width: "14ch",
                    minWidth: "14ch",
                  }}
                  autoComplete="off"
                />
              </div>
            </div>

            <div style={{ marginBottom: "14px", display: "flex", gap: "12px", alignItems: "flex-end" }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <label style={{ display: "block", fontSize: "0.9rem", color: UI.textMuted, marginBottom: "6px" }}>
                  Email
                </label>
                <input
                  type="email"
                  value={pdfForm.email}
                  disabled={busy}
                  onChange={(e) => setPdfForm((prev) => ({ ...prev, email: e.target.value }))}
                  style={modalInputStyle}
                  autoComplete="off"
                />
              </div>
              <div style={{ flex: "0 0 auto" }}>
                <label style={{ display: "block", fontSize: "0.9rem", color: UI.textMuted, marginBottom: "6px" }}>
                  Date added
                </label>
                <input
                  type="text"
                  value={pdfForm.dateAdded}
                  disabled={busy}
                  placeholder="dd/mm/yyyy"
                  onChange={(e) => setPdfForm((prev) => ({ ...prev, dateAdded: e.target.value }))}
                  style={{
                    ...modalInputStyle,
                    width: "14ch",
                    minWidth: "14ch",
                  }}
                  autoComplete="off"
                />
              </div>
            </div>

            <div style={{ marginBottom: "16px" }}>
              <label
                style={{
                  display: "block",
                  fontSize: "0.95rem",
                  marginBottom: "10px",
                  fontWeight: 500,
                  color: "var(--sgf-text-primary)",
                }}
              >
                Paste address (optional)
              </label>
              <input
                type="text"
                value={pdfAddressPaste}
                disabled={busy}
                placeholder="e.g. 12 Ocean Ave, Bondi, QLD 2026"
                onChange={handlePdfAddressPasteChange}
                style={{
                  ...modalInputStyle,
                  border: "1px dashed #aaa",
                  background: "#f6f6f7",
                  marginBottom: "2px",
                }}
                autoComplete="off"
              />
              <small style={{ color: UI.textMuted }}>
                You can paste an address to fill below, or just type in the boxes.
              </small>
            </div>

            <div style={{ marginBottom: "16px" }}>
              <label style={{ display: "block", fontSize: "0.9rem", color: UI.textMuted, marginBottom: "6px" }}>
                Street
              </label>
              <input
                type="text"
                value={pdfForm.street}
                disabled={busy}
                onChange={(e) =>
                  setPdfForm((prev) => ({
                    ...prev,
                    street: e.target.value.replace(/[/\\]/g, "_"),
                  }))
                }
                style={modalInputStyle}
                autoComplete="off"
              />
            </div>

            <div style={{ marginBottom: "16px", display: "flex", gap: "12px" }}>
              <div style={{ flex: 3 }}>
                <label style={{ display: "block", fontSize: "0.9rem", color: UI.textMuted, marginBottom: "6px" }}>
                  Suburb
                </label>
                <input
                  type="text"
                  value={pdfForm.suburb}
                  disabled={busy}
                  onChange={(e) =>
                    setPdfForm((prev) => ({
                      ...prev,
                      suburb: cleanQuoteSuburb(e.target.value.replace(/[/\\]/g, "_")),
                    }))
                  }
                  onBlur={(e) =>
                    setPdfForm((prev) => ({
                      ...prev,
                      suburb: cleanQuoteSuburb(e.target.value),
                    }))
                  }
                  style={modalInputStyle}
                  autoComplete="off"
                />
              </div>
              <div style={{ flex: 1, minWidth: "110px" }}>
                <label style={{ display: "block", fontSize: "0.9rem", color: UI.textMuted, marginBottom: "6px" }}>
                  State
                </label>
                <select
                  value={STATE_OPTIONS.includes(String(pdfForm.state || "").toUpperCase())
                    ? String(pdfForm.state).toUpperCase()
                    : ""}
                  disabled={busy}
                  onChange={(e) => setPdfForm((prev) => ({ ...prev, state: e.target.value }))}
                  style={{
                    ...modalInputStyle,
                    color: pdfForm.state ? MONUMENT : UI.textMuted,
                    cursor: "pointer",
                  }}
                >
                  <option value="">Select…</option>
                  {STATE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "12px", marginTop: "24px" }}>
              <button
                type="button"
                onClick={closePdfQuoteForm}
                disabled={busy}
                style={{
                  background: UI.inputBg,
                  color: MONUMENT,
                  border: "none",
                  borderRadius: "10px",
                  padding: "10px 20px",
                  fontSize: "1rem",
                  fontWeight: 500,
                  cursor: busy ? "default" : "pointer",
                  opacity: busy ? 0.6 : 1,
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAddQuoteFromPdfForm}
                disabled={busy}
                style={{
                  background: MONUMENT,
                  color: PAGE_TEXT,
                  border: "none",
                  borderRadius: "10px",
                  padding: "10px 20px",
                  fontSize: "1rem",
                  fontWeight: 500,
                  cursor: busy ? "default" : "pointer",
                  opacity: busy ? 0.6 : 1,
                }}
              >
                {savingId === "new" ? "Adding…" : "Add"}
              </button>
            </div>
          </div>
        </ModalBackdrop>
      ) : null}

      {addressModalOpen ? (
        <ModalBackdrop>
          <div
            role="dialog"
            aria-modal="true"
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
                marginBottom: "8px",
                color: MONUMENT,
              }}
            >
              Edit quote address
            </h2>

            <div style={{ marginBottom: "16px" }}>
              <label style={{ display: "block", fontSize: "0.9rem", color: UI.textMuted, marginBottom: "6px" }}>
                State
              </label>
              <select
                value={STATE_OPTIONS.includes(String(addressForm.state || "").toUpperCase())
                  ? String(addressForm.state).toUpperCase()
                  : ""}
                onChange={(e) => setAddressForm((prev) => ({ ...prev, state: e.target.value }))}
                style={{
                  ...modalInputStyle,
                  color: addressForm.state ? MONUMENT : UI.textMuted,
                  cursor: "pointer",
                }}
              >
                <option value="">Select…</option>
                {STATE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ marginBottom: "16px" }}>
              <label style={{ display: "block", fontSize: "0.9rem", color: UI.textMuted, marginBottom: "6px" }}>
                Street
              </label>
              <input
                type="text"
                value={addressForm.street}
                onChange={(e) =>
                  setAddressForm((prev) => ({
                    ...prev,
                    street: e.target.value.replace(/[/\\]/g, "_"),
                  }))
                }
                style={modalInputStyle}
                autoComplete="off"
              />
            </div>

            <div style={{ marginBottom: "16px" }}>
              <label style={{ display: "block", fontSize: "0.9rem", color: UI.textMuted, marginBottom: "6px" }}>
                Suburb
              </label>
              <input
                type="text"
                value={addressForm.suburb}
                onChange={(e) =>
                  setAddressForm((prev) => ({
                    ...prev,
                    suburb: e.target.value.replace(/[/\\]/g, "_"),
                  }))
                }
                style={modalInputStyle}
                autoComplete="off"
              />
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", marginTop: "24px" }}>
              <div>
                {isAdmin && editingQuoteId != null ? (
                  <button
                    type="button"
                    onClick={() => handleDeleteQuote(editingQuoteId)}
                    disabled={busy}
                    style={{
                      ...quoteModalDeleteButtonStyle(),
                      opacity: busy ? 0.6 : 1,
                      cursor: busy ? "default" : "pointer",
                    }}
                  >
                    Delete
                  </button>
                ) : null}
              </div>
              <div style={{ display: "flex", gap: "12px" }}>
                <button
                  type="button"
                  onClick={cancelQuoteModalFlow}
                  disabled={busy}
                  style={{
                    background: UI.inputBg,
                    color: MONUMENT,
                    border: "none",
                    borderRadius: "10px",
                    padding: "10px 20px",
                    fontSize: "1rem",
                    fontWeight: 500,
                    cursor: "pointer",
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmAddress}
                  disabled={busy}
                  style={{
                    background: MONUMENT,
                    color: PAGE_TEXT,
                    border: "none",
                    borderRadius: "10px",
                    padding: "10px 20px",
                    fontSize: "1rem",
                    fontWeight: 500,
                    cursor: "pointer",
                  }}
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </ModalBackdrop>
      ) : null}

      <NewProject2
        isOpen={clientModalOpen}
        onClose={cancelQuoteModalFlow}
        closeOnBackdropClick={false}
        formData={clientForm}
        onFormDataChange={setClientForm}
        onBack={handleClientModalBack}
        onNext={handleClientModalNext}
        onDelete={isAdmin && editingQuoteId != null ? () => handleDeleteQuote(editingQuoteId) : undefined}
        deleteDisabled={busy}
        deleteButtonStyle={quoteModalDeleteButtonStyle()}
        nextLabel={editingQuoteId != null && savingId === editingQuoteId ? "Saving…" : "Save"}
      />
    </>
  );
}
