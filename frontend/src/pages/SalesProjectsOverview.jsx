import React, { useEffect, useMemo, useRef, useState } from "react";
import SalesWorkspaceLayout from "../components/SalesWorkspaceLayout";
import ProjectsOverviewColumns, {
  ProjectsOverviewListStatePage,
} from "../components/ProjectsOverviewColumns";
import { computeProjectsOverview } from "../utils/projectsOverviewCompute";
import { captureElementsToPdfBlob } from "../utils/captureElementPdf";
import {
  buildProjectsOverviewListPdfPages,
  CAPTURE_WIDTH_PX,
  MARGIN_MM,
} from "../utils/projectsOverviewPdfPages";
import {
  buildProjectsOverviewWorkbookArrayBuffer,
  ensurePdfExtension,
  ensureXlsxExtension,
  saveProjectsOverviewExcelFile,
  saveProjectsOverviewPdfFile,
  sanitizeExcelFileName,
} from "../utils/projectsOverviewExcelExport";
import { UI, STREAM } from "../utils/uiThemeTokens.js";

const MONUMENT = UI.textPrimary;
const SECTION_GREY = UI.panelBg;
const WHITE = UI.cardBg;
const PAGE_TEXT = UI.pageText;
const API_URL = "";

function defaultExportFileName() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `Projects-Overview-${yyyy}-${mm}-${dd}`;
}

function stateAccent(stateKey) {
  return stateKey === "QLD" ? STREAM.qldRed : STREAM.vicBlue;
}

