import React, { useEffect, useMemo, useState } from "react";
import SalesWorkspaceLayout from "../components/SalesWorkspaceLayout";
import {
  combineSpecCounts,
  computeSalesBreakdowns,
  sumBreakdownRows,
} from "../utils/salesBreakdownsCompute";
import { formatSalesTotalsCurrency, getAvailableCalendarYears } from "../utils/salesTotalsCompute";
import { UI, STREAM } from "../utils/uiThemeTokens.js";

const MONUMENT = UI.textPrimary;
const WHITE = UI.cardBg;
const API_URL = "";

const STATE_STYLE = {
  VIC: { color: STREAM.vicBlue, bg: STREAM.vicBlueLight },
  QLD: { color: STREAM.qldRed, bg: STREAM.qldRedLight },
};

const COUNT_GROUPS = [
  { key: "VIC", label: "VIC" },
  { key: "QLD", label: "QLD" },
  { key: "total", label: "Totals" },
];

function countForGroup(rowOrTotals, key) {
  if (key === "total") return combineSpecCounts(rowOrTotals.VIC, rowOrTotals.QLD);
  return rowOrTotals[key];
}

function percentOf(part, whole) {
  if (!whole) return "0%";
  return `${Math.round((part / whole) * 100)}%`;
}

function withPercent(part, whole) {
  return `${part} (${percentOf(part, whole)})`;
}

function money(amount) {
  return formatSalesTotalsCurrency(amount);
}

function CountBlock({ counts, columnTotal }) {
  const whole = counts.total;
  const lineStyle = { lineHeight: 1.15 };
  return (
    <div style={lineStyle}>
      <div style={{ fontWeight: 700 }}>
        {withPercent(counts.total, columnTotal)} {money(counts.totalValue)}
      </div>
      <div>affordable: {withPercent(counts.affordable, whole)} {money(counts.affordableValue)}</div>
      <div>superior: {withPercent(counts.superior, whole)} {money(counts.superiorValue)}</div>
      <div>unspecified: {withPercent(counts.unspecified, whole)} {money(counts.unspecifiedValue)}</div>
    </div>
  );
}

