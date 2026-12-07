import React from "react";
import SalesWorkspaceLayout from "./SalesWorkspaceLayout";
import {
  formatSalesTotalsPeriodLabel,
  SALES_ALL_YEARS,
  SALES_YEAR_VIEW,
} from "../utils/salesTotalsCompute";
import { UI } from "../utils/uiThemeTokens.js";

const MONUMENT = UI.textPrimary;
const WHITE = UI.cardBg;

export default function SalesFiguresPage({
  title,
  selectedYear,
  onYearChange,
  yearView,
  onYearViewToggle,
  yearViewToggleLabel,
  availablePeriods,
  toolbar = null,
  children,
}) {
  return (
    <SalesWorkspaceLayout
      title={title}
      toolbar={toolbar}
      headerExtra={
        <>
          <button
            type="button"
            onClick={onYearViewToggle}
            title="Toggle between calendar year (Jan–Dec) and financial year (Jul–Jun)"
            style={{
              padding: "8px 14px",
              borderRadius: "8px",
              border: "2px solid #fff",
              fontSize: "0.9rem",
              fontWeight: 600,
              color: MONUMENT,
              background: WHITE,
              cursor: "pointer",
              outline: "none",
              whiteSpace: "nowrap",
            }}
          >
            {yearViewToggleLabel}
          </button>
          <select
            value={selectedYear}
            onChange={(e) => onYearChange(e.target.value)}
            style={{
              padding: "8px 12px",
              borderRadius: "8px",
              border: "none",
              fontSize: "1rem",
              fontWeight: 500,
              color: MONUMENT,
              background: WHITE,
              cursor: "pointer",
              outline: "none",
            }}
          >
            <option value={SALES_ALL_YEARS}>All Years</option>
            {availablePeriods.map((year) => (
              <option key={year} value={year}>
                {yearView === SALES_YEAR_VIEW.FINANCIAL
                  ? formatSalesTotalsPeriodLabel(year, SALES_YEAR_VIEW.FINANCIAL)
                  : year}
              </option>
            ))}
          </select>
        </>
      }
    >
      {children}
    </SalesWorkspaceLayout>
  );
}
