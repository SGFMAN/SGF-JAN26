import React, { useEffect, useState } from "react";
import ModalBackdrop from "./ModalBackdrop";
import TimeSheetSettingsContent from "./TimeSheetSettingsContent";
import useIsMobile from "../hooks/useIsMobile";
import { UI, TEXT } from "../utils/uiThemeTokens";
import { TIMESHEET_GAP } from "../utils/timesheetLayout";
import { formatPeriodRange, getPayPeriodBounds } from "../utils/timeSheetPayCycle";
import { fetchOpenPayCycle } from "../utils/timeSheetExport";

export default function TimeSheetModal({ open, onClose }) {
  const isMobile = useIsMobile();
  const [cycle, setCycle] = useState(null);

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    const load = () => {
      fetchOpenPayCycle()
        .then((next) => {
          if (cancelled) return;
          setCycle((prev) => (prev?.cycleKey === next.cycleKey ? prev : next));
        })
        .catch((error) => {
          console.error("Time sheet cycle:", error);
        });
    };
    load();
    const timer = setInterval(load, 15000);
    window.addEventListener("sgf-timesheet-cycle-changed", load);
    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener("sgf-timesheet-cycle-changed", load);
    };
  }, [open]);

  const title = cycle
    ? `Time Sheet - ${formatPeriodRange(
        getPayPeriodBounds(cycle.cycleWednesday).periodStart,
        getPayPeriodBounds(cycle.cycleWednesday).periodEnd
      )}`
    : "Time Sheet";

  if (!open) {
    return null;
  }

  return (
    <ModalBackdrop
      onClick={onClose}
      style={{
        background: "rgba(0, 0, 0, 0.55)",
        padding: isMobile ? "8px" : "24px",
        boxSizing: "border-box",
        overflow: "auto",
        alignItems: isMobile ? "stretch" : undefined,
        touchAction: isMobile ? "auto" : undefined,
        overscrollBehavior: isMobile ? "contain" : undefined,
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="timesheet-modal-title"
        onClick={(e) => e.stopPropagation()}
        style={{
          background: UI.cardBg,
          borderRadius: isMobile ? "12px" : "16px",
          padding: isMobile ? "12px" : TIMESHEET_GAP,
          width: isMobile ? "100%" : "max-content",
          maxWidth: isMobile ? "100%" : "min(1200px, 95vw)",
          maxHeight: isMobile ? "100%" : undefined,
          boxShadow: "0 8px 32px rgba(0,0,0,0.25)",
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          gap: isMobile ? "12px" : TIMESHEET_GAP,
          color: TEXT.dark,
          overflow: isMobile ? "auto" : "visible",
          overflowX: isMobile ? "hidden" : undefined,
          margin: isMobile ? 0 : undefined,
          minWidth: 0,
        }}
      >
        <div
          style={{
            position: "relative",
            flexShrink: 0,
            textAlign: "center",
            minHeight: "1.5rem",
            paddingRight: isMobile ? "28px" : 0,
          }}
        >
          <h2
            id="timesheet-modal-title"
            style={{
              margin: 0,
              fontSize: isMobile ? "1.15rem" : "1.5rem",
              fontWeight: 600,
              color: TEXT.dark,
              lineHeight: 1.3,
            }}
          >
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            style={{
              position: "absolute",
              right: 0,
              top: "50%",
              transform: "translateY(-50%)",
              border: "none",
              background: "transparent",
              fontSize: "1.5rem",
              lineHeight: 1,
              cursor: "pointer",
              color: TEXT.dark,
              padding: 0,
            }}
          >
            ×
          </button>
        </div>

        {cycle ? <TimeSheetSettingsContent cycle={cycle} /> : null}
      </div>
    </ModalBackdrop>
  );
}