export default function SalesBreakdowns() {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedYear, setSelectedYear] = useState(() => new Date().getFullYear().toString());
  const [disabledLabels, setDisabledLabels] = useState(() => new Set());

  useEffect(() => {
    void loadProjects();
  }, []);

  async function loadProjects() {
    try {
      setLoading(true);
      setError(null);
      const response = await fetch(`${API_URL}/api/projects`);
      if (!response.ok) {
        throw new Error(`Failed to fetch projects: ${response.statusText}`);
      }
      const data = await response.json();
      setProjects(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message);
      console.error("Error loading sales breakdowns:", err);
    } finally {
      setLoading(false);
    }
  }

  const availableYears = useMemo(() => {
    const years = new Set(getAvailableCalendarYears(projects));
    years.add(new Date().getFullYear().toString());
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [projects]);

  useEffect(() => {
    if (availableYears.length === 0) return;
    if (!availableYears.includes(selectedYear)) {
      setSelectedYear(availableYears[0]);
    }
  }, [availableYears, selectedYear]);

  const breakdown = useMemo(
    () => (selectedYear ? computeSalesBreakdowns(projects, selectedYear) : null),
    [projects, selectedYear]
  );

  const tableRows = useMemo(
    () => (breakdown ? [...breakdown.rows, ...breakdown.extraRows] : []),
    [breakdown]
  );

  const includedRows = useMemo(
    () => tableRows.filter((row) => !disabledLabels.has(row.label)),
    [tableRows, disabledLabels]
  );

  const totals = useMemo(() => sumBreakdownRows(includedRows), [includedRows]);

  function toggleLabel(label) {
    setDisabledLabels((prev) => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });
  }

  const cellPad = "2px 6px";

  return (
    <SalesWorkspaceLayout
      title="Breakdowns"
      headerExtra={
        <>
          <label htmlFor="breakdown-year" style={{ fontSize: "0.95rem", fontWeight: 600, color: MONUMENT }}>
            Year
          </label>
          <select
            id="breakdown-year"
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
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
            {availableYears.map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>
        </>
      }
    >
      {loading && <p style={{ color: MONUMENT, margin: 0 }}>Loading…</p>}
      {error && <p style={{ color: "#cc3333", margin: 0 }}>Error: {error}</p>}

      {!loading && !error && breakdown && (
            <div
              style={{
                width: "100%",
                background: WHITE,
                borderRadius: "12px",
                border: `1px solid ${UI.outline}`,
                overflow: "hidden",
              }}
            >
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.72rem", tableLayout: "fixed" }}>
                <thead>
                  <tr>
                    <th
                      style={{
                        textAlign: "left",
                        padding: cellPad,
                        fontWeight: 600,
                        fontSize: "0.78rem",
                        color: MONUMENT,
                        background: WHITE,
                        borderBottom: `1px solid ${UI.outline}`,
                        width: "22%",
                      }}
                    >
                      Classification
                    </th>
                    {COUNT_GROUPS.map((group) => {
                      const tone = STATE_STYLE[group.key];
                      return (
                        <th
                          key={group.key}
                          style={{
                            textAlign: "left",
                            padding: cellPad,
                            fontWeight: 700,
                            fontSize: "0.78rem",
                            color: tone ? tone.color : MONUMENT,
                            background: tone ? tone.bg : WHITE,
                            borderBottom: `1px solid ${UI.outline}`,
                            borderLeft: `1px solid ${UI.outline}`,
                          }}
                        >
                          {group.label}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {tableRows.map((row) => {
                    const included = !disabledLabels.has(row.label);
                    return (
                      <tr
                        key={row.label}
                        style={{
                          borderBottom: `1px solid ${UI.outline}`,
                          opacity: included ? 1 : 0.4,
                        }}
                      >
                        <td style={{ padding: cellPad, color: MONUMENT }}>
                          <label
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "8px",
                              cursor: "pointer",
                              margin: 0,
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={included}
                              onChange={() => toggleLabel(row.label)}
                              style={{ width: "15px", height: "15px", margin: 0, cursor: "pointer" }}
                            />
                            <span>{row.label}</span>
                          </label>
                        </td>
                        {COUNT_GROUPS.map((group) => {
                          const counts = countForGroup(row, group.key);
                          const columnTotal = countForGroup(totals, group.key).total;
                          const tone = STATE_STYLE[group.key];
                          return (
                            <td
                              key={`${row.label}-${group.key}`}
                              style={{
                                padding: cellPad,
                                textAlign: "left",
                                fontVariantNumeric: "tabular-nums",
                                color: tone ? tone.color : MONUMENT,
                                borderLeft: `1px solid ${UI.outline}`,
                              }}
                            >
                              <CountBlock counts={counts} columnTotal={columnTotal} />
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                  <tr style={{ background: WHITE, borderTop: `2px solid ${UI.outline}` }}>
                    <td style={{ padding: cellPad, fontWeight: 700, color: MONUMENT }}>Total</td>
                    {COUNT_GROUPS.map((group) => {
                      const counts = countForGroup(totals, group.key);
                      const tone = STATE_STYLE[group.key];
                      return (
                        <td
                          key={`total-${group.key}`}
                          style={{
                            padding: cellPad,
                            textAlign: "left",
                            fontVariantNumeric: "tabular-nums",
                            fontWeight: 700,
                            color: tone ? tone.color : MONUMENT,
                            borderLeft: `1px solid ${UI.outline}`,
                          }}
                        >
                          <CountBlock counts={counts} columnTotal={counts.total} />
                        </td>
                      );
                    })}
                  </tr>
                </tbody>
              </table>
            </div>
          )}
    </SalesWorkspaceLayout>
  );
}
