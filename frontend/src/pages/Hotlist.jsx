import React, { useState, useEffect, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import NewProject from "./NewProject_1_Address";
import NewProject2 from "./NewProject_2_ClientDetails";
import NewProject_3_ProjectCost from "./NewProject_3_ProjectCost";
import NewProject_4_FoldersOption from "./NewProject_4_FoldersOption";
import NewProject_5_PDFUpload from "./NewProject_5_PDFUpload";
import NewProject_InvestorClient from "./NewProject_InvestorClient";
import NewProject_6_EmailInternal from "./NewProject_6_EmailInternal";
import NewProject_7_EmailClient from "./NewProject_7_EmailClient";
import { useEmailSendOverlay } from "../components/EmailSendOverlay";
import MainSidebarMenu from "../components/MainSidebarMenu";
import ModalBackdrop from "../components/ModalBackdrop";
import { getApiHeaders } from "../utils/auth";
import { projectPath } from "../utils/projectUrl";
import { newJobPreEngagementPaymentFields } from "../utils/projectDeposit";
import { replaceLoggedInUserEmailTokens } from "../utils/emailUserTokens";
import { convertEmailBodyNewlinesToBr } from "../utils/emailBodyNewlines";
import {
  generalEmailStateCode,
  resolveHotlistSoldFromEmail,
  resolveHotlistSoldToEmail,
} from "../utils/emailGeneralSettings";
import { getHotlistAgreementRowBackground, getHotlistStreamAccent, getStreamGroupColors } from "../utils/streamColors";
import useAppLogo from "../hooks/useAppLogo.js";
import { FALLBACK_STREAMS, fetchStreams, projectStreamOptions } from "../utils/streamsCatalog";
import { filterSalesTeamUsers } from "../utils/salesPersonFiguresCompute";

import { UI, MENU, STREAM, outlineBorder } from "../utils/uiThemeTokens.js";
import { streamColorHover } from "../utils/streamColors.js";
import { buildSavedButtonStyle } from "../utils/uiButtonStyles.js";
const MONUMENT = UI.textPrimary;
const SECTION_GREY = UI.panelBg;
const LIGHT_MONUMENT = UI.pageBg;
const WHITE = UI.cardBg;
const PAGE_TEXT = UI.pageText;
const PURPLE = "#7c3aed";
const PURPLE_HOVER = "#6d28d9";

const API_URL = "";

/** Align flyout tops with the sidebar Hot List button (32px sidebar pad + 4px section pad − 24px content pad). */
const HOTLIST_FLYOUT_TOP_OFFSET_PX = 12;

const NEW_ADDRESS_BUTTON_ID = 5;

function mergeHotlistActionButtonStyle(styleId, fallback) {
  const saved = buildSavedButtonStyle(styleId, true);
  return saved ? { ...saved } : fallback;
}

/** Same values as project stream dropdown — loaded from `/api/streams`. */
const HOTLIST_PROJECT_STREAM_OPTIONS_FALLBACK = projectStreamOptions(FALLBACK_STREAMS);

/** Section headers: bar colours match agreement-sent row tints; darker outline marks headings. */
const HOTLIST_SECTION_HEADING = {
  vic: { label: "SGF - VIC", group: "vic" },
  qld: { label: "SGF - QLD", group: "qld" },
  green: { label: "Investment Partners", group: "green" },
};

function normalizeHotlistProjectStream(s) {
  const t = (s || "").trim();
  if (!t) return "";
  if (t === "Pumped on Property" || t === "Pumped On Property") return "Pumped On Property";
  if (t === "Creat Cash Flow" || t === "Create Cash Flow") return "Create Cash Flow";
  return t;
}

/** Display-only: Australian-style XXXX XXX XXX when there are 10 digits. */
function formatHotlistPhoneDisplay(raw) {
  const trimmed = (raw || "").trim();
  if (!trimmed) return "";
  let digits = trimmed.replace(/\D/g, "");
  if (digits.startsWith("61") && digits.length === 11) {
    digits = `0${digits.slice(2)}`;
  }
  if (digits.length === 10) {
    return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
  }
  return trimmed;
}

function isGreenStreamHotlistItem(item) {
  const st = normalizeHotlistProjectStream(item?.stream);
  if (!st) return false;
  if (st === "SGF - VIC" || st === "SGF - QLD") return false;
  // Any non-SGF project stream (including newly added DB streams) is a "green" stream.
  return true;
}

/** Buckets for list layout; unknown stream values go to `unassigned` so they stay visible. */
function hotlistStreamGroup(item) {
  const st = (item?.stream || "").trim();
  if (!st) return "unassigned";
  if (st === "SGF - VIC") return "sgf_vic";
  if (st === "SGF - QLD") return "sgf_qld";
  if (isGreenStreamHotlistItem(item)) return "green";
  return "unassigned";
}

async function resolveAccessTokenFromProjectList(projectId) {
  if (!projectId) return null;
  try {
    const response = await fetch(`${API_URL}/api/projects`);
    if (!response.ok) return null;
    const projects = await response.json();
    const match = projects.find((p) => Number(p.id) === Number(projectId));
    return match?.access_token || null;
  } catch {
    return null;
  }
}

export default function Hotlist() {
  const logo = useAppLogo();
  const { runWithEmailOverlay } = useEmailSendOverlay();
  const location = useLocation();
  const navigate = useNavigate();
  const [hotlistItems, setHotlistItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isNewItemOpen, setIsNewItemOpen] = useState(false);
  const [isEditItemOpen, setIsEditItemOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [isSoldFlowOpen, setIsSoldFlowOpen] = useState(false);
  const [soldItemId, setSoldItemId] = useState(null);
  const [soldPreviewOpen, setSoldPreviewOpen] = useState(false);
  const [soldPreviewPreparing, setSoldPreviewPreparing] = useState(false);
  const [soldPreviewItem, setSoldPreviewItem] = useState(null);
  const [soldAttachmentModalOpen, setSoldAttachmentModalOpen] = useState(false);
  const [soldAttachmentDragging, setSoldAttachmentDragging] = useState(false);
  const [soldAttachmentFile, setSoldAttachmentFile] = useState(null);
  const [soldEmailTo, setSoldEmailTo] = useState("");
  const [soldEmailFrom, setSoldEmailFrom] = useState("");
  const [soldEmailSubject, setSoldEmailSubject] = useState("");
  const [soldEmailBody, setSoldEmailBody] = useState("");
  const [currentModal, setCurrentModal] = useState(1); // New/Edit: 1–2. Sold: 3 cost, 4 folders, 5 PDF, 8 investor, 6–7 emails
  const [investorBackModal, setInvestorBackModal] = useState(5);
  const [createdProjectAccessToken, setCreatedProjectAccessToken] = useState(null);
  const [createdProjectForEmail, setCreatedProjectForEmail] = useState(null);
  /** Stable token for post–sold-flow navigation (survives modal state resets). */
  const createdProjectTokenRef = useRef(null);
  const [agreementSentItems, setAgreementSentItems] = useState(new Set());
  const [formData, setFormData] = useState({
    street: "",
    suburb: "",
    state: "",
    clientName: "",
    email: "",
    phone: "",
    projectCost: "",
    deposit: "",
    stream: "",
    salesperson: "",
    specs: "",
    classification: "",
    proposalFile: null,
    customDeposit: "",
  });
  const [hotlistProjectStreamOptions, setHotlistProjectStreamOptions] = useState(
    HOTLIST_PROJECT_STREAM_OPTIONS_FALLBACK
  );
  const [salesTeamUsers, setSalesTeamUsers] = useState([]);
  const [loadingSalesUsers, setLoadingSalesUsers] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchStreams(API_URL).then((rows) => {
      if (!cancelled) setHotlistProjectStreamOptions(projectStreamOptions(rows));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const [hotlistSectionOpen, setHotlistSectionOpen] = useState({
    vic: false,
    qld: false,
    green: false,
    ice: false,
  });
  const [notesModalItem, setNotesModalItem] = useState(null);
  const [notesModalText, setNotesModalText] = useState("");
  const [notesSaveStatus, setNotesSaveStatus] = useState("idle");
  const notesModalTextRef = useRef("");
  const notesDebounceRef = useRef(null);
  const notesTextAreaRef = useRef(null);
  const [, setUiButtonStyleRevision] = useState(0);

  useEffect(() => {
    const refresh = () => setUiButtonStyleRevision((n) => n + 1);
    window.addEventListener("sgf-ui-button-styles-change", refresh);
    window.addEventListener("sgf-ui-theme-change", refresh);
    return () => {
      window.removeEventListener("sgf-ui-button-styles-change", refresh);
      window.removeEventListener("sgf-ui-theme-change", refresh);
    };
  }, []);

  useEffect(() => {
    notesModalTextRef.current = notesModalText;
  }, [notesModalText]);

  useEffect(() => {
    if (notesModalItem && notesTextAreaRef.current) {
      notesTextAreaRef.current.focus();
    }
  }, [notesModalItem]);

  useEffect(() => {
    fetchHotlist();
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoadingSalesUsers(true);
    fetch(`${API_URL}/api/users`, { headers: getApiHeaders() })
      .then((res) => (res.ok ? res.json() : []))
      .then((users) => {
        if (!cancelled) setSalesTeamUsers(filterSalesTeamUsers(users));
      })
      .catch((err) => {
        console.error("Error fetching sales team users:", err);
        if (!cancelled) setSalesTeamUsers([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingSalesUsers(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Soft-refresh when navigating back / focusing this page
  useEffect(() => {
    let isMounted = true;
    
    const handleFocus = () => {
      if (isMounted && location.pathname === "/hotlist") {
        fetchHotlist({ soft: true });
      }
    };
    
    const handleVisibilityChange = () => {
      if (isMounted && !document.hidden && location.pathname === "/hotlist") {
        fetchHotlist({ soft: true });
      }
    };
    
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    
    return () => {
      isMounted = false;
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [location.pathname]);

  async function fetchHotlist(options = {}) {
    try {
      if (!options.soft) setLoading(true);
      setError(null);
      const response = await fetch(`${API_URL}/api/hotlist`, { headers: getApiHeaders() });
      if (!response.ok) {
        throw new Error(`Failed to fetch hotlist: ${response.statusText}`);
      }
      const data = await response.json();
      setHotlistItems(data);
    } catch (err) {
      setError(err.message);
      console.error("Error fetching hotlist:", err);
    } finally {
      if (!options.soft) setLoading(false);
    }
  }

  async function persistHotlistNotes(itemId, text) {
    const response = await fetch(`${API_URL}/api/hotlist/${itemId}/notes`, {
      method: "PATCH",
      headers: getApiHeaders(),
      body: JSON.stringify({ hotlist_notes: text }),
    });
    if (!response.ok) {
      const errorText = await response.text().catch(() => response.statusText);
      throw new Error(errorText);
    }
    return response.json();
  }

  useEffect(() => {
    if (!notesModalItem) return;
    const id = notesModalItem.id;
    if (notesDebounceRef.current) clearTimeout(notesDebounceRef.current);
    notesDebounceRef.current = setTimeout(async () => {
      notesDebounceRef.current = null;
      setNotesSaveStatus("saving");
      try {
        const row = await persistHotlistNotes(id, notesModalTextRef.current);
        setHotlistItems((prev) =>
          prev.map((it) => (it.id === id ? { ...it, hotlist_notes: row.hotlist_notes } : it))
        );
        setNotesSaveStatus("saved");
        window.setTimeout(() => {
          setNotesSaveStatus((s) => (s === "saved" ? "idle" : s));
        }, 2000);
      } catch (err) {
        console.error("Hotlist notes save failed:", err);
        setNotesSaveStatus("error");
      }
    }, 600);
    return () => {
      if (notesDebounceRef.current) {
        clearTimeout(notesDebounceRef.current);
        notesDebounceRef.current = null;
      }
    };
  }, [notesModalText, notesModalItem?.id]);

  useEffect(() => {
    if (notesModalItem) {
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = "";
      };
    }
  }, [notesModalItem]);

  function handleNewItemClick() {
    setFormData({
      street: "",
      suburb: "",
      state: "",
      clientName: "",
      email: "",
      phone: "",
      projectCost: "",
      deposit: "",
      stream: "",
      salesperson: "",
      specs: "",
      classification: "",
      proposalFile: null,
      customDeposit: "",
    });
    setCurrentModal(1);
    setIsNewItemOpen(true);
  }

  function handleEditItemClick(item) {
    setEditingItem(item);
    setFormData({
      street: item.street || "",
      suburb: item.suburb || "",
      state: item.state || "",
      clientName: item.client_name || "",
      email: item.email || "",
      phone: item.phone || "",
      projectCost: "",
      deposit: "",
      stream: item.stream || "",
      salesperson: "",
      specs: "",
      classification: "",
      proposalFile: null,
      customDeposit: "",
    });
    setCurrentModal(1);
    setIsEditItemOpen(true);
  }

  function handleFormDataChange(newData) {
    setFormData(newData);
  }

  function handleModalNext() {
    if (currentModal === 1) {
      setCurrentModal(2);
    } else if (currentModal === 2) {
      if (isNewItemOpen) {
        // Stream is collected on the address step; save after client details.
        void handleCreateHotlistItem();
      } else if (isEditItemOpen) {
        handleUpdateHotlistItem();
      } else if (isSoldFlowOpen) {
        setCurrentModal(3);
      }
    } else if (currentModal === 3) {
      if (!isNewItemOpen) {
        setCurrentModal(4);
      }
    } else if (currentModal === 4) {
      // This is handled by NewProject4's handleCreateProject
    }
  }

  function handleModalBack() {
    if (currentModal === 2) {
      setCurrentModal(1);
    } else if (currentModal === 3) {
      setCurrentModal(2);
    } else if (currentModal === 4) {
      setCurrentModal(3);
    }
  }

  async function goToCreatedProjectAfterSoldFlow(tokenHint, projectIdHint) {
    let token = tokenHint || null;
    if (!token && projectIdHint) {
      token = await resolveAccessTokenFromProjectList(projectIdHint);
    }
    if (token) {
      navigate(projectPath(token));
      return;
    }
    console.warn("Sold flow finished but no project access token — staying on Hotlist");
    await fetchHotlist();
  }

  function handleModalClose() {
    const wasSoldFlow = isSoldFlowOpen;
    const tokenHint =
      createdProjectTokenRef.current ||
      createdProjectAccessToken ||
      createdProjectForEmail?.access_token ||
      null;
    const projectIdHint = createdProjectForEmail?.id ?? null;

    setIsNewItemOpen(false);
    setIsEditItemOpen(false);
    setIsSoldFlowOpen(false);
    setEditingItem(null);
    setSoldItemId(null);
    setCurrentModal(1);
    setFormData({
      street: "",
      suburb: "",
      state: "",
      clientName: "",
      email: "",
      phone: "",
      projectCost: "",
      deposit: "",
      stream: "",
      salesperson: "",
      specs: "",
      classification: "",
      proposalFile: null,
      customDeposit: "",
    });

    setCreatedProjectAccessToken(null);
    setCreatedProjectForEmail(null);
    createdProjectTokenRef.current = null;

    if (wasSoldFlow) {
      void goToCreatedProjectAfterSoldFlow(tokenHint, projectIdHint);
    }
  }

  async function handleCreateHotlistItem() {
    try {
      const response = await fetch(`${API_URL}/api/hotlist`, {
        method: "POST",
        headers: getApiHeaders(),
        body: JSON.stringify({
          street: formData.street || null,
          suburb: formData.suburb || null,
          state: formData.state || null,
          stream: formData.stream ? String(formData.stream).trim() : null,
          client_name: formData.clientName || null,
          email: formData.email || null,
          phone: formData.phone || null,
        }),
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => response.statusText);
        throw new Error(errorText);
      }

      await fetchHotlist();
      handleModalClose();
    } catch (err) {
      console.error("Error creating hotlist item:", err);
      alert("Error creating hotlist item: " + err.message);
    }
  }

  async function handleUpdateHotlistItem() {
    if (!editingItem?.id) return;

    try {
      const response = await fetch(`${API_URL}/api/hotlist/${editingItem.id}`, {
        method: "PUT",
        headers: getApiHeaders(),
        body: JSON.stringify({
          street: formData.street || null,
          suburb: formData.suburb || null,
          state: formData.state || null,
          stream: (() => {
            const fromForm = formData.stream != null ? String(formData.stream).trim() : "";
            if (fromForm) return fromForm;
            const fromItem = editingItem?.stream != null ? String(editingItem.stream).trim() : "";
            return fromItem || null;
          })(),
          client_name: formData.clientName || null,
          email: formData.email || null,
          phone: formData.phone || null,
        }),
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => response.statusText);
        throw new Error(errorText);
      }

      await fetchHotlist();
      handleModalClose();
    } catch (err) {
      console.error("Error updating hotlist item:", err);
      alert("Error updating hotlist item: " + err.message);
    }
  }

  async function handleDeleteItem(id) {
    if (!confirm("Are you sure you want to delete this hotlist item?")) {
      return;
    }

    try {
      const response = await fetch(`${API_URL}/api/hotlist/${id}`, {
        method: "DELETE",
        headers: getApiHeaders(),
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => response.statusText);
        throw new Error(errorText);
      }

      await fetchHotlist();
    } catch (err) {
      console.error("Error deleting hotlist item:", err);
      alert("Error deleting hotlist item: " + err.message);
    }
  }

  async function handleHotlistSalespersonChange(item, nextSalesperson) {
    const salespersonVal =
      nextSalesperson != null && String(nextSalesperson).trim()
        ? String(nextSalesperson).trim()
        : "";
    const previous = item.salesperson || "";
    setHotlistItems((prev) =>
      prev.map((it) => (it.id === item.id ? { ...it, salesperson: salespersonVal } : it))
    );
    try {
      const response = await fetch(`${API_URL}/api/hotlist/${item.id}/salesperson`, {
        method: "PATCH",
        headers: getApiHeaders(),
        body: JSON.stringify({ salesperson: salespersonVal }),
      });
      if (!response.ok) {
        const errorText = await response.text().catch(() => response.statusText);
        throw new Error(errorText);
      }
    } catch (err) {
      setHotlistItems((prev) =>
        prev.map((it) => (it.id === item.id ? { ...it, salesperson: previous } : it))
      );
      console.error("Error updating hotlist salesperson:", err);
      alert("Error updating salesperson: " + err.message);
    }
  }

  async function handleHotlistStreamChange(item, nextStream) {
    const streamVal = nextStream != null && String(nextStream).trim() ? String(nextStream).trim() : null;
    try {
      const response = await fetch(`${API_URL}/api/hotlist/${item.id}`, {
        method: "PUT",
        headers: getApiHeaders(),
        body: JSON.stringify({
          street: item.street || null,
          suburb: item.suburb || null,
          state: item.state || null,
          stream: streamVal,
          client_name: item.client_name || null,
          email: item.email || null,
          phone: item.phone || null,
        }),
      });
      if (!response.ok) {
        const errorText = await response.text().catch(() => response.statusText);
        throw new Error(errorText);
      }
      await fetchHotlist();
    } catch (err) {
      console.error("Error updating hotlist stream:", err);
      alert("Error updating stream: " + err.message);
    }
  }

  function toggleHotlistSection(key) {
    setHotlistSectionOpen((o) => ({ ...o, [key]: !o[key] }));
  }

  function openHotlistNotesModal(item) {
    setNotesModalItem(item);
    setNotesModalText(item.hotlist_notes || "");
    setNotesSaveStatus("idle");
  }

  async function handleCloseNotesModal() {
    const item = notesModalItem;
    if (notesDebounceRef.current) {
      clearTimeout(notesDebounceRef.current);
      notesDebounceRef.current = null;
    }
    if (item) {
      setNotesSaveStatus("saving");
      try {
        const row = await persistHotlistNotes(item.id, notesModalTextRef.current);
        setHotlistItems((prev) =>
          prev.map((it) => (it.id === item.id ? { ...it, hotlist_notes: row.hotlist_notes } : it))
        );
      } catch (err) {
        console.error("Hotlist notes flush save failed:", err);
        setNotesSaveStatus("error");
        alert("Could not save notes: " + err.message);
        return;
      }
    }
    setNotesModalItem(null);
    setNotesModalText("");
    setNotesSaveStatus("idle");
  }

  async function handleAgreementSentClick(item) {
    try {
      const response = await fetch(`${API_URL}/api/hotlist/${item.id}/agreement-sent`, {
        method: "POST",
        headers: getApiHeaders(),
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => response.statusText);
        throw new Error(errorText);
      }

      // Refresh the hotlist to get updated data
      await fetchHotlist();
    } catch (err) {
      console.error("Error marking agreement as sent:", err);
      alert("Error marking agreement as sent: " + err.message);
    }
  }

  async function handleUnsendAgreementClick(item) {
    try {
      const response = await fetch(`${API_URL}/api/hotlist/${item.id}/agreement-unsent`, {
        method: "POST",
        headers: getApiHeaders(),
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => response.statusText);
        throw new Error(errorText);
      }

      await fetchHotlist();
    } catch (err) {
      console.error("Error unsending agreement:", err);
      alert("Error unsending agreement: " + err.message);
    }
  }

  function handleEmailClick(item) {
    if (!item.email) {
      alert("No email address available for this client.");
      return;
    }

    const projectAddress = `${item.street || ""}, ${item.suburb || ""}`.trim() || "Project";
    const clientName = item.client_name || "Client";
    const firstName = clientName.trim().split(/\s+/)[0] || clientName;
    const subject = encodeURIComponent(projectAddress);
    const body = encodeURIComponent(`Hi ${firstName},\n\n`);
    
    const mailtoLink = `mailto:${item.email}?subject=${subject}&body=${body}`;
    window.location.href = mailtoLink;
  }

  function replaceSoldTokens(text, item) {
    if (!text) return "";
    const address = `${item?.street || ""}, ${item?.suburb || ""}`.trim();
    const map = {
      "{ProjectName}": address,
      "{Address}": address,
      "{Street}": item?.street || "",
      "{Suburb}": item?.suburb || "",
      "{State}": item?.state || "",
      "{ClientName}": item?.client_name || "",
      "{ClientEmail}": item?.email || "",
      "{ClientPhone}": item?.phone || "",
      "{Contact1}": item?.email || "",
      "{Email}": item?.email || "",
      "{Phone}": item?.phone || "",
      "{Stream}": item?.stream || "",
    };
    let out = String(text);
    Object.entries(map).forEach(([k, v]) => {
      out = out.split(k).join(v || "");
    });
    return out;
  }

  function handleSoldClick(item) {
    setSoldPreviewItem(item);
    setSoldAttachmentFile(null);
    setSoldAttachmentDragging(false);
    setSoldAttachmentModalOpen(true);
  }

  function handleSoldAttachmentSelect(file) {
    if (!file) return;
    const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      alert("Please select a PDF file.");
      return;
    }
    setSoldAttachmentFile(file);
  }

  function handleSoldAttachmentDrop(e) {
    e.preventDefault();
    e.stopPropagation();
    setSoldAttachmentDragging(false);
    const files = e.dataTransfer?.files;
    if (files && files.length > 0) {
      handleSoldAttachmentSelect(files[0]);
    }
  }

  async function openSoldEmailPreview(item) {
    if (!item) return;
    setSoldPreviewItem(item);
    setSoldPreviewOpen(true);
    setSoldPreviewPreparing(true);
    try {
      const [templatesResponse, settingsResponse] = await Promise.all([
        fetch(`${API_URL}/api/email-templates`),
        fetch(`${API_URL}/api/settings`),
      ]);
      if (!templatesResponse.ok) throw new Error("Failed to fetch email templates");
      const templates = await templatesResponse.json();
      const settings = settingsResponse.ok ? await settingsResponse.json() : {};
      const template = templates.find(
        (t) => t.name && t.name.toLowerCase().trim() === "hotlist sold"
      );
      if (!template) {
        alert('Template "Hotlist Sold" not found. Please create it in Settings -> Email Templates.');
        setSoldPreviewOpen(false);
        return;
      }

      const stateCode = generalEmailStateCode(item);
      if (!stateCode) {
        alert(
          "Set State to VIC or QLD on this Hot List entry. General → Hot List Sold email uses that state (not the stream) to pick addresses."
        );
        setSoldPreviewOpen(false);
        return;
      }

      const fromAddress = resolveHotlistSoldFromEmail(settings, item).trim();
      const resolvedTo = resolveHotlistSoldToEmail(settings, item).trim();
      if (!resolvedTo) {
        alert(
          `Set To for ${stateCode} under Settings → Email Settings → General → Hot List → Sold email (${stateCode} column).`
        );
        setSoldPreviewOpen(false);
        return;
      }
      if (!fromAddress) {
        alert(
          `Set From for ${stateCode} under Settings → Email Settings → General → Hot List → Sold email (${stateCode} column).`
        );
        setSoldPreviewOpen(false);
        return;
      }

      setSoldEmailTo(resolvedTo);
      setSoldEmailFrom(fromAddress);
      setSoldEmailSubject(
        await replaceLoggedInUserEmailTokens(replaceSoldTokens(template.subject || "", item))
      );
      setSoldEmailBody(
        convertEmailBodyNewlinesToBr(
          await replaceLoggedInUserEmailTokens(replaceSoldTokens(template.body || "", item))
        )
      );
    } catch (err) {
      console.error("Error preparing sold email:", err);
      alert(`Failed to prepare sold email: ${err.message || "Unknown error"}`);
      setSoldPreviewOpen(false);
    } finally {
      setSoldPreviewPreparing(false);
    }
  }

  async function handleSoldAttachmentNext() {
    if (!soldAttachmentFile) {
      alert("Please drag in a PDF first.");
      return;
    }
    const item = soldPreviewItem;
    setSoldAttachmentModalOpen(false);
    await openSoldEmailPreview(item);
  }

  async function handleSendSoldEmail() {
    const toAddresses = soldEmailTo
      .split(",")
      .map((a) => a.trim())
      .filter((a) => a.length > 0);
    if (toAddresses.length === 0) {
      alert("Please enter at least one email address.");
      return;
    }
    if (!soldEmailFrom.trim()) {
      alert("From address is required.");
      return;
    }
    try {
      await runWithEmailOverlay(async () => {
        let attachmentPayload = null;
        if (soldAttachmentFile) {
          const fileBase64 = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
              const result = String(reader.result || "");
              const b64 = result.includes(",") ? result.split(",")[1] : result;
              resolve(b64);
            };
            reader.onerror = () => reject(new Error("Could not read attachment file."));
            reader.readAsDataURL(soldAttachmentFile);
          });
          attachmentPayload = {
            filename: soldAttachmentFile.name || "SoldAttachment.pdf",
            contentType: soldAttachmentFile.type || "application/pdf",
            contentBase64: fileBase64,
          };
        }

        const res = await fetch(`${API_URL}/api/emails/send`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            to: toAddresses,
            from: soldEmailFrom.trim(),
            subject: soldEmailSubject || "",
            htmlBody: soldEmailBody || "",
            attachments: attachmentPayload ? [attachmentPayload] : [],
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || `Send failed (${res.status})`);
      });
      setSoldPreviewOpen(false);
      setSoldPreviewItem(null);
      setSoldAttachmentFile(null);
      alert("Hotlist sold email sent.");
    } catch (err) {
      console.error("Error sending sold email:", err);
      alert(err.message || "Failed to send sold email.");
    }
  }

  function handleMakeJobFileClick(item) {
    setSoldItemId(item.id);
    setFormData({
      street: item.street || "",
      suburb: item.suburb || "",
      state: item.state || "",
      clientName: item.client_name || "",
      email: item.email || "",
      phone: item.phone || "",
      projectCost: "",
      deposit: "",
      stream: item.stream || "",
      salesperson: item.salesperson || "",
      specs: "",
      classification: "",
      proposalFile: null,
      customDeposit: "",
    });
    setCreatedProjectForEmail(null);
    setCurrentModal(3); // Sold flow: start at step 3 (Project Cost), then 4=Folders, 5=PDF, 6=Email
    setIsSoldFlowOpen(true);
  }

  async function handleCreateProjectFromSold(formData) {
    if (!soldItemId) return;

    try {
      // First upgrade the hotlist item to a project
      const upgradeResponse = await fetch(`${API_URL}/api/hotlist/${soldItemId}/sold`, {
        method: "POST",
        headers: getApiHeaders(),
      });

      if (!upgradeResponse.ok) {
        const errorText = await upgradeResponse.text().catch(() => upgradeResponse.statusText);
        throw new Error(errorText);
      }

      const upgradeResult = await upgradeResponse.json();
      const newProject = upgradeResult.project;

      // Now update the project with the additional data from modals 3 and 4
      const projectName = `${formData.street || ""}, ${formData.suburb || ""}`.trim() || "New Project";
      
      const updateData = {
        name: projectName,
        project_cost: formData.projectCost || null,
        stream: formData.stream || null,
        salesperson: formData.salesperson || null,
        specs: formData.specs || null,
        classification: formData.classification || null,
      };

      const updateResponse = await fetch(`${API_URL}/api/projects/${newProject.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...getApiHeaders(),
        },
        body: JSON.stringify(updateData),
      });

      if (!updateResponse.ok) {
        console.error("Failed to update project with additional data");
      }

      const paymentFields = newJobPreEngagementPaymentFields(formData);
      if (
        paymentFields.pre_engagement_paid ||
        paymentFields.pre_engagement_required ||
        paymentFields.deposit_type
      ) {
        const paymentResponse = await fetch(
          `${API_URL}/api/projects/${newProject.id}/payment-fields`,
          {
            method: "PUT",
            headers: {
              "Content-Type": "application/json",
              ...getApiHeaders(),
            },
            body: JSON.stringify(paymentFields),
          }
        );
        if (!paymentResponse.ok) {
          console.error("Failed to update project pre-engagement payment fields");
        }
      }

      await fetchHotlist();
      const accessToken = newProject.access_token || null;
      createdProjectTokenRef.current = accessToken;
      setCreatedProjectAccessToken(accessToken);

      // Merge form data into project so email modal (step 6) has deposit, project_cost, etc.
      const projectForEmail = {
        ...newProject,
        access_token: accessToken || newProject.access_token,
        project_cost: formData.projectCost || newProject.project_cost,
        deposit: formData.deposit || newProject.deposit,
        pre_engagement_paid:
          paymentFields.pre_engagement_paid || newProject.pre_engagement_paid,
        pre_engagement_required:
          paymentFields.pre_engagement_required || newProject.pre_engagement_required,
        deposit_type: paymentFields.deposit_type || newProject.deposit_type || formData.depositType || "",
        depositType: formData.depositType || paymentFields.deposit_type || "",
        newJobDepositType: formData.depositType || paymentFields.deposit_type || "",
        stream: formData.stream || newProject.stream,
        salesperson: formData.salesperson || newProject.salesperson,
        specs: formData.specs || newProject.specs,
        classification: formData.classification || newProject.classification,
      };
      return projectForEmail;
    } catch (err) {
      console.error("Error creating project from sold item:", err);
      alert("Error creating project: " + err.message);
      throw err;
    }
  }

  const isAgreementSent = (item) => {
    return item.agreement_sent === "true" || item.agreement_sent === true || agreementSentItems.has(item.id);
  };

  function isOnIce(item) {
    return item?.hotlist_on_ice === "true" || item?.hotlist_on_ice === true;
  }

  function iceStreamFlagLabel(item) {
    const group = hotlistStreamGroup(item);
    if (group === "sgf_vic") return "SGF - VIC";
    if (group === "sgf_qld") return "SGF - QLD";
    if (group === "green") return "Investment Partners";
    return "Unassigned";
  }

  function iceStreamFlagColors(item) {
    const group = hotlistStreamGroup(item);
    if (group === "sgf_vic") return getStreamGroupColors("vic");
    if (group === "sgf_qld") return getStreamGroupColors("qld");
    if (group === "green") return getStreamGroupColors("green");
    return { darker: MONUMENT, lighter: SECTION_GREY };
  }

  async function handleIceClick(item) {
    try {
      const response = await fetch(`${API_URL}/api/hotlist/${item.id}/ice`, {
        method: "POST",
        headers: getApiHeaders(),
      });
      if (!response.ok) {
        const errorText = await response.text().catch(() => response.statusText);
        throw new Error(errorText);
      }
      await fetchHotlist();
    } catch (err) {
      console.error("Error icing hotlist item:", err);
      alert("Error moving to On Ice: " + err.message);
    }
  }

  async function handleDefrostClick(item) {
    try {
      const response = await fetch(`${API_URL}/api/hotlist/${item.id}/defrost`, {
        method: "POST",
        headers: getApiHeaders(),
      });
      if (!response.ok) {
        const errorText = await response.text().catch(() => response.statusText);
        throw new Error(errorText);
      }
      await fetchHotlist();
    } catch (err) {
      console.error("Error defrosting hotlist item:", err);
      alert("Error removing from On Ice: " + err.message);
    }
  }

  function getAgreementRowBackground(item) {
    if (!isAgreementSent(item)) return WHITE;
    return getHotlistAgreementRowBackground(item, { isGreenStream: isGreenStreamHotlistItem });
  }

  function sortHotlistItems(items) {
    return [...items].sort((a, b) => {
      const aSent = isAgreementSent(a);
      const bSent = isAgreementSent(b);
      if (aSent !== bSent) return aSent ? -1 : 1;
      const suburbA = (a.suburb || "").toLowerCase();
      const suburbB = (b.suburb || "").toLowerCase();
      if (suburbA !== suburbB) return suburbA.localeCompare(suburbB);
      const streetA = (a.street || "").toLowerCase();
      const streetB = (b.street || "").toLowerCase();
      return streetA.localeCompare(streetB);
    });
  }

  function iceStreamSortRank(item) {
    const group = hotlistStreamGroup(item);
    if (group === "sgf_vic") return 0;
    if (group === "sgf_qld") return 1;
    if (group === "green") return 2;
    return 3;
  }

  function sortOnIceItems(items) {
    return [...items].sort((a, b) => {
      const rankDiff = iceStreamSortRank(a) - iceStreamSortRank(b);
      if (rankDiff !== 0) return rankDiff;
      const suburbA = (a.suburb || "").toLowerCase();
      const suburbB = (b.suburb || "").toLowerCase();
      if (suburbA !== suburbB) return suburbA.localeCompare(suburbB);
      const streetA = (a.street || "").toLowerCase();
      const streetB = (b.street || "").toLowerCase();
      return streetA.localeCompare(streetB);
    });
  }

  const activeHotlistItems = React.useMemo(
    () => hotlistItems.filter((item) => !isOnIce(item)),
    [hotlistItems]
  );

  const onIceItems = React.useMemo(
    () => sortOnIceItems(hotlistItems.filter((item) => isOnIce(item))),
    [hotlistItems]
  );

  const unassignedItems = React.useMemo(
    () =>
      sortHotlistItems(activeHotlistItems.filter((item) => hotlistStreamGroup(item) === "unassigned")),
    [activeHotlistItems, agreementSentItems]
  );

  const sgfVicItems = React.useMemo(
    () => sortHotlistItems(activeHotlistItems.filter((item) => hotlistStreamGroup(item) === "sgf_vic")),
    [activeHotlistItems, agreementSentItems]
  );

  const sgfQldItems = React.useMemo(
    () => sortHotlistItems(activeHotlistItems.filter((item) => hotlistStreamGroup(item) === "sgf_qld")),
    [activeHotlistItems, agreementSentItems]
  );

  const greenStreamItems = React.useMemo(
    () => sortHotlistItems(activeHotlistItems.filter((item) => hotlistStreamGroup(item) === "green")),
    [activeHotlistItems, agreementSentItems]
  );

  function renderHotlistFlyoutSection(sectionKey, itemCount, children) {
    const open = hotlistSectionOpen[sectionKey];
    const cfg = HOTLIST_SECTION_HEADING[sectionKey];
    const panelBg = getStreamGroupColors(cfg.group).lighter;
    return (
      <div
        style={{
          border: outlineBorder,
          borderRadius: "10px",
          overflow: "hidden",
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          flex: open ? "1 1 0" : "0 0 auto",
          minHeight: 0,
          background: panelBg,
        }}
      >
        {renderHotlistSectionHeader(sectionKey, itemCount)}
        {open ? (
          <div
            style={{
              padding: "8px 0",
              display: "flex",
              flexDirection: "column",
              gap: "8px",
              boxSizing: "border-box",
              flex: 1,
              minHeight: 0,
              overflowY: "auto",
              overflowX: "hidden",
              background: panelBg,
            }}
          >
            {children}
          </div>
        ) : null}
      </div>
    );
  }

  function renderOnIceSection(itemCount, children) {
    const open = hotlistSectionOpen.ice;
    return (
      <div
        style={{
          border: outlineBorder,
          borderRadius: "10px",
          overflow: "hidden",
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          flex: open ? "1 1 0" : "0 0 auto",
          minHeight: 0,
          background: WHITE,
        }}
      >
        <button
          type="button"
          className="hotlist-flyout-header"
          onClick={() => toggleHotlistSection("ice")}
          style={{
            width: "100%",
            display: "flex",
            alignItems: "center",
            gap: "12px",
            padding: "12px 16px",
            margin: 0,
            background: WHITE,
            border: "none",
            borderBottom: open ? outlineBorder : "none",
            borderRadius: 0,
            cursor: "pointer",
            textAlign: "left",
            boxSizing: "border-box",
            fontFamily: "inherit",
            flexShrink: 0,
            outline: "none",
          }}
        >
          <span style={{ flex: 1, fontSize: "1.15rem", fontWeight: 700, color: MONUMENT }}>
            On Ice
            <span style={{ fontWeight: 500, color: MONUMENT, fontSize: "0.9rem", marginLeft: "8px" }}>
              ({itemCount})
            </span>
          </span>
          <span style={{ fontSize: "0.85rem", fontWeight: 700, color: MONUMENT, flexShrink: 0 }}>
            {open ? "▼" : "▶"}
          </span>
        </button>
        {open ? (
          <div
            style={{
              padding: "8px 0",
              display: "flex",
              flexDirection: "column",
              gap: "8px",
              boxSizing: "border-box",
              flex: 1,
              minHeight: 0,
              overflowY: "auto",
              overflowX: "hidden",
              background: WHITE,
            }}
          >
            {children}
          </div>
        ) : null}
      </div>
    );
  }

  function renderHotlistSectionHeader(sectionKey, itemCount) {
    const cfg = HOTLIST_SECTION_HEADING[sectionKey];
    const streamAccent = getHotlistStreamAccent(cfg.group);
    const open = hotlistSectionOpen[sectionKey];
    return (
      <button
        type="button"
        className="hotlist-flyout-header"
        onClick={() => toggleHotlistSection(sectionKey)}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          gap: "12px",
          padding: "12px 16px",
          margin: 0,
          background: streamAccent.bar,
          border: "none",
          borderRadius: 0,
          cursor: "pointer",
          textAlign: "left",
          boxSizing: "border-box",
          fontFamily: "inherit",
          flexShrink: 0,
          outline: "none",
        }}
      >
        <span style={{ flex: 1, fontSize: "1.15rem", fontWeight: 700, color: PAGE_TEXT }}>
          {cfg.label}
          <span style={{ fontWeight: 500, color: PAGE_TEXT, fontSize: "0.9rem", marginLeft: "8px" }}>
            ({itemCount})
          </span>
        </span>
        <span style={{ fontSize: "0.85rem", fontWeight: 700, color: PAGE_TEXT, flexShrink: 0 }}>{open ? "▼" : "▶"}</span>
      </button>
    );
  }

  function renderHotlistRow(item, columnAccent, options = {}) {
    const onIce = Boolean(options.onIce);
    const suburbLabel = (item.suburb || "").trim().toUpperCase();
    const streetLabel = (item.street || "").trim();
    const displayName =
      suburbLabel && streetLabel
        ? `${suburbLabel} - ${streetLabel}`
        : suburbLabel || streetLabel || "Unnamed Address";
    const itemIsAgreementSent = !onIce && isAgreementSent(item);
    const rowBg = onIce ? WHITE : getAgreementRowBackground(item);
    const useLightText = itemIsAgreementSent;
    const accent =
      columnAccent === "qld"
        ? getHotlistStreamAccent("qld")
        : columnAccent === "green"
          ? getHotlistStreamAccent("green")
          : columnAccent === "neutral"
            ? {
                agreementBg: MONUMENT,
                agreementHover: `color-mix(in srgb, ${MONUMENT} 82%, black)`,
              }
            : getHotlistStreamAccent("vic");
    const iceFlagColors = onIce ? iceStreamFlagColors(item) : null;

    const streamVal = item.stream || "";
    const streamKnown = hotlistProjectStreamOptions.includes(streamVal);
    const phoneDisplay = formatHotlistPhoneDisplay(item.phone) || "No Number Exists";
    const contactParts = [
      (item.client_name || "").trim(),
      (item.email || "").trim(),
      phoneDisplay,
    ].filter(Boolean);

    return (
      <div
        key={item.id}
        style={{
          background: rowBg,
          border: outlineBorder,
          borderRadius: "10px",
          padding: "8px 16px",
          display: "flex",
          alignItems: "center",
          justifyContent: "flex-start",
          flexWrap: "wrap",
          gap: "8px",
          margin: "0 8px",
          boxSizing: "border-box",
        }}
      >
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            gap: "2px",
            minWidth: "120px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
            <span
              style={{
                fontSize: "1rem",
                fontWeight: 600,
                color: useLightText ? PAGE_TEXT : MONUMENT,
              }}
            >
              {displayName}
            </span>
            {onIce ? (
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  padding: "2px 8px",
                  borderRadius: "999px",
                  border: outlineBorder,
                  background: iceFlagColors.darker,
                  color: PAGE_TEXT,
                  fontSize: "0.75rem",
                  fontWeight: 700,
                  letterSpacing: "0.02em",
                  whiteSpace: "nowrap",
                }}
              >
                {iceStreamFlagLabel(item)}
              </span>
            ) : null}
            {item.state ? (
              <>
                <span style={{ color: useLightText ? PAGE_TEXT : MONUMENT, opacity: 0.55 }}>|</span>
                <span style={{ fontSize: "0.9rem", color: useLightText ? PAGE_TEXT : MONUMENT }}>
                  {item.state}
                </span>
              </>
            ) : null}
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              flexWrap: "wrap",
              fontSize: "0.9rem",
              color: useLightText ? PAGE_TEXT : MONUMENT,
            }}
          >
            {contactParts.map((part, index) => (
              <React.Fragment key={`${item.id}-contact-${index}`}>
                {index > 0 ? <span style={{ opacity: 0.55 }}>|</span> : null}
                <span>{part}</span>
              </React.Fragment>
            ))}
          </div>
        </div>
        <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap", flex: "0 1 auto" }}>
          <select
            aria-label="Salesperson"
            value={item.salesperson || ""}
            onChange={(e) => handleHotlistSalespersonChange(item, e.target.value)}
            style={{
              padding: "8px 16px",
              borderRadius: "8px",
              border: outlineBorder,
              fontSize: "0.9rem",
              fontWeight: 500,
              color: useLightText ? PAGE_TEXT : MONUMENT,
              background: useLightText ? "rgba(255,255,255,0.22)" : "#e8e8ea",
              minWidth: "160px",
              maxWidth: "220px",
              cursor: "pointer",
            }}
          >
            <option value="" style={{ color: MONUMENT, backgroundColor: WHITE }}>
              — Salesperson —
            </option>
            {loadingSalesUsers ? (
              <option value="" style={{ color: MONUMENT, backgroundColor: WHITE }}>
                Loading...
              </option>
            ) : (
              salesTeamUsers.map((user) => (
                <option key={user.id} value={user.name} style={{ color: MONUMENT, backgroundColor: WHITE }}>
                  {user.name}
                </option>
              ))
            )}
            {item.salesperson &&
            !salesTeamUsers.some((user) => user.name === item.salesperson) ? (
              <option value={item.salesperson} style={{ color: MONUMENT, backgroundColor: WHITE }}>
                {item.salesperson} (current)
              </option>
            ) : null}
          </select>
          <select
            aria-label="Project stream"
            value={streamVal || ""}
            onChange={(e) => handleHotlistStreamChange(item, e.target.value)}
            style={{
              padding: "8px 16px",
              borderRadius: "8px",
              border: outlineBorder,
              fontSize: "0.9rem",
              fontWeight: 500,
              color: useLightText ? PAGE_TEXT : MONUMENT,
              background: useLightText ? "rgba(255,255,255,0.22)" : "#e8e8ea",
              minWidth: "160px",
              maxWidth: "220px",
              cursor: "pointer",
            }}
          >
            <option value="" style={{ color: MONUMENT, backgroundColor: WHITE }}>
              — Stream —
            </option>
            {hotlistProjectStreamOptions.map((opt) => (
              <option key={opt} value={opt} style={{ color: MONUMENT, backgroundColor: WHITE }}>
                {opt}
              </option>
            ))}
            {!streamKnown && streamVal ? (
              <option value={streamVal} style={{ color: MONUMENT, backgroundColor: WHITE }}>
                {streamVal} (current)
              </option>
            ) : null}
          </select>
          <button
            type="button"
            onClick={() => openHotlistNotesModal(item)}
            style={{
              position: "relative",
              background: useLightText ? "rgba(255,255,255,0.22)" : "#e8e8ea",
              color: useLightText ? PAGE_TEXT : MONUMENT,
              border: outlineBorder,
              borderRadius: "8px",
              padding: "8px 16px",
              fontSize: "0.9rem",
              fontWeight: 500,
              cursor: "pointer",
              transition: "background 0.2s",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = useLightText ? "rgba(255,255,255,0.32)" : "#dcdce0";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = useLightText ? "rgba(255,255,255,0.22)" : "#e8e8ea";
            }}
          >
            Notes
            {(item.hotlist_notes || "").trim() ? (
              <span
                aria-hidden="true"
                title="Has notes"
                style={{
                  position: "absolute",
                  top: "4px",
                  right: "4px",
                  width: "8px",
                  height: "8px",
                  borderRadius: "50%",
                  background: useLightText ? PAGE_TEXT : MONUMENT,
                  boxShadow: useLightText ? "0 0 0 1px rgba(255,255,255,0.35)" : "0 0 0 1px rgba(50,50,51,0.2)",
                  pointerEvents: "none",
                }}
              />
            ) : null}
          </button>
          {!onIce ? (
            !itemIsAgreementSent ? (
              <button
                type="button"
                onClick={() => handleAgreementSentClick(item)}
                style={{
                  background: accent.agreementBg,
                  color: PAGE_TEXT,
                  border: outlineBorder,
                  borderRadius: "8px",
                  padding: "8px 16px",
                  fontSize: "0.9rem",
                  fontWeight: 500,
                  cursor: "pointer",
                  transition: "background 0.2s",
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = accent.agreementHover)}
                onMouseLeave={(e) => (e.currentTarget.style.background = accent.agreementBg)}
              >
                Agreement Sent
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleUnsendAgreementClick(item)}
                style={{
                  background: accent.agreementBg,
                  color: PAGE_TEXT,
                  border: outlineBorder,
                  borderRadius: "8px",
                  padding: "8px 16px",
                  fontSize: "0.9rem",
                  fontWeight: 500,
                  cursor: "pointer",
                  transition: "background 0.2s",
                  whiteSpace: "nowrap",
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = accent.agreementHover)}
                onMouseLeave={(e) => (e.currentTarget.style.background = accent.agreementBg)}
              >
                Unsend Agreement
              </button>
            )
          ) : null}
          {!onIce ? (
            <button
              type="button"
              onClick={() => handleSoldClick(item)}
              style={{
                background: STREAM.streamGreen,
                color: PAGE_TEXT,
                border: outlineBorder,
                borderRadius: "8px",
                padding: "8px 16px",
                fontSize: "0.9rem",
                fontWeight: 500,
                cursor: "pointer",
                transition: "background 0.2s",
              }}
              onMouseEnter={(e) => (e.currentTarget.style.background = streamColorHover(STREAM.streamGreen))}
              onMouseLeave={(e) => (e.currentTarget.style.background = STREAM.streamGreen)}
            >
              Sold
            </button>
          ) : null}
          {!onIce ? (
            <button
              type="button"
              onClick={() => handleMakeJobFileClick(item)}
              style={{
                background: PURPLE,
                color: PAGE_TEXT,
                border: outlineBorder,
                borderRadius: "8px",
                padding: "8px 16px",
                fontSize: "0.9rem",
                fontWeight: 500,
                cursor: "pointer",
                transition: "background 0.2s",
              }}
              onMouseEnter={(e) => (e.currentTarget.style.background = PURPLE_HOVER)}
              onMouseLeave={(e) => (e.currentTarget.style.background = PURPLE)}
            >
              Make Job File
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => handleEmailClick(item)}
            style={{
              background: "#FFA500",
              color: PAGE_TEXT,
              border: outlineBorder,
              borderRadius: "8px",
              padding: "8px 16px",
              fontSize: "0.9rem",
              fontWeight: 500,
              cursor: "pointer",
              transition: "background 0.2s",
            }}
            onMouseEnter={(e) => (e.currentTarget.style.background = "#FF8C42")}
            onMouseLeave={(e) => (e.currentTarget.style.background = "#FFA500")}
          >
            Email
          </button>
          <button
            type="button"
            onClick={() => handleEditItemClick(item)}
            style={{
              background: MONUMENT,
              color: PAGE_TEXT,
              border: outlineBorder,
              borderRadius: "8px",
              padding: "8px 16px",
              fontSize: "0.9rem",
              fontWeight: 500,
              cursor: "pointer",
              transition: "background 0.2s",
            }}
            onMouseEnter={(e) => (e.currentTarget.style.background = "#1a1a1a")}
            onMouseLeave={(e) => (e.currentTarget.style.background = MONUMENT)}
          >
            Edit
          </button>
          {!onIce ? (
            <button
              type="button"
              onClick={() => handleIceClick(item)}
              style={{
                background: "#7EB6D9",
                color: PAGE_TEXT,
                border: outlineBorder,
                borderRadius: "8px",
                padding: "8px 16px",
                fontSize: "0.9rem",
                fontWeight: 500,
                cursor: "pointer",
                transition: "background 0.2s",
              }}
              onMouseEnter={(e) => (e.currentTarget.style.background = "#5A9BC4")}
              onMouseLeave={(e) => (e.currentTarget.style.background = "#7EB6D9")}
            >
              Ice
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => handleDeleteItem(item.id)}
            style={{
              background: "#cc3333",
              color: PAGE_TEXT,
              border: outlineBorder,
              borderRadius: "8px",
              padding: "8px 16px",
              fontSize: "0.9rem",
              fontWeight: 500,
              cursor: "pointer",
              transition: "background 0.2s",
            }}
            onMouseEnter={(e) => (e.currentTarget.style.background = "#b71c1c")}
            onMouseLeave={(e) => (e.currentTarget.style.background = "#cc3333")}
          >
            Delete
          </button>
          {onIce ? (
            <button
              type="button"
              onClick={() => handleDefrostClick(item)}
              style={{
                background: WHITE,
                color: MONUMENT,
                border: outlineBorder,
                borderRadius: "8px",
                padding: "8px 16px",
                fontSize: "0.9rem",
                fontWeight: 500,
                cursor: "pointer",
                transition: "background 0.2s",
              }}
              onMouseEnter={(e) => (e.currentTarget.style.background = "#f0f0f0")}
              onMouseLeave={(e) => (e.currentTarget.style.background = WHITE)}
            >
              Defrost
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  const newAddressButtonStyle = {
    ...mergeHotlistActionButtonStyle(NEW_ADDRESS_BUTTON_ID, {
      background: STREAM.streamGreen,
      color: PAGE_TEXT,
      border: `1px solid ${STREAM.streamGreen}`,
      borderRadius: "8px",
      padding: "10px 20px",
      fontSize: "1rem",
      fontWeight: 500,
      cursor: "pointer",
      transition: "background 0.2s",
    }),
    position: "absolute",
    top: "20px",
    right: "20px",
  };
  const newAddressUsesSavedStyle = Boolean(buildSavedButtonStyle(NEW_ADDRESS_BUTTON_ID, true));

  return (
    <>
      <style>
        {`
          @keyframes flame-flicker {
            0% {
              transform: scale(0.8) rotate(0deg) scaleX(1);
            }
            11.11% {
              transform: scale(1.0) rotate(-8deg) scaleX(-1);
            }
            22.22% {
              transform: scale(1.2) rotate(8deg) scaleX(1);
            }
            33.33% {
              transform: scale(0.85) rotate(-6deg) scaleX(-1);
            }
            44.44% {
              transform: scale(1.05) rotate(0deg) scaleX(1);
            }
            55.55% {
              transform: scale(1.15) rotate(6deg) scaleX(-1);
            }
            66.66% {
              transform: scale(0.9) rotate(-4deg) scaleX(1);
            }
            77.77% {
              transform: scale(1.1) rotate(4deg) scaleX(-1);
            }
            88.88% {
              transform: scale(0.95) rotate(-2deg) scaleX(1);
            }
            100% {
              transform: scale(1.0) rotate(2deg) scaleX(-1);
            }
          }
          @keyframes flame-background {
            0% {
              transform: translate(calc(-50% + 24px), calc(-50% + 18px)) scale(1.3) rotate(0deg) scaleX(1);
            }
            25% {
              transform: translate(calc(-50% + 24px), calc(-50% + 18px)) scale(1.3) rotate(0deg) scaleX(1);
            }
            25.01% {
              transform: translate(calc(-50% + 24px), calc(-50% + 18px)) scale(1.3) rotate(0deg) scaleX(-1);
            }
            50% {
              transform: translate(calc(-50% + 24px), calc(-50% + 18px)) scale(1.3) rotate(0deg) scaleX(-1);
            }
            50.01% {
              transform: translate(calc(-50% + 24px), calc(-50% + 18px)) scale(1.3) rotate(0deg) scaleX(1);
            }
            75% {
              transform: translate(calc(-50% + 24px), calc(-50% + 18px)) scale(1.3) rotate(0deg) scaleX(1);
            }
            75.01% {
              transform: translate(calc(-50% + 24px), calc(-50% + 18px)) scale(1.3) rotate(0deg) scaleX(-1);
            }
            100% {
              transform: translate(calc(-50% + 24px), calc(-50% + 18px)) scale(1.3) rotate(0deg) scaleX(-1);
            }
          }
        `}
      </style>
      <div
        className="page-container project-list-page"
        style={{
          position: "fixed",
          inset: 0,
          background: LIGHT_MONUMENT,
          minHeight: "100vh",
          width: "100vw",
        }}
      >
      {/* Section 1: Heading */}
      <div
        style={{
          margin: "32px auto 14px auto",
          width: "calc(100vw - 64px)",
          maxWidth: "100%",
          display: "flex",
          alignItems: "center",
          padding: "0 32px",
          boxSizing: "border-box",
          justifyContent: "center",
          position: "relative",
        }}
      >
        <Link to="/projects" style={{ position: "absolute", left: "40px", cursor: "pointer" }}>
          <img
            src={logo}
            alt="SGF Logo"
            style={{
              width: "120px",
              height: "auto",
            }}
          />
        </Link>
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <span style={{ position: "relative", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
            <span
              style={{
                fontSize: "2.2rem",
                display: "inline-block",
                animation: "flame-background 1.2s ease-in-out infinite",
                position: "absolute",
                zIndex: 0,
              }}
            >
              🔥
            </span>
            <span
              style={{
                fontSize: "1.8rem",
                display: "inline-block",
                animation: "flame-flicker 2.4s ease-in-out infinite",
                position: "relative",
                zIndex: 1,
              }}
            >
              🔥
            </span>
          </span>
          <h1
            style={{
              margin: 0,
              fontSize: "2.4rem",
              fontWeight: 700,
              color: PAGE_TEXT,
              letterSpacing: "1px",
            }}
          >
            Hot List
          </h1>
          <span style={{ position: "relative", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
            <span
              style={{
                fontSize: "2.2rem",
                display: "inline-block",
                animation: "flame-background 1.2s ease-in-out infinite",
                animationDelay: "0.6s",
                position: "absolute",
                zIndex: 0,
              }}
            >
              🔥
            </span>
            <span
              style={{
                fontSize: "1.8rem",
                display: "inline-block",
                animation: "flame-flicker 2.4s ease-in-out infinite",
                animationDelay: "1.2s",
                position: "relative",
                zIndex: 1,
              }}
            >
              🔥
            </span>
          </span>
        </div>
        <button
          onClick={handleNewItemClick}
          style={newAddressButtonStyle}
          onMouseEnter={
            newAddressUsesSavedStyle
              ? undefined
              : (e) => {
                  e.currentTarget.style.background = streamColorHover(STREAM.streamGreen);
                }
          }
          onMouseLeave={
            newAddressUsesSavedStyle
              ? undefined
              : (e) => {
                  e.currentTarget.style.background = STREAM.streamGreen;
                }
          }
        >
          + New Address
        </button>
      </div>

      {/* Sections 2 & 3 */}
      <div
        className="sections-container"
        style={{
          display: "flex",
          width: "calc(100vw - 64px)",
          maxWidth: "100%",
          marginLeft: "auto",
          marginRight: "auto",
          gap: "32px",
        }}
      >
        {/* Section 2: Menu */}
        <div
          className="sidebar-menu"
          style={{
            background: SECTION_GREY,
            borderRadius: "16px",
            width: "200px",
            minWidth: "200px",
            boxShadow: "0 4px 24px rgba(0,0,0,0.13)",
            padding: "32px 12px",
            boxSizing: "border-box",
            flexShrink: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "stretch",
            gap: "18px",
            color: MONUMENT,
          }}
        >
          {/* Menu Buttons */}
          <MainSidebarMenu activePath={location.pathname} />
          <div style={{ flex: 1 }} />
        </div>

        {/* Section 3: Project List */}
        <div
          className="content-section"
          style={{
            background: SECTION_GREY,
            borderRadius: "18px",
            flex: 1,
            minWidth: 0,
            minHeight: 0,
            boxShadow: "0 4px 24px rgba(0,0,0,0.10)",
            padding: "24px 32px",
            boxSizing: "border-box",
            color: MONUMENT,
            display: "flex",
            flexDirection: "column",
          }}
        >
          {loading ? (
            <div style={{ color: MONUMENT, fontSize: "1rem" }}>Loading...</div>
          ) : error ? (
            <div style={{ color: "#cc3333", fontSize: "1rem" }}>Error: {error}</div>
          ) : hotlistItems.length === 0 ? (
            <div style={{ color: MONUMENT, fontSize: "1rem" }}>No hotlist items yet. Click "+ New Address" to add one.</div>
          ) : (
            <div
              className="hotlist-flyout-stack"
              style={{
                flex: 1,
                minHeight: 0,
                overflow: "hidden",
                display: "flex",
                flexDirection: "column",
                gap: "16px",
                paddingTop: `${HOTLIST_FLYOUT_TOP_OFFSET_PX}px`,
                boxSizing: "border-box",
              }}
            >
              {renderHotlistFlyoutSection(
                "vic",
                sgfVicItems.length,
                sgfVicItems.length === 0 ? (
                  <div style={{ color: MONUMENT, fontSize: "0.9rem", fontStyle: "italic" }}>No items</div>
                ) : (
                  sgfVicItems.map((item) => renderHotlistRow(item, "vic"))
                )
              )}
              {renderHotlistFlyoutSection(
                "qld",
                sgfQldItems.length,
                sgfQldItems.length === 0 ? (
                  <div style={{ color: MONUMENT, fontSize: "0.9rem", fontStyle: "italic" }}>No items</div>
                ) : (
                  sgfQldItems.map((item) => renderHotlistRow(item, "qld"))
                )
              )}
              {renderHotlistFlyoutSection(
                "green",
                unassignedItems.length + greenStreamItems.length,
                unassignedItems.length === 0 && greenStreamItems.length === 0 ? (
                  <div style={{ color: MONUMENT, fontSize: "0.9rem", fontStyle: "italic" }}>No items</div>
                ) : (
                  <>
                    {unassignedItems.map((item) => renderHotlistRow(item, "neutral"))}
                    {greenStreamItems.map((item) => renderHotlistRow(item, "green"))}
                  </>
                )
              )}
              {renderOnIceSection(
                onIceItems.length,
                onIceItems.length === 0 ? (
                  <div style={{ color: MONUMENT, fontSize: "0.9rem", fontStyle: "italic" }}>No items</div>
                ) : (
                  onIceItems.map((item) => renderHotlistRow(item, "neutral", { onIce: true }))
                )
              )}
            </div>
          )}
        </div>
      </div>

      {/* Modals */}
      {notesModalItem ? (
        <ModalBackdrop onClick={handleCloseNotesModal} style={{ padding: "16px" }}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="hotlist-notes-title"
            style={{
              background: WHITE,
              borderRadius: "12px",
              padding: "20px 22px",
              width: "100%",
              maxWidth: "560px",
              maxHeight: "85vh",
              display: "flex",
              flexDirection: "column",
              gap: "12px",
              boxShadow: "0 8px 32px rgba(0,0,0,0.2)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "12px" }}>
              <h2 id="hotlist-notes-title" style={{ margin: 0, fontSize: "1.15rem", fontWeight: 700, color: MONUMENT }}>
                Notes
              </h2>
              <div style={{ display: "flex", alignItems: "center", gap: "10px", flexShrink: 0 }}>
                <span style={{ fontSize: "0.8rem", color: "#666" }}>
                  {notesSaveStatus === "saving" ? "Saving…" : null}
                  {notesSaveStatus === "saved" ? "Saved" : null}
                  {notesSaveStatus === "error" ? "Save failed" : null}
                </span>
                <button
                  type="button"
                  onClick={handleCloseNotesModal}
                  style={{
                    background: MONUMENT,
                    color: PAGE_TEXT,
                    border: "none",
                    borderRadius: "8px",
                    padding: "6px 12px",
                    fontSize: "0.85rem",
                    cursor: "pointer",
                  }}
                >
                  Close
                </button>
              </div>
            </div>
            <p style={{ margin: 0, fontSize: "0.88rem", color: "#555" }}>
              {`${notesModalItem.street || ""}, ${notesModalItem.suburb || ""}`.trim() || notesModalItem.name || "Entry"}
            </p>
            <p style={{ margin: 0, fontSize: "0.78rem", color: "#888" }}>
              Edits save automatically after you pause typing.
            </p>
            <textarea
              ref={notesTextAreaRef}
              value={notesModalText}
              onChange={(e) => setNotesModalText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  handleCloseNotesModal();
                }
              }}
              placeholder="Type notes here…"
              style={{
                width: "100%",
                minHeight: "260px",
                flex: 1,
                resize: "vertical",
                boxSizing: "border-box",
                padding: "12px",
                fontSize: "0.95rem",
                lineHeight: 1.45,
                border: `1px solid ${MONUMENT}33`,
                borderRadius: "8px",
                fontFamily: "inherit",
                color: MONUMENT,
              }}
            />
          </div>
        </ModalBackdrop>
      ) : null}

      {isNewItemOpen && (
        <>
          {currentModal === 1 && (
            <NewProject
              isOpen={true}
              onClose={handleModalClose}
              closeOnBackdropClick={false}
              formData={formData}
              onFormDataChange={handleFormDataChange}
              onNext={handleModalNext}
              streamOptions={hotlistProjectStreamOptions}
            />
          )}
          {currentModal === 2 && (
            <NewProject2
              isOpen={true}
              onClose={handleModalClose}
              closeOnBackdropClick={false}
              formData={formData}
              onFormDataChange={handleFormDataChange}
              onBack={handleModalBack}
              onNext={handleModalNext}
              nextLabel="Save entry"
            />
          )}
        </>
      )}

      {isEditItemOpen && (
        <>
          {currentModal === 1 && (
            <NewProject
              isOpen={true}
              onClose={handleModalClose}
              closeOnBackdropClick={false}
              formData={formData}
              onFormDataChange={handleFormDataChange}
              onNext={handleModalNext}
              streamOptions={hotlistProjectStreamOptions}
            />
          )}
          {currentModal === 2 && (
            <NewProject2
              isOpen={true}
              onClose={handleModalClose}
              closeOnBackdropClick={false}
              formData={formData}
              onFormDataChange={handleFormDataChange}
              onBack={handleModalBack}
              onNext={handleModalNext}
              nextLabel="Save"
            />
          )}
        </>
      )}

      {isSoldFlowOpen && (
        <>
          {currentModal === 3 && (
            <NewProject_3_ProjectCost
              isOpen={true}
              onClose={handleModalClose}
              formData={formData}
              onFormDataChange={handleFormDataChange}
              onBack={handleModalClose}
              onNext={() => setCurrentModal(4)}
            />
          )}
          {currentModal === 4 && (
            <NewProject_4_FoldersOption
              isOpen={true}
              onClose={handleModalClose}
              formData={formData}
              onFormDataChange={handleFormDataChange}
              onBack={() => setCurrentModal(3)}
              onYes={() => setCurrentModal(5)}
              onNo={async () => {
                try {
                  if (createdProjectForEmail?.id) {
                    setInvestorBackModal(4);
                    setCurrentModal(8);
                    return;
                  }
                  const project = await handleCreateProjectFromSold(formData);
                  if (project) {
                    const forEmail = {
                      ...project,
                      newJobDepositType: formData.depositType || "",
                      depositType: formData.depositType || "",
                    };
                    setCreatedProjectForEmail(forEmail);
                    handleFormDataChange({ ...formData, createdProject: forEmail });
                    if (project.access_token) {
                      createdProjectTokenRef.current = project.access_token;
                    }
                  }
                  setInvestorBackModal(4);
                  setCurrentModal(8);
                } catch (e) {
                  // Error already shown in handleCreateProjectFromSold
                }
              }}
            />
          )}
          {currentModal === 5 && (
            <NewProject_5_PDFUpload
              isOpen={true}
              onClose={handleModalClose}
              formData={formData}
              onFormDataChange={handleFormDataChange}
              onBack={() => setCurrentModal(4)}
              onNext={(project) => {
                if (project) {
                  setCreatedProjectForEmail({
                    ...project,
                    newJobDepositType: formData.depositType || "",
                    depositType: formData.depositType || "",
                  });
                  if (project.access_token) {
                    createdProjectTokenRef.current = project.access_token;
                  }
                }
                setInvestorBackModal(5);
                setCurrentModal(8);
              }}
              onCreate={handleCreateProjectFromSold}
            />
          )}
          {currentModal === 8 && (
            <NewProject_InvestorClient
              isOpen={true}
              project={createdProjectForEmail}
              onBack={() => setCurrentModal(investorBackModal)}
              onContinue={() => setCurrentModal(6)}
            />
          )}
          {currentModal === 6 && (
            <NewProject_6_EmailInternal
              isOpen={true}
              onClose={handleModalClose}
              createdProjectForEmail={createdProjectForEmail}
              onSendSuccess={() => setCurrentModal(7)}
            />
          )}
          {currentModal === 7 && (
            <NewProject_7_EmailClient
              isOpen={true}
              onClose={handleModalClose}
              createdProjectForEmail={createdProjectForEmail}
            />
          )}
        </>
      )}

      {soldPreviewOpen && (
        <ModalBackdrop>
          <div
            role="dialog"
            aria-modal="true"
            style={{
              background: WHITE,
              borderRadius: "12px",
              padding: "24px",
              maxWidth: "800px",
              width: "100%",
              maxHeight: "90vh",
              overflowY: "auto",
              boxShadow: "0 16px 48px rgba(0,0,0,0.25)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
              <h2 style={{ margin: 0, fontSize: "1.5rem", color: MONUMENT }}>Preview & Send Email</h2>
              <button
                onClick={() => {
                  setSoldPreviewOpen(false);
                  setSoldPreviewItem(null);
                }}
                style={{ background: "transparent", border: "none", fontSize: "1.5rem", cursor: "pointer", color: MONUMENT }}
              >
                ×
              </button>
            </div>

            {soldPreviewPreparing ? (
              <div style={{ textAlign: "center", padding: "40px", color: MONUMENT }}>Preparing email...</div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                <div style={{ fontSize: "0.9rem", color: "#666" }}>
                  Template: <strong>Hotlist Sold</strong>
                  {soldPreviewItem ? ` | ${soldPreviewItem.street || ""}, ${soldPreviewItem.suburb || ""}` : ""}
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "0.9rem", color: UI.textMuted, marginBottom: "6px", fontWeight: 500 }}>To</label>
                  <input value={soldEmailTo} onChange={(e) => setSoldEmailTo(e.target.value)} style={{ width: "100%", padding: "10px 12px", borderRadius: "8px", border: `1px solid ${SECTION_GREY}`, fontSize: "1rem", boxSizing: "border-box" }} />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "0.9rem", color: UI.textMuted, marginBottom: "6px", fontWeight: 500 }}>From</label>
                  <input value={soldEmailFrom} onChange={(e) => setSoldEmailFrom(e.target.value)} style={{ width: "100%", padding: "10px 12px", borderRadius: "8px", border: `1px solid ${SECTION_GREY}`, fontSize: "1rem", boxSizing: "border-box" }} />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "0.9rem", color: UI.textMuted, marginBottom: "6px", fontWeight: 500 }}>Subject</label>
                  <input value={soldEmailSubject} onChange={(e) => setSoldEmailSubject(e.target.value)} style={{ width: "100%", padding: "10px 12px", borderRadius: "8px", border: `1px solid ${SECTION_GREY}`, fontSize: "1rem", boxSizing: "border-box" }} />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "0.9rem", color: UI.textMuted, marginBottom: "6px", fontWeight: 500 }}>Email Preview</label>
                  <div contentEditable suppressContentEditableWarning onInput={(e) => setSoldEmailBody(e.currentTarget.innerHTML)} dangerouslySetInnerHTML={{ __html: soldEmailBody || "" }} style={{ width: "100%", minHeight: "220px", maxHeight: "42vh", overflowY: "auto", padding: "12px", borderRadius: "8px", border: `1px solid ${SECTION_GREY}`, background: WHITE, fontSize: "1rem", color: MONUMENT, boxSizing: "border-box" }} />
                </div>
                <div style={{ display: "flex", justifyContent: "flex-end", gap: "12px", marginTop: "4px" }}>
                  <button type="button" onClick={() => { setSoldPreviewOpen(false); setSoldPreviewItem(null); }} style={{ background: SECTION_GREY, color: MONUMENT, border: "none", borderRadius: "8px", padding: "10px 20px", fontSize: "0.95rem", fontWeight: 500, cursor: "pointer" }}>Cancel</button>
                  <button type="button" onClick={handleSendSoldEmail} style={{ background: MONUMENT, color: WHITE, border: "none", borderRadius: "8px", padding: "10px 20px", fontSize: "0.95rem", fontWeight: 500, cursor: "pointer" }}>Send</button>
                </div>
              </div>
            )}
          </div>
        </ModalBackdrop>
      )}
      {soldAttachmentModalOpen && (
        <ModalBackdrop>
          <div
            role="dialog"
            aria-modal="true"
            style={{
              background: WHITE,
              borderRadius: "12px",
              padding: "24px",
              maxWidth: "560px",
              width: "100%",
              boxShadow: "0 16px 48px rgba(0,0,0,0.25)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 style={{ margin: "0 0 10px 0", fontSize: "1.35rem", color: MONUMENT, fontWeight: 600 }}>
              Sold Email Attachment
            </h2>
            <p style={{ margin: "0 0 14px 0", fontSize: "0.95rem", color: LIGHT_MONUMENT }}>
              Drag in the PDF to attach to the Sold email.
            </p>
            <div
              onDragEnter={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setSoldAttachmentDragging(true);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setSoldAttachmentDragging(false);
              }}
              onDrop={handleSoldAttachmentDrop}
              onClick={() => document.getElementById("hotlist-sold-pdf-input")?.click()}
              style={{
                border: `2px dashed ${soldAttachmentDragging ? MONUMENT : "#ccc"}`,
                borderRadius: "12px",
                padding: "34px 16px",
                textAlign: "center",
                cursor: "pointer",
                background: soldAttachmentDragging ? "rgba(50,50,51,0.05)" : WHITE,
                marginBottom: "14px",
              }}
            >
              <div style={{ fontSize: "2rem", marginBottom: "8px" }}>📄</div>
              <div style={{ color: MONUMENT, fontWeight: 600 }}>
                {soldAttachmentFile ? soldAttachmentFile.name : "Drop PDF here or click to browse"}
              </div>
              <div style={{ color: "#666", fontSize: "0.9rem", marginTop: "6px" }}>PDF only</div>
              <input
                id="hotlist-sold-pdf-input"
                type="file"
                accept=".pdf,application/pdf"
                style={{ display: "none" }}
                onChange={(e) => handleSoldAttachmentSelect(e.target.files?.[0])}
              />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "12px" }}>
              <button
                type="button"
                onClick={() => {
                  setSoldAttachmentModalOpen(false);
                  setSoldPreviewItem(null);
                  setSoldAttachmentFile(null);
                }}
                style={{
                  background: SECTION_GREY,
                  color: MONUMENT,
                  border: "none",
                  borderRadius: "8px",
                  padding: "10px 20px",
                  fontSize: "0.95rem",
                  fontWeight: 500,
                  cursor: "pointer",
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSoldAttachmentNext}
                style={{
                  background: MONUMENT,
                  color: PAGE_TEXT,
                  border: "none",
                  borderRadius: "8px",
                  padding: "10px 20px",
                  fontSize: "0.95rem",
                  fontWeight: 500,
                  cursor: "pointer",
                }}
              >
                Next
              </button>
            </div>
          </div>
        </ModalBackdrop>
      )}
      </div>
    </>
  );
}
