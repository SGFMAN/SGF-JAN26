import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import SalesPageLayout from "../components/SalesPageLayout";
import NewProject from "./NewProject_1_Address";
import NewProject2 from "./NewProject_2_ClientDetails";
import { getApiHeaders } from "../utils/auth";
import { useToolsAccess } from "../hooks/useToolsAccess.js";
import { buildSavedButtonStyle, ensureUiButtonStylesLoaded } from "../utils/uiButtonStyles.js";
import { UI, STREAM } from "../utils/uiThemeTokens.js";

const MONUMENT = UI.textPrimary;
const WHITE = UI.cardBg;
const PAGE_TEXT = UI.pageText;
const GRID_LINE = "#c5c9ce";
const HEADER_BG = "#e8eaed";
const API_URL = "";
const QUOTE_HOTLIST_BUTTON_ID = 3;

const COLS = [
  { key: "created_at", label: "Date added", type: "date", width: "100px" },
  { key: "state", label: "State", type: "state", width: "auto" },
  { key: "suburb", label: "Suburb", type: "text", width: "12%" },
  { key: "street", label: "Street", type: "text", width: "16%" },
  { key: "name", label: "Name", type: "text", width: "12%" },
  { key: "email", label: "Email", type: "email", width: "16%" },
  { key: "phone", label: "Phone", type: "tel", width: "auto" },
];

/** Combined width of removed Active + 1/2/3/4 + Contact columns (keeps other cols spaced the same). */
const SPACER_COL_WIDTH = "264px";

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

function formatDateAdded(value) {
  if (!value) return "";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function enquiryLabel(row) {
  const name = row?.client1_name || row?.name || "";
  return [row?.suburb, row?.street, name].filter(Boolean).join(" · ") || "this enquiry";
}

function enquiryMatchesSearch(row, query) {
  const raw = String(query || "").trim();
  if (!raw) return true;
  const lower = raw.toLowerCase();
  const digits = raw.replace(/\D/g, "");
  const name = String(row?.client1_name || row?.name || "").toLowerCase();
  const email = String(row?.client1_email || row?.email || "").toLowerCase();
  const street = String(row?.street || "").toLowerCase();
  const suburb = String(row?.suburb || "").toLowerCase();
  const state = String(row?.state || "").toLowerCase();
  const phone = String(row?.client1_phone || row?.phone || "");
  const phoneDigits = phone.replace(/\D/g, "");
  const address = [street, suburb, state].filter(Boolean).join(" ");
  if (
    name.includes(lower) ||
    email.includes(lower) ||
    street.includes(lower) ||
    suburb.includes(lower) ||
    state.includes(lower) ||
    address.includes(lower) ||
    phone.toLowerCase().includes(lower)
  ) {
    return true;
  }
  if (digits.length >= 2 && phoneDigits.includes(digits)) return true;
  return false;
}

function enquiryActionButtonStyle() {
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

function enquiryDeleteButtonStyle() {
  return {
    ...enquiryActionButtonStyle(),
    background: STREAM.qldRed,
    color: PAGE_TEXT,
    border: `1px solid ${STREAM.qldRed}`,
  };
}

function EnquirySheetRow({ row, disabled, isAdmin, onAddAddress, onDelete, rowBusy, savingAction }) {
  const name = row.client1_name || row.name || "";
  const email = row.client1_email || row.email || "";
  const phone = row.client1_phone || row.phone || "";
  const state = String(row.state || "").trim().toUpperCase();

  return (
    <tr>
      {COLS.map((col) => {
        if (col.type === "date") {
          return (
            <td key={col.key} style={{ ...tdStyle, ...cellTextStyle, minWidth: 100 }}>
              {formatDateAdded(row.created_at)}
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
                fontWeight: state ? 700 : 400,
                color: state ? MONUMENT : UI.textMuted,
              }}
            >
              {state || "—"}
            </td>
          );
        }
        const value =
          col.key === "name" ? name : col.key === "email" ? email : col.key === "phone" ? phone : row[col.key] || "";
        return (
          <td key={col.key} style={{ ...tdStyle, ...cellTextStyle }}>
            {value || ""}
          </td>
        );
      })}
      <td style={{ ...tdStyle, width: SPACER_COL_WIDTH, minWidth: SPACER_COL_WIDTH, padding: "4px 6px" }}>
        <div style={{ display: "flex", gap: "6px", alignItems: "center", justifyContent: "flex-start" }}>
          <button
            type="button"
            disabled={disabled || rowBusy}
            onClick={onAddAddress}
            style={{
              ...enquiryActionButtonStyle(),
              opacity: disabled || rowBusy ? 0.6 : 1,
              cursor: disabled || rowBusy ? "default" : "pointer",
            }}
          >
            {rowBusy && savingAction === "address" ? "Adding…" : "Add Address"}
          </button>
          {isAdmin ? (
            <button
              type="button"
              disabled={disabled || rowBusy}
              onClick={onDelete}
              style={{
                ...enquiryDeleteButtonStyle(),
                opacity: disabled || rowBusy ? 0.6 : 1,
                cursor: disabled || rowBusy ? "default" : "pointer",
              }}
            >
              {rowBusy && savingAction === "delete" ? "Deleting…" : "Delete"}
            </button>
          ) : null}
        </div>
      </td>
    </tr>
  );
}

