import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { PROJECT_STATUS_OPTIONS as STATUS_OPTIONS, isCancelledStatus } from "../utils/projectStatus";
import { CLASSIFICATION_OPTIONS } from "../utils/classifications";

import { UI, MENU, INDICATOR } from "../utils/uiThemeTokens.js";
import { streamColorHover } from "../utils/streamColors.js";
import { buildSavedButtonStyle } from "../utils/uiButtonStyles.js";
import { openAuthedPdfInNewTab } from "../utils/openAuthedPdf.js";
import { getApiHeaders, isUserAdmin } from "../utils/auth";
import { registerProjectSaveFlush, trackProjectMutation } from "../utils/projectsListCache";
import CancelledJobEmailPreview from "./CancelledJobEmailPreview";
const MONUMENT = UI.textPrimary;
const WHITE = UI.cardBg;
const FIELD_OUTLINE = `1px solid ${UI.outline}`;
const API_URL = "";
const SPECS_OPTIONS = ["Affordable", "Superior"];
const ON_HOLD_REASONS = ["Finance", "Waiting Deposit", "Covenant"];

const RENOVATION_DUPLICATE_BUTTON_ID = 4;
const PROPOSAL_BUTTON_ID = 3;
const PROJECT_FOLDER_BUTTON_ID = 5;

/** Align action buttons with sidebar Back to Main (same as Drawings page). */
const PROJECT_PANEL_HEIGHT_PX = 758;
const SIDEBAR_BELOW_GREEN_MENU_PX = 154;
const PROJECT_INFO_HEADER_OFFSET_PX = 74;
const PROJECT_INFO_BODY_MAX_HEIGHT_PX =
  PROJECT_PANEL_HEIGHT_PX - SIDEBAR_BELOW_GREEN_MENU_PX - PROJECT_INFO_HEADER_OFFSET_PX;
const PROJECT_INFO_ACTION_ZONE_HEIGHT_PX = SIDEBAR_BELOW_GREEN_MENU_PX - 24;
const PROJECT_INFO_COL1_WIDTH_PX = 380;

function mergeProjectInfoButtonStyle(styleId, fallback) {
  const saved = buildSavedButtonStyle(styleId, true);
  return saved ? { ...saved, lineHeight: "1.2" } : fallback;
}

function getLongestText(arr, include = "") {
  return arr.concat(include ? [include] : []).reduce(
    (longest, curr) => (curr.length > longest.length ? curr : longest),
    ""
  );
}

function isQldState(value) {
  const s = (value || "").trim().toUpperCase();
  if (s === "QLD") return true;
  if (s.includes("QLD")) return true;
  if (s.includes("QUEENSLAND")) return true;
  return false;
}