export default function SalesProjectsOverview() {
  const pdfPageRefs = useRef([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [viewMode, setViewMode] = useState("summary"); // "summary" | "list"
  const [exportKind, setExportKind] = useState(null); // "excel" | "pdf" | null
  const [exportFileName, setExportFileName] = useState(() => defaultExportFileName());
  const [exporting, setExporting] = useState(false);
  const [pdfPages, setPdfPages] = useState(null);

  const exportModalOpen = exportKind != null;

  useEffect(() => {
    void loadProjects();
  }, []);

  useEffect(() => {
    if (!exportModalOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [exportModalOpen]);

  async function loadProjects() {
    try {
      setLoading(true);
      setError(null);
      const response = await fetch(`${API_URL}/api/projects`);
      if (!response.ok) {
        throw new Error(`Failed to fetch projects: ${response.statusText}`);
      }
      const data = await response.json();
      setProjects(data);
    } catch (err) {
      setError(err.message);
      console.error("Error loading projects overview:", err);
    } finally {
      setLoading(false);
    }
  }

  const overview = useMemo(() => computeProjectsOverview(projects), [projects]);
  const isListView = viewMode === "list";
  const isPdfExport = exportKind === "pdf";

  function openExportModal(kind) {
    setExportFileName(defaultExportFileName());
    setExportKind(kind);
  }

  function closeExportModal() {
    if (exporting) return;
    setExportKind(null);
  }

  async function handleConfirmExport() {
    const name = sanitizeExcelFileName(exportFileName);
    if (!name) {
      alert("Please enter a file name.");
      return;
    }

    setExporting(true);
    try {
      if (exportKind === "pdf") {
        const pages = buildProjectsOverviewListPdfPages(overview);
        pdfPageRefs.current = [];
        setPdfPages(pages);

        let elements = [];
        for (let i = 0; i < 60; i++) {
          await new Promise((resolve) => requestAnimationFrame(resolve));
          elements = pages.map((_, idx) => pdfPageRefs.current[idx]).filter(Boolean);
          if (elements.length === pages.length) break;
        }
        if (elements.length !== pages.length) {
          throw new Error("Could not render all PDF pages.");
        }

        const pdfBlob = await captureElementsToPdfBlob(elements, {
          orientation: "portrait",
          marginMm: MARGIN_MM,
        });
        const result = await saveProjectsOverviewPdfFile(pdfBlob, name);
        if (result === "cancelled") return;
        setExportKind(null);
        return;
      }

      const buffer = buildProjectsOverviewWorkbookArrayBuffer(overview);
      const result = await saveProjectsOverviewExcelFile(buffer, name);
      if (result === "cancelled") return;
      setExportKind(null);
    } catch (err) {
      console.error(
        exportKind === "pdf"
          ? "Projects overview PDF save failed:"
          : "Projects overview Excel export failed:",
        err
      );
      alert(err.message || (exportKind === "pdf" ? "Failed to save PDF." : "Failed to export Excel file."));
    } finally {
      setPdfPages(null);
      setExporting(false);
    }
  }

  const menuButtonStyle = {
    width: "100%",
    background: "transparent",
    color: UI.textSecondary,
    border: "none",
    borderRadius: "10px",
    padding: "8px 8px",
    fontSize: "0.95rem",
    fontWeight: 500,
    textAlign: "center",
    letterSpacing: "0.5px",
    cursor: "pointer",
    transition: "background 0.18s, color 0.15s",
    lineHeight: "1.4",
    display: "block",
  };

  const toolbarBtnStyle = {
    ...menuButtonStyle,
    width: "auto",
    display: "inline-block",
    padding: "8px 14px",
    borderRadius: "8px",
    border: `1px solid ${UI.outline}`,
    background: WHITE,
  };

  return (
    <>
      <SalesWorkspaceLayout
        title="Projects Overview"
        toolbar={
          <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "center" }}>
            <button
              type="button"
              onClick={() => setViewMode((prev) => (prev === "summary" ? "list" : "summary"))}
              aria-pressed={isListView}
              title={isListView ? "Switch to stage totals" : "Switch to project list"}
              style={toolbarBtnStyle}
            >
              {isListView ? "Summary" : "Project list"}
            </button>
            {isListView ? (
              <>
                <button
                  type="button"
                  onClick={() => openExportModal("excel")}
                  disabled={loading || Boolean(error)}
                  style={{
                    ...toolbarBtnStyle,
                    cursor: loading || error ? "not-allowed" : "pointer",
                    opacity: loading || error ? 0.65 : 1,
                  }}
                >
                  Export as Excel
                </button>
                <button
                  type="button"
                  onClick={() => openExportModal("pdf")}
                  disabled={loading || Boolean(error)}
                  style={{
                    ...toolbarBtnStyle,
                    cursor: loading || error ? "not-allowed" : "pointer",
                    opacity: loading || error ? 0.65 : 1,
                  }}
                >
                  Save as PDF
                </button>
              </>
            ) : null}
          </div>
        }
      >
        {loading && <p style={{ color: UI.textMuted }}>Loading…</p>}
        {error && <p style={{ color: "#cc3333" }}>Error: {error}</p>}
        {!loading && !error && <ProjectsOverviewColumns overview={overview} viewMode={viewMode} />}
      </SalesWorkspaceLayout>

      {pdfPages ? (
        <div
          aria-hidden
          style={{
            position: "fixed",
            left: "-12000px",
            top: 0,
            width: `${CAPTURE_WIDTH_PX}px`,
            zIndex: -1,
            pointerEvents: "none",
          }}
        >
          {pdfPages.map((page, index) => (
            <div
              key={page.key}
              ref={(el) => {
                if (el) pdfPageRefs.current[index] = el;
              }}
              style={{
                background: SECTION_GREY,
                padding: "16px 20px",
                width: `${CAPTURE_WIDTH_PX}px`,
                boxSizing: "border-box",
                marginBottom: "24px",
              }}
            >
              <h2
                style={{
                  margin: "0 0 10px 0",
                  fontSize: "1.25rem",
                  fontWeight: 700,
                  color: MONUMENT,
                  letterSpacing: "0.5px",
                }}
              >
                PROJECTS OVERVIEW
              </h2>
              <ProjectsOverviewListStatePage
                title={page.title}
                accent={stateAccent(page.stateKey)}
                summary={page.summary}
                showTotal={page.showTotal}
                continuation={page.continuation}
                compact
              />
            </div>
          ))}
        </div>
      ) : null}

      {exportModalOpen ? (
        <div
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(0, 0, 0, 0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
            padding: "16px",
          }}
          onClick={closeExportModal}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="export-file-title"
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: WHITE,
              padding: "24px",
              borderRadius: "10px",
              width: "min(440px, 95%)",
              boxShadow: "0 4px 24px rgba(0,0,0,0.2)",
              boxSizing: "border-box",
            }}
          >
            <h2
              id="export-file-title"
              style={{ margin: "0 0 8px 0", fontSize: "1.35rem", color: MONUMENT }}
            >
              {isPdfExport ? "Save as PDF" : "Export as Excel"}
            </h2>
            <p style={{ margin: "0 0 16px 0", fontSize: "0.9rem", color: UI.textMuted, lineHeight: 1.45 }}>
              {isPdfExport
                ? "Enter a file name, then choose where to save the project list PDF."
                : "Enter a file name, then choose where to save the VIC and QLD project lists."}
            </p>

            <label
              htmlFor="export-file-filename"
              style={{
                display: "block",
                fontSize: "0.9rem",
                fontWeight: 500,
                color: UI.textMuted,
                marginBottom: "6px",
              }}
            >
              File name
            </label>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "20px" }}>
              <input
                id="export-file-filename"
                type="text"
                value={exportFileName}
                onChange={(e) => setExportFileName(e.target.value)}
                disabled={exporting}
                onKeyDown={(e) => {
                  if (e.key === "Escape") closeExportModal();
                  if (e.key === "Enter") void handleConfirmExport();
                }}
                style={{
                  flex: 1,
                  padding: "10px 12px",
                  borderRadius: "8px",
                  border: `1px solid ${UI.outline}`,
                  fontSize: "1rem",
                  color: MONUMENT,
                  background: WHITE,
                  boxSizing: "border-box",
                }}
              />
              <span style={{ fontSize: "0.95rem", color: UI.textMuted, flexShrink: 0 }}>
                {isPdfExport ? ".pdf" : ".xlsx"}
              </span>
            </div>

            <p style={{ margin: "0 0 18px 0", fontSize: "0.82rem", color: UI.textMuted }}>
              Will save as:{" "}
              <strong>
                {isPdfExport
                  ? ensurePdfExtension(exportFileName)
                  : ensureXlsxExtension(exportFileName)}
              </strong>
            </p>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "12px" }}>
              <button
                type="button"
                onClick={closeExportModal}
                disabled={exporting}
                style={{
                  padding: "10px 18px",
                  fontSize: "0.95rem",
                  fontWeight: 500,
                  color: MONUMENT,
                  background: "transparent",
                  border: `1px solid ${UI.outline}`,
                  borderRadius: "8px",
                  cursor: exporting ? "not-allowed" : "pointer",
                  opacity: exporting ? 0.7 : 1,
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmExport()}
                disabled={exporting}
                style={{
                  padding: "10px 18px",
                  fontSize: "0.95rem",
                  fontWeight: 600,
                  color: PAGE_TEXT,
                  background: MONUMENT,
                  border: "none",
                  borderRadius: "8px",
                  cursor: exporting ? "wait" : "pointer",
                  opacity: exporting ? 0.85 : 1,
                }}
              >
                {exporting ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