export default function Enquiry() {
  const searchRef = useRef(null);
  const { isAdmin } = useToolsAccess();
  const [searchQuery, setSearchQuery] = useState("");
  const [enquiries, setEnquiries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [savingId, setSavingId] = useState(null);
  const [savingAction, setSavingAction] = useState(null);
  const [clientModalOpen, setClientModalOpen] = useState(false);
  const [clientForm, setClientForm] = useState({ clientName: "", email: "", phone: "" });
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [promotingEnquiryId, setPromotingEnquiryId] = useState(null);
  const [addressForm, setAddressForm] = useState({ state: "", street: "", suburb: "" });

  const loadEnquiries = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(`${API_URL}/api/enquiries`, { headers: getApiHeaders() });
      const data = await res.json().catch(() => ([]));
      if (!res.ok) throw new Error(data.error || `Failed (${res.status})`);
      setEnquiries(Array.isArray(data) ? data : []);
    } catch (e) {
      setError(e.message || "Failed to load enquiries");
      setEnquiries([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void ensureUiButtonStylesLoaded();
  }, []);

  useEffect(() => {
    loadEnquiries();
  }, [loadEnquiries]);

  const filtered = useMemo(
    () => enquiries.filter((row) => enquiryMatchesSearch(row, searchQuery)),
    [enquiries, searchQuery]
  );

  function openNewEnquiry() {
    setClientForm({ clientName: "", email: "", phone: "" });
    setClientModalOpen(true);
  }

  function closeClientModal() {
    setClientModalOpen(false);
    setClientForm({ clientName: "", email: "", phone: "" });
  }

  function closeAddressFlow() {
    setAddressModalOpen(false);
    setPromotingEnquiryId(null);
    setAddressForm({ state: "", street: "", suburb: "" });
  }

  function openAddAddress(enquiryId) {
    setPromotingEnquiryId(enquiryId);
    setAddressForm({ state: "", street: "", suburb: "" });
    setAddressModalOpen(true);
  }

  async function handleConfirmAddress() {
    const state = String(addressForm.state || "").trim().toUpperCase();
    const street = String(addressForm.street || "").trim();
    const suburb = String(addressForm.suburb || "").trim();
    if (promotingEnquiryId == null) return;

    try {
      setSavingId(promotingEnquiryId);
      setSavingAction("address");
      setError(null);
      const res = await fetch(`${API_URL}/api/enquiries/${promotingEnquiryId}/address`, {
        method: "PUT",
        headers: getApiHeaders(),
        body: JSON.stringify({ state, street, suburb }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Failed (${res.status})`);
      setEnquiries((prev) => prev.map((row) => (row.id === promotingEnquiryId ? { ...row, ...data } : row)));
      closeAddressFlow();
    } catch (e) {
      alert(e.message || "Failed to add address");
    } finally {
      setSavingId(null);
      setSavingAction(null);
    }
  }

  async function handleDeleteEnquiry(id) {
    const row = enquiries.find((e) => e.id === id);
    const label = enquiryLabel(row);
    if (!window.confirm(`Delete “${label}”? This cannot be undone.`)) return;
    try {
      setSavingId(id);
      setSavingAction("delete");
      setError(null);
      const res = await fetch(`${API_URL}/api/enquiries/${id}`, {
        method: "DELETE",
        headers: getApiHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Failed (${res.status})`);
      setEnquiries((prev) => prev.filter((row) => row.id !== id));
      if (promotingEnquiryId === id) closeAddressFlow();
    } catch (e) {
      alert(e.message || "Failed to delete enquiry");
    } finally {
      setSavingId(null);
      setSavingAction(null);
    }
  }

  async function handleSaveEnquiry() {
    const client1_name = String(clientForm.clientName || "").trim();
    const client1_email = String(clientForm.email || "").trim();
    const client1_phone = String(clientForm.phone || "").replace(/\D/g, "");
    try {
      setBusy(true);
      setError(null);
      const res = await fetch(`${API_URL}/api/enquiries`, {
        method: "POST",
        headers: getApiHeaders(),
        body: JSON.stringify({
          client1_name,
          client1_email,
          client1_phone,
          name: client1_name,
          email: client1_email,
          phone: client1_phone,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Failed (${res.status})`);
      setEnquiries((prev) => [data, ...prev.filter((row) => row.id !== data.id)]);
      closeClientModal();
    } catch (e) {
      alert(e.message || "Failed to create enquiry");
    } finally {
      setBusy(false);
    }
  }

  const addressBusy = savingAction === "address" && savingId != null;

  return (
    <>
      <SalesPageLayout title="Enquiry" contentStyle={{ gap: "12px", overflow: "hidden" }}>
        <div
          style={{
            display: "flex",
            gap: "12px",
            alignItems: "center",
            flexShrink: 0,
          }}
        >
          <input
            ref={searchRef}
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name, email, address or phone"
            style={{
              flex: 1,
              minWidth: 0,
              padding: "10px 12px",
              borderRadius: "8px",
              border: `1px solid ${GRID_LINE}`,
              fontSize: "1rem",
              background: WHITE,
              color: MONUMENT,
              boxSizing: "border-box",
            }}
            autoComplete="off"
          />
          <button
            type="button"
            disabled={busy || addressBusy || addressModalOpen}
            onClick={openNewEnquiry}
            style={{
              background: MONUMENT,
              color: PAGE_TEXT,
              border: "none",
              borderRadius: "10px",
              padding: "10px 20px",
              fontSize: "1rem",
              fontWeight: 500,
              cursor: busy || addressBusy || addressModalOpen ? "default" : "pointer",
              opacity: busy || addressBusy || addressModalOpen ? 0.6 : 1,
              whiteSpace: "nowrap",
              flexShrink: 0,
            }}
          >
            New Enquiry
          </button>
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
                <col style={{ width: SPACER_COL_WIDTH }} />
              </colgroup>
              <thead>
                <tr>
                  {COLS.map((col) => (
                    <th
                      key={col.key}
                      style={{
                        ...thStyle,
                        textAlign: "left",
                        ...(col.width === "auto" ? { width: "1%", whiteSpace: "nowrap" } : null),
                      }}
                    >
                      {col.label}
                    </th>
                  ))}
                  <th
                    aria-hidden
                    style={{
                      ...thStyle,
                      width: SPACER_COL_WIDTH,
                      minWidth: SPACER_COL_WIDTH,
                    }}
                  />
                </tr>
              </thead>
              <tbody>
                {enquiries.length === 0 ? (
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
                      No enquiries yet — click New Enquiry to add one.
                    </td>
                  </tr>
                ) : filtered.length === 0 ? (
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
                      No matching enquiries.
                    </td>
                  </tr>
                ) : (
                  filtered.map((row) => (
                    <EnquirySheetRow
                      key={row.id}
                      row={row}
                      disabled={busy}
                      isAdmin={isAdmin}
                      rowBusy={savingId === row.id}
                      savingAction={savingAction}
                      onAddAddress={() => openAddAddress(row.id)}
                      onDelete={() => handleDeleteEnquiry(row.id)}
                    />
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </SalesPageLayout>

      <NewProject2
        isOpen={clientModalOpen}
        onClose={closeClientModal}
        closeOnBackdropClick={false}
        formData={clientForm}
        onFormDataChange={setClientForm}
        onNext={handleSaveEnquiry}
        nextLabel={busy ? "Saving…" : "Save enquiry"}
        enableTextPasteDetect
      />

      <NewProject
        isOpen={addressModalOpen}
        onClose={closeAddressFlow}
        closeOnBackdropClick={false}
        formData={addressForm}
        onFormDataChange={setAddressForm}
        onNext={handleConfirmAddress}
      />
    </>
  );
}