export default function ProjectInfo({ project, onUpdate, onRequestRenovationDuplicate, onRequestLinkRenovationDuplicate }) {
  const navigate = useNavigate();
  const [status, setStatus] = useState(project?.status || "");
  const [street, setStreet] = useState(project?.street || "");
  const [suburb, setSuburb] = useState(project?.suburb || "");
  const [state, setState] = useState(project?.state || "");
  const [specs, setSpecs] = useState(project?.specs || "");
  const [classification, setClassification] = useState(project?.classification || "");
  const [projectInfoNotes, setProjectInfoNotes] = useState(project?.project_info_notes || "");
  const [onHold, setOnHold] = useState(project?.on_hold === 'true' || project?.on_hold === true);
  const [onHoldReason, setOnHoldReason] = useState(project?.on_hold_reason || "");
  const [qpNumber, setQpNumber] = useState(project?.qp_number || "");
  const [openingProjectFolder, setOpeningProjectFolder] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [showPathOpen, setShowPathOpen] = useState(false);
  const [pathDraft, setPathDraft] = useState("");
  const [pathLoading, setPathLoading] = useState(false);
  const [pathSaving, setPathSaving] = useState(false);
  const [pathError, setPathError] = useState("");
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [cancelConfirmPrevious, setCancelConfirmPrevious] = useState("");
  const [cancelConfirmBusy, setCancelConfirmBusy] = useState(false);
  const [cancelEmailOpen, setCancelEmailOpen] = useState(false);
  const [, setUiButtonStyleRevision] = useState(0);

  // Use ref to track latest values for saving
  const valuesRef = useRef({ status, street, suburb, state, specs, classification, projectInfoNotes, onHold, onHoldReason, qpNumber });

  // Update ref whenever state changes
  useEffect(() => {
    valuesRef.current = { status, street, suburb, state, specs, classification, projectInfoNotes, onHold, onHoldReason, qpNumber };
  }, [status, street, suburb, state, specs, classification, projectInfoNotes, onHold, onHoldReason, qpNumber]);
  
  // For autosizing selects (now fixed at 300px)
  const statusSelectRef = useRef(null);
  const fileInputRef = useRef(null);
  /** Debounced PUT for street / suburb / state / QP (same payload as notes blur save). */
  const projectInfoSaveTimerRef = useRef(null);
  const saveAllFieldsRef = useRef(null);

  useEffect(() => {
    if (projectInfoSaveTimerRef.current) {
      clearTimeout(projectInfoSaveTimerRef.current);
      projectInfoSaveTimerRef.current = null;
    }
    setStatus(project?.status || "");
    setStreet(project?.street || "");
    setSuburb(project?.suburb || "");
    setState(project?.state || "");
    setSpecs(project?.specs || "");
    setClassification(project?.classification || "");
    setProjectInfoNotes(project?.project_info_notes || "");
    setOnHold(project?.on_hold === "true" || project?.on_hold === true);
    setOnHoldReason(project?.on_hold_reason || "");
    setQpNumber(project?.qp_number || "");
  }, [project?.id]);

  useEffect(() => {
    return () => {
      if (projectInfoSaveTimerRef.current) {
        clearTimeout(projectInfoSaveTimerRef.current);
        projectInfoSaveTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    isUserAdmin()
      .then((ok) => {
        if (!cancelled) setIsAdmin(Boolean(ok));
      })
      .catch(() => {
        if (!cancelled) setIsAdmin(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const refresh = () => setUiButtonStyleRevision((n) => n + 1);
    window.addEventListener("sgf-ui-button-styles-change", refresh);
    window.addEventListener("sgf-ui-theme-change", refresh);
    return () => {
      window.removeEventListener("sgf-ui-button-styles-change", refresh);
      window.removeEventListener("sgf-ui-theme-change", refresh);
    };
  }, []);

  function scheduleProjectInfoAutosave() {
    if (projectInfoSaveTimerRef.current) {
      clearTimeout(projectInfoSaveTimerRef.current);
    }
    projectInfoSaveTimerRef.current = setTimeout(() => {
      projectInfoSaveTimerRef.current = null;
      void saveAllFields();
    }, 550);
  }

  async function saveAllFields() {
    if (!project?.id) return;
    const currentValues = valuesRef.current;
    // Derive name from street + suburb
    const projectName = `${currentValues.street}, ${currentValues.suburb}`.trim() || "";
    try {
      const response = await trackProjectMutation(
        fetch(`${API_URL}/api/projects/${project.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: projectName,
          status: currentValues.status,
          street: currentValues.street,
          suburb: currentValues.suburb,
          state: currentValues.state,
          specs: currentValues.specs || null,
          classification: currentValues.classification || null,
          project_info_notes: currentValues.projectInfoNotes || null,
          on_hold: currentValues.onHold || null,
          on_hold_reason: currentValues.onHold ? (currentValues.onHoldReason || null) : null,
          project_cost: project?.project_cost || null,
          deposit: project?.deposit || null,
          ...(isQldState(currentValues.state)
            ? { qp_number: (currentValues.qpNumber || "").trim() || null }
            : {}),
        }),
        })
      );
      if (!response.ok) {
        const errorText = await response.text().catch(() => response.statusText);
        console.error("Error saving fields - Status:", response.status, "Error:", errorText);
        return;
      }
      
      // Parse response but don't block on it
      const savedData = await response.json().catch(() => null);
      console.log("Successfully saved all fields:", savedData);
      
      // CRITICAL: ALWAYS call onUpdate after successful save - this refreshes the project data
      if (onUpdate) {
        console.log("Calling onUpdate to refresh project data...");
        onUpdate();
      } else {
        console.warn("onUpdate is not defined! Autosave will not refresh data.");
      }
    } catch (error) {
      console.error("Error saving fields:", error);
    }
  }
  saveAllFieldsRef.current = saveAllFields;

  useEffect(() => {
    return registerProjectSaveFlush(() => {
      if (!projectInfoSaveTimerRef.current) return;
      clearTimeout(projectInfoSaveTimerRef.current);
      projectInfoSaveTimerRef.current = null;
      return saveAllFieldsRef.current?.();
    });
  }, []);

  async function saveField(fieldName, value) {
    if (!project?.id) {
      console.error("Cannot save: no project ID");
      return;
    }
    const currentValues = valuesRef.current;
    // Derive name from street + suburb
    const projectName = `${currentValues.street}, ${currentValues.suburb}`.trim() || "";
    try {
      const updateData = {
        name: projectName,
        status: currentValues.status,
        street: currentValues.street,
        suburb: currentValues.suburb,
        state: currentValues.state,
        project_cost: project?.project_cost || null,
        deposit: project?.deposit || null,
        on_hold: currentValues.onHold || null,
        on_hold_reason: currentValues.onHold ? (currentValues.onHoldReason || null) : null,
        [fieldName]: value,
      };
      console.log("Saving field:", fieldName, "=", value, "Update data:", updateData);
      const response = await trackProjectMutation(
        fetch(`${API_URL}/api/projects/${project.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(updateData),
        })
      );
      if (!response.ok) {
        const errorText = await response.text().catch(() => response.statusText);
        console.error("Error saving field - Status:", response.status, "Error:", errorText);
      } else {
        const savedData = await response.json().catch(() => null);
        console.log("Successfully saved:", savedData);
        console.log("on_hold value in saved data:", savedData?.on_hold, "type:", typeof savedData?.on_hold);
        // Silently update parent state with saved data (no flash)
        if (onUpdate) {
          onUpdate();
        }
      }
    } catch (error) {
      console.error("Error saving field:", error);
    }
  }

  async function handleStatusChange(e) {
    const newStatus = e.target.value;
    if (isCancelledStatus(newStatus) && !isCancelledStatus(status)) {
      setCancelConfirmPrevious(status);
      setStatus(newStatus);
      valuesRef.current.status = newStatus;
      setCancelConfirmOpen(true);
      return;
    }
    setStatus(newStatus);
    valuesRef.current.status = newStatus;
    if (isCancelledStatus(newStatus)) {
      setOnHold(false);
      setOnHoldReason("");
      valuesRef.current.onHold = false;
      valuesRef.current.onHoldReason = "";
    }
    console.log("Saving status:", newStatus);
    await saveField("status", newStatus);
  }

  function dismissCancelConfirm() {
    if (cancelConfirmBusy) return;
    const previous = cancelConfirmPrevious || "";
    setStatus(previous);
    valuesRef.current.status = previous;
    setCancelConfirmOpen(false);
    setCancelConfirmPrevious("");
  }

  function finishCancelledFlow() {
    setCancelEmailOpen(false);
    navigate("/menu");
  }

  async function confirmCancelProject() {
    if (cancelConfirmBusy) return;
    setCancelConfirmBusy(true);
    try {
      setOnHold(false);
      setOnHoldReason("");
      valuesRef.current.onHold = false;
      valuesRef.current.onHoldReason = "";
      valuesRef.current.status = "Cancelled";
      setStatus("Cancelled");
      await saveField("status", "Cancelled");
      setCancelConfirmOpen(false);
      setCancelConfirmPrevious("");
      setCancelEmailOpen(true);
    } finally {
      setCancelConfirmBusy(false);
    }
  }

  async function handleOnHoldChange(e) {
    const newValue = e.target.checked;
    const nextReason = newValue ? valuesRef.current.onHoldReason : "";
    setOnHold(newValue);
    setOnHoldReason(nextReason);
    valuesRef.current.onHold = newValue;
    valuesRef.current.onHoldReason = nextReason;
    console.log("Saving on_hold:", newValue);
    await saveField("on_hold", newValue);
  }

  async function handleOnHoldReasonChange(e) {
    const newValue = e.target.value;
    setOnHoldReason(newValue);
    valuesRef.current.onHoldReason = newValue;
    await saveField("on_hold_reason", newValue || null);
  }

  function handleStreetChange(e) {
    const newValue = e.target.value;
    setStreet(newValue);
    valuesRef.current.street = newValue;
    scheduleProjectInfoAutosave();
  }

  function handleSuburbChange(e) {
    const newValue = e.target.value;
    setSuburb(newValue);
    valuesRef.current.suburb = newValue;
    scheduleProjectInfoAutosave();
  }

  function handleStateChange(e) {
    const newValue = e.target.value;
    setState(newValue);
    valuesRef.current.state = newValue;
    scheduleProjectInfoAutosave();
  }

  function handleQpNumberChange(e) {
    const newValue = e.target.value;
    setQpNumber(newValue);
    valuesRef.current.qpNumber = newValue;
    scheduleProjectInfoAutosave();
  }

  async function handleSpecsChange(e) {
    const newValue = e.target.value;
    setSpecs(newValue);
    valuesRef.current.specs = newValue;
    console.log("Saving specs:", newValue);
    await saveField("specs", newValue);
  }

  async function handleClassificationChange(e) {
    const newValue = e.target.value;
    setClassification(newValue);
    valuesRef.current.classification = newValue;
    console.log("Saving classification:", newValue);
    await saveField("classification", newValue);
  }

  function handleProjectInfoNotesChange(e) {
    const newValue = e.target.value;
    setProjectInfoNotes(newValue);
    valuesRef.current.projectInfoNotes = newValue;
  }

  async function openShowPath() {
    if (!project?.id || !isAdmin) return;
    setShowPathOpen(true);
    setPathLoading(true);
    setPathError("");
    setPathDraft("");
    try {
      const res = await fetch(`${API_URL}/api/projects/${project.id}/folder-path`, {
        method: "GET",
        headers: getApiHeaders(),
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not load the project path");
      setPathDraft(data.path || "");
    } catch (err) {
      setPathError(err.message || "Could not load the project path");
    } finally {
      setPathLoading(false);
    }
  }

  async function saveShowPath() {
    if (!project?.id || pathSaving) return;
    const next = pathDraft.trim();
    if (!next) {
      setPathError("Enter the project folder path.");
      return;
    }
    setPathSaving(true);
    setPathError("");
    try {
      const res = await fetch(`${API_URL}/api/projects/${project.id}/folder-path`, {
        method: "PUT",
        headers: getApiHeaders(),
        credentials: "include",
        body: JSON.stringify({ path: next }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save the project path");
      setShowPathOpen(false);
      if (onUpdate) onUpdate();
    } catch (err) {
      setPathError(err.message || "Could not save the project path");
    } finally {
      setPathSaving(false);
    }
  }

  async function handleOpenProjectFolder() {
    if (!project?.id || openingProjectFolder) return;
    setOpeningProjectFolder(true);
    try {
      const res = await fetch(`${API_URL}/api/projects/${project.id}/open-project-folder`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(data.error || `Could not open project folder (${res.status}).`);
      }
    } catch (err) {
      console.error("Open project folder failed:", err);
      alert(err.message || "Could not open project folder.");
    } finally {
      setOpeningProjectFolder(false);
    }
  }

  const renovationDuplicateButtonStyle = mergeProjectInfoButtonStyle(RENOVATION_DUPLICATE_BUTTON_ID, {
    padding: "10px 12px",
    borderRadius: "8px",
    border: FIELD_OUTLINE,
    fontSize: "0.9rem",
    fontWeight: 500,
    color: MONUMENT,
    background: INDICATOR.orange,
    cursor: "pointer",
    boxSizing: "border-box",
    transition: "background 0.17s",
    flexShrink: 0,
  });
  const proposalButtonStyle = mergeProjectInfoButtonStyle(PROPOSAL_BUTTON_ID, {
    background: MENU.purple,
    color: MENU.activeText,
    border: FIELD_OUTLINE,
    borderRadius: "10px",
    padding: "10px 20px",
    fontSize: "0.9rem",
    fontWeight: 500,
    cursor: "pointer",
    transition: "background 0.17s, border-color 0.17s",
  });
  const projectFolderButtonStyle = mergeProjectInfoButtonStyle(PROJECT_FOLDER_BUTTON_ID, {
    padding: "10px 20px",
    borderRadius: "10px",
    border: FIELD_OUTLINE,
    fontSize: "0.9rem",
    fontWeight: 500,
    color: MONUMENT,
    background: WHITE,
    cursor: "pointer",
    boxSizing: "border-box",
    flexShrink: 0,
  });
  const renovationUsesSavedStyle = Boolean(buildSavedButtonStyle(RENOVATION_DUPLICATE_BUTTON_ID, true));
  const proposalUsesSavedStyle = Boolean(buildSavedButtonStyle(PROPOSAL_BUTTON_ID, true));

  const showLinkRenovationButton =
    (project?.classification || "").trim() !== "Renovation" &&
    typeof onRequestLinkRenovationDuplicate === "function" &&
    !(
      Array.isArray(project?.duplicate_linked_project_ids) &&
      project.duplicate_linked_project_ids.length > 0
    ) &&
    (project?.duplicate_source_project_id == null ||
      String(project.duplicate_source_project_id).trim() === "");

  const projectInfoFieldBoxStyle = {
    border: FIELD_OUTLINE,
    borderRadius: "8px",
    padding: "12px",
    background: WHITE,
    boxSizing: "border-box",
  };

  const projectInfoLabelStyle = {
    fontSize: "0.9rem",
    color: UI.textMuted,
    marginBottom: "6px",
    flexShrink: 0,
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0, height: "100%" }}>
      <h2 style={{ fontSize: "1.15rem", marginTop: 0, color: MONUMENT, flexShrink: 0 }}>
        Project Info
      </h2>
      {project && (
        <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
          <div
            style={{
              marginTop: "24px",
              display: "flex",
              gap: "20px",
              flexWrap: "nowrap",
              alignItems: "stretch",
              flex: "1 1 auto",
              minHeight: 0,
              maxHeight: `${PROJECT_INFO_BODY_MAX_HEIGHT_PX}px`,
              overflow: "hidden",
            }}
          >
          {/* Column 1 */}
          <div
            style={{
              flex: `0 0 ${PROJECT_INFO_COL1_WIDTH_PX}px`,
              width: `${PROJECT_INFO_COL1_WIDTH_PX}px`,
              maxWidth: `${PROJECT_INFO_COL1_WIDTH_PX}px`,
              display: "flex",
              flexDirection: "column",
              height: "100%",
              minHeight: 0,
            }}
          >
            <div
              style={{
                ...projectInfoFieldBoxStyle,
                flex: 1,
                display: "flex",
                flexDirection: "column",
                minHeight: 0,
                overflowY: "auto",
              }}
            >
            <div style={{ marginBottom: "16px", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "12px" }}>
              <div style={{ ...projectInfoLabelStyle, marginBottom: 0, whiteSpace: "nowrap" }}>Status</div>
              <select
                ref={statusSelectRef}
                name="status"
                data-field="status"
                value={status}
                onChange={handleStatusChange}
                style={{
                  width: `${getLongestText(STATUS_OPTIONS, status).length + 2.5}ch`,
                  padding: "10px 12px",
                  borderRadius: "8px",
                  border: FIELD_OUTLINE,
                  fontSize: "1rem",
                  color: MONUMENT,
                  background: WHITE,
                  boxSizing: "border-box",
                  cursor: "pointer",
                  flexShrink: 0,
                }}
              >
                {STATUS_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>
            <div style={{ marginBottom: "16px", display: "flex", alignItems: "center", gap: "12px" }}>
              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  cursor: "pointer",
                  flexShrink: 0,
                }}
              >
                <input
                  type="checkbox"
                  checked={onHold}
                  onChange={handleOnHoldChange}
                  style={{
                    width: "18px",
                    height: "18px",
                    cursor: "pointer",
                  }}
                />
                <span style={{ fontSize: "0.9rem", color: UI.textMuted, whiteSpace: "nowrap" }}>On Hold</span>
              </label>
              <select
                name="on_hold_reason"
                value={onHold ? onHoldReason : ""}
                onChange={handleOnHoldReasonChange}
                disabled={!onHold}
                style={{
                  flex: 1,
                  minWidth: 0,
                  padding: "10px 12px",
                  borderRadius: "8px",
                  border: FIELD_OUTLINE,
                  fontSize: "1rem",
                  color: MONUMENT,
                  background: WHITE,
                  boxSizing: "border-box",
                  cursor: onHold ? "pointer" : "default",
                  opacity: onHold ? 1 : 0.65,
                }}
              >
                <option value="">Select reason...</option>
                {ON_HOLD_REASONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>
            <div style={{ marginBottom: "16px" }}>
              <div style={{ fontSize: "0.9rem", color: UI.textMuted, marginBottom: "6px" }}>
                Street
              </div>
              <input
                type="text"
                name="street"
                data-field="street"
                value={street}
                onChange={handleStreetChange}
                style={{
                  width: "100%",
                  padding: "10px 12px",
                  borderRadius: "8px",
                  border: FIELD_OUTLINE,
                  fontSize: "1rem",
                  color: MONUMENT,
                  background: WHITE,
                  boxSizing: "border-box",
                }}
              />
            </div>
            <div style={{ marginBottom: "16px", width: "100%" }}>
              <div style={{ display: "flex", gap: "12px", alignItems: "flex-end" }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: "0.9rem", color: UI.textMuted, marginBottom: "6px" }}>
                    Suburb
                  </div>
                  <input
                    type="text"
                    name="suburb"
                    data-field="suburb"
                    value={suburb}
                    onChange={handleSuburbChange}
                    style={{
                      width: "100%",
                      padding: "10px 12px",
                      borderRadius: "8px",
                      border: FIELD_OUTLINE,
                      fontSize: "1rem",
                      color: MONUMENT,
                      background: WHITE,
                      boxSizing: "border-box",
                    }}
                  />
                </div>
                <div style={{ flex: "0 0 auto" }}>
                  <div style={{ fontSize: "0.9rem", color: UI.textMuted, marginBottom: "6px" }}>
                    State
                  </div>
                  <input
                    type="text"
                    name="state"
                    data-field="state"
                    value={state}
                    onChange={handleStateChange}
                    style={{
                      width: `${getLongestText(["VIC", "QLD", "NSW", "SA", "WA", "TAS", "NT", "ACT"], state).length + 2.5}ch`,
                      padding: "10px 12px",
                      borderRadius: "8px",
                      border: FIELD_OUTLINE,
                      fontSize: "1rem",
                      color: MONUMENT,
                      background: WHITE,
                      boxSizing: "border-box",
                    }}
                  />
                </div>
              </div>
            </div>
            <div
              style={{
                marginBottom: "16px",
                display: "flex",
                flexWrap: "wrap",
                gap: "12px",
                alignItems: "flex-end",
              }}
            >
              <div style={{ flexShrink: 0, width: "max-content" }}>
                <div style={projectInfoLabelStyle}>Specs</div>
                <select
                  name="specs"
                  value={specs}
                  onChange={handleSpecsChange}
                  style={{
                    width: `${getLongestText([...SPECS_OPTIONS, "Select specs..."], specs).length + 2.5}ch`,
                    padding: "10px 12px",
                    borderRadius: "8px",
                    border: FIELD_OUTLINE,
                    fontSize: "1rem",
                    color: MONUMENT,
                    background: WHITE,
                    boxSizing: "border-box",
                    cursor: "pointer",
                  }}
                >
                  <option value="">Select specs...</option>
                  {SPECS_OPTIONS.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </div>
              <div style={{ flexShrink: 0, width: "max-content" }}>
                <div style={projectInfoLabelStyle}>Classification</div>
                <select
                  name="classification"
                  value={classification}
                  onChange={handleClassificationChange}
                  style={{
                    width: `${getLongestText([...CLASSIFICATION_OPTIONS, "Select classification..."], classification).length + 2.5}ch`,
                    padding: "10px 12px",
                    borderRadius: "8px",
                    border: FIELD_OUTLINE,
                    fontSize: "1rem",
                    color: MONUMENT,
                    background: WHITE,
                    boxSizing: "border-box",
                    cursor: "pointer",
                  }}
                >
                  <option value="">Select classification...</option>
                  {CLASSIFICATION_OPTIONS.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {(project?.classification || "").trim() === "Renovation" &&
              typeof onRequestRenovationDuplicate === "function" &&
              !(
                Array.isArray(project?.duplicate_linked_project_ids) &&
                project.duplicate_linked_project_ids.length > 0
              ) &&
              (project?.duplicate_source_project_id == null ||
                String(project.duplicate_source_project_id).trim() === "") && (
              <div style={{ marginBottom: "16px" }}>
                <button
                  type="button"
                  onClick={() => onRequestRenovationDuplicate()}
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    borderRadius: "8px",
                    border: `1px solid ${MONUMENT}`,
                    fontSize: "0.95rem",
                    fontWeight: 600,
                    color: WHITE,
                    background: MONUMENT,
                    cursor: "pointer",
                    boxSizing: "border-box",
                  }}
                >
                  Duplicate & Link SSD
                </button>
                <div style={{ fontSize: "0.75rem", color: UI.textMuted, marginTop: "6px", lineHeight: 1.35 }}>
                  New job number and sales entry; re-use the same Windows job folder (no new folder).
                </div>
              </div>
            )}
            {isQldState(state) && (
              <div style={{ marginBottom: "16px" }}>
                <div style={{ fontSize: "0.9rem", color: UI.textMuted, marginBottom: "6px" }}>
                  QP Number
                </div>
                <input
                  type="text"
                  name="qp_number"
                  data-field="qp_number"
                  value={qpNumber}
                  onChange={handleQpNumberChange}
                  placeholder="Queensland project number"
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    borderRadius: "8px",
                    border: FIELD_OUTLINE,
                    fontSize: "1rem",
                    color: MONUMENT,
                    background: WHITE,
                    boxSizing: "border-box",
                  }}
                />
              </div>
            )}
            </div>
          </div>

          {/* Column 2 - Notes */}
          <div
            style={{
              flex: "0 0 300px",
              width: "300px",
              maxWidth: "300px",
              display: "flex",
              flexDirection: "column",
              height: "100%",
              minHeight: 0,
            }}
          >
            <div
              style={{
                ...projectInfoFieldBoxStyle,
                flex: 1,
                display: "flex",
                flexDirection: "column",
                minHeight: 0,
              }}
            >
              <div style={projectInfoLabelStyle}>Notes</div>
              <textarea
                name="project_info_notes"
                value={projectInfoNotes}
                onChange={handleProjectInfoNotesChange}
                onBlur={() => void saveAllFields()}
                placeholder="Add project notes..."
                style={{
                  width: "100%",
                  flex: 1,
                  padding: 0,
                  border: "none",
                  outline: "none",
                  fontSize: "1rem",
                  color: MONUMENT,
                  background: "transparent",
                  boxSizing: "border-box",
                  resize: "none",
                  fontFamily: "inherit",
                  overflowY: "auto",
                  minHeight: 0,
                }}
              />
            </div>
          </div>

          {/* Column 3 - Project Log */}
          <div
            style={{
              flex: "1 1 0",
              minWidth: "120px",
              display: "flex",
              flexDirection: "column",
              height: "100%",
              minHeight: 0,
            }}
          >
            <div
              style={{
                ...projectInfoFieldBoxStyle,
                flex: 1,
                display: "flex",
                flexDirection: "column",
                minHeight: 0,
              }}
            >
              <div style={projectInfoLabelStyle}>Project Log</div>
              <div
                style={{
                  width: "100%",
                  flex: 1,
                  padding: 0,
                  fontSize: "0.9rem",
                  color: MONUMENT,
                  background: "transparent",
                  boxSizing: "border-box",
                  overflowY: "auto",
                  fontFamily: "monospace",
                  whiteSpace: "pre-wrap",
                  wordBreak: "break-word",
                  minHeight: 0,
                }}
              >
                {project?.project_log || "No log entries yet."}
              </div>
            </div>
          </div>

          </div>

          <div
            style={{
              flexShrink: 0,
              minHeight: `${PROJECT_INFO_ACTION_ZONE_HEIGHT_PX}px`,
              marginTop: "auto",
              display: "flex",
              alignItems: "flex-end",
              flexWrap: "wrap",
              gap: "12px",
              paddingBottom: "12px",
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,application/pdf"
              style={{ display: "none" }}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file || !project?.id) return;

                if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
                  alert("Please select a PDF file.");
                  e.target.value = "";
                  return;
                }

                const formData = new FormData();
                formData.append("file", file);
                formData.append("projectId", project.id.toString());

                try {
                  const response = await fetch(`${API_URL}/api/files/locate-proposal`, {
                    method: "POST",
                    body: formData,
                  });

                  if (!response.ok) {
                    const errorData = await response.json().catch(() => ({}));
                    throw new Error(errorData.error || "Failed to save proposal location");
                  }

                  if (onUpdate) {
                    onUpdate();
                  }
                } catch (error) {
                  console.error("Error saving proposal:", error);
                  alert(error.message || "Failed to save proposal location");
                }

                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={handleOpenProjectFolder}
              disabled={openingProjectFolder || !project?.id}
              style={{
                ...projectFolderButtonStyle,
                width: "auto",
                opacity: openingProjectFolder || !project?.id ? 0.65 : 1,
                cursor: openingProjectFolder || !project?.id ? "default" : "pointer",
              }}
            >
              {openingProjectFolder ? "Opening…" : "Project Folder"}
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={openShowPath}
                disabled={!project?.id}
                style={{
                  ...projectFolderButtonStyle,
                  width: "auto",
                  opacity: project?.id ? 1 : 0.65,
                  cursor: project?.id ? "pointer" : "default",
                }}
              >
                Show Path
              </button>
            )}
            <button
              type="button"
              onClick={async () => {
                if (project?.proposal_pdf_location) {
                  try {
                    const pdfUrl = `${API_URL}/api/files/proposal/${project.id}`;
                    const result = await openAuthedPdfInNewTab(pdfUrl);
                    if (!result.ok) {
                      if (result.status === 404) {
                        fileInputRef.current?.click();
                      } else {
                        alert(result.error || "Could not open proposal");
                      }
                    }
                  } catch (error) {
                    console.error("Error opening proposal PDF:", error);
                    fileInputRef.current?.click();
                  }
                } else {
                  fileInputRef.current?.click();
                }
              }}
              style={proposalButtonStyle}
              onMouseEnter={
                proposalUsesSavedStyle
                  ? undefined
                  : (e) => {
                      e.currentTarget.style.background = streamColorHover(MENU.purple);
                    }
              }
              onMouseLeave={
                proposalUsesSavedStyle
                  ? undefined
                  : (e) => {
                      e.currentTarget.style.background = MENU.purple;
                    }
              }
            >
              {project?.proposal_pdf_location ? "Show Proposal" : "Locate Proposal"}
            </button>
            {showLinkRenovationButton && (
              <button
                type="button"
                onClick={() => onRequestLinkRenovationDuplicate()}
                style={renovationDuplicateButtonStyle}
                onMouseEnter={
                  renovationUsesSavedStyle
                    ? undefined
                    : (e) => {
                        e.currentTarget.style.background = streamColorHover(INDICATOR.orange);
                      }
                }
                onMouseLeave={
                  renovationUsesSavedStyle
                    ? undefined
                    : (e) => {
                        e.currentTarget.style.background = INDICATOR.orange;
                      }
                }
              >
                Link Renovation
              </button>
            )}
          </div>
        </div>
      )}
      <CancelledJobEmailPreview
        isOpen={cancelEmailOpen}
        project={project}
        onClose={finishCancelledFlow}
        onSendSuccess={finishCancelledFlow}
      />

      {cancelConfirmOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Confirm cancelled project"
            onClick={dismissCancelConfirm}
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 10050,
              background: "rgba(0,0,0,0.45)",
              display: "grid",
              placeItems: "center",
              padding: 20,
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                width: "min(420px, 100%)",
                background: WHITE,
                borderRadius: 12,
                padding: "22px 22px 18px",
                boxShadow: "0 18px 48px rgba(0,0,0,0.28)",
                color: MONUMENT,
              }}
            >
              <div style={{ fontSize: "1.15rem", fontWeight: 700, marginBottom: 10 }}>Cancel project?</div>
              <div style={{ fontSize: "0.95rem", lineHeight: 1.45, marginBottom: 20 }}>
                This job will be cancelled. Are you sure?
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
                <button
                  type="button"
                  onClick={dismissCancelConfirm}
                  disabled={cancelConfirmBusy}
                  style={{
                    border: FIELD_OUTLINE,
                    borderRadius: 8,
                    padding: "9px 16px",
                    background: WHITE,
                    color: MONUMENT,
                    cursor: cancelConfirmBusy ? "wait" : "pointer",
                    fontFamily: "inherit",
                    fontWeight: 600,
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void confirmCancelProject()}
                  disabled={cancelConfirmBusy}
                  style={{
                    border: "none",
                    borderRadius: 8,
                    padding: "9px 16px",
                    background: MENU.greenActive || "#2f6b4f",
                    color: MENU.activeText || "#fff",
                    cursor: cancelConfirmBusy ? "wait" : "pointer",
                    fontFamily: "inherit",
                    fontWeight: 700,
                    opacity: cancelConfirmBusy ? 0.7 : 1,
                  }}
                >
                  {cancelConfirmBusy ? "Working…" : "Yes"}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
      {showPathOpen &&
        createPortal(
          <div
            role="presentation"
            style={{
              position: "fixed",
              inset: 0,
              background: "rgba(0, 0, 0, 0.45)",
              zIndex: 4000,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "24px",
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Show Path"
              style={{
                width: "min(720px, 100%)",
                background: WHITE,
                color: MONUMENT,
                borderRadius: "12px",
                border: FIELD_OUTLINE,
                padding: "20px",
                boxSizing: "border-box",
                display: "flex",
                flexDirection: "column",
                gap: "12px",
              }}
            >
              <div style={{ fontSize: "1.05rem", fontWeight: 600 }}>Show Path</div>
              <div style={{ fontSize: "0.85rem", lineHeight: 1.4 }}>
                This is the job folder. Saving it updates Project Folder, Show Proposal, drawings, colours, and the other file paths stored for this project.
              </div>
              <input
                type="text"
                value={pathDraft}
                disabled={pathLoading || pathSaving}
                onChange={(e) => setPathDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void saveShowPath();
                  }
                }}
                spellCheck={false}
                style={{
                  width: "100%",
                  boxSizing: "border-box",
                  padding: "10px 12px",
                  fontFamily: "monospace",
                  fontSize: "0.85rem",
                  color: MONUMENT,
                  border: FIELD_OUTLINE,
                  borderRadius: "8px",
                }}
              />
              {pathError ? (
                <div style={{ color: "#8a1f1f", fontSize: "0.85rem" }}>{pathError}</div>
              ) : null}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
                <button
                  type="button"
                  onClick={() => {
                    if (pathSaving) return;
                    setShowPathOpen(false);
                  }}
                  disabled={pathSaving}
                  style={{ ...projectFolderButtonStyle, width: "auto" }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void saveShowPath()}
                  disabled={pathLoading || pathSaving || !pathDraft.trim()}
                  style={{
                    ...projectFolderButtonStyle,
                    width: "auto",
                    opacity: pathLoading || pathSaving || !pathDraft.trim() ? 0.65 : 1,
                  }}
                >
                  {pathSaving ? "Saving…" : "Save"}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
