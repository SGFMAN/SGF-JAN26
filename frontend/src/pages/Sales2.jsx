import React, { useEffect, useMemo, useState } from "react";
import SalesWorkspaceLayout from "../components/SalesWorkspaceLayout";
import { STREAM_GROUP_COLORS } from "../utils/streamColors";
import {
  FALLBACK_STREAMS,
  fetchStreams,
  SGF_NSW_STREAM,
  SGF_QLD_STREAM,
  SGF_VIC_STREAM,
} from "../utils/streamsCatalog";
import {
  computeSalesTotalsData,
  filterProjectsByPeriod,
  formatSalesTotalsCurrency,
  formatSalesTotalsPeriodLabel,
  getAvailableCalendarYears,
  getAvailableFinancialYears,
  getPeriodProgressMeta,
  SALES_YEAR_VIEW,
} from "../utils/salesTotalsCompute";
import { isExcludedFromProjectLists } from "../utils/projectStatus";
import { MENU, UI } from "../utils/uiThemeTokens.js";

const API_URL = "";
const MONUMENT = UI.textPrimary;
const WHITE = UI.cardBg;
const PAGE_TEXT = UI.pageText;

const RETAIL_STREAMS = [SGF_VIC_STREAM, SGF_QLD_STREAM, SGF_NSW_STREAM];

/** One shared track for every row: Stream | VIC# VIC$ | QLD# QLD$ | NSW# NSW$ | Tot# Tot$ */
const COLS =
  "minmax(9.5rem, 1.35fr) repeat(3, minmax(2.4rem, 0.55fr) minmax(4.8rem, 1.05fr)) minmax(2.6rem, 0.6fr) minmax(5.2rem, 1.15fr)";

const emptySplit = () => ({
  salesCount: 0,
  totalCost: 0,
  vic: 0,
  qld: 0,
  nsw: 0,
  vicCost: 0,
  qldCost: 0,
  nswCost: 0,
});

function money(n) {
  return formatSalesTotalsCurrency(n);
}

function sumRows(rows) {
  return rows.reduce(
    (acc, row) => ({
      salesCount: acc.salesCount + (row.salesCount || 0),
      totalCost: acc.totalCost + (row.totalCost || 0),
      vic: acc.vic + (row.vic || 0),
      qld: acc.qld + (row.qld || 0),
      nsw: acc.nsw + (row.nsw || 0),
      vicCost: acc.vicCost + (row.vicCost || 0),
      qldCost: acc.qldCost + (row.qldCost || 0),
      nswCost: acc.nswCost + (row.nswCost || 0),
    }),
    emptySplit()
  );
}

function Cell({ children, align = "right", strong = false, color, muted = false }) {
  return (
    <div
      style={{
        minWidth: 0,
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
        textAlign: align,
        fontVariantNumeric: "tabular-nums",
        fontSize: strong ? "0.8rem" : "0.76rem",
        fontWeight: strong ? 700 : 500,
        color: color || (muted ? UI.textMuted : MONUMENT),
        lineHeight: 1.2,
      }}
    >
      {children}
    </div>
  );
}

function DataRow({
  label,
  data,
  strong = false,
  bg,
  labelBg,
  labelColor,
  textColor,
  border,
  compact = false,
}) {
  const c = textColor || MONUMENT;
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: COLS,
        columnGap: "6px",
        alignItems: "center",
        background: bg || WHITE,
        padding: compact ? "0 8px" : "5px 8px",
        border: border || `1px solid ${UI.outline}`,
        borderRadius: "8px",
        boxSizing: "border-box",
        minWidth: 0,
        minHeight: 0,
        height: "100%",
      }}
    >
      <div
        style={{
          minWidth: 0,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          fontSize: strong ? "0.8rem" : "0.76rem",
          fontWeight: 700,
          color: labelBg ? labelColor || PAGE_TEXT : labelColor || c,
          background: labelBg || "transparent",
          borderRadius: labelBg ? "6px" : 0,
          padding: labelBg ? "4px 8px" : 0,
        }}
      >
        {label}
      </div>
      <Cell strong={strong} color={c}>
        {data.vic}
      </Cell>
      <Cell strong={strong} color={c}>
        {money(data.vicCost)}
      </Cell>
      <Cell strong={strong} color={c}>
        {data.qld}
      </Cell>
      <Cell strong={strong} color={c}>
        {money(data.qldCost)}
      </Cell>
      <Cell strong={strong} color={c}>
        {data.nsw}
      </Cell>
      <Cell strong={strong} color={c}>
        {money(data.nswCost)}
      </Cell>
      <Cell strong color={c}>
        {data.salesCount}
      </Cell>
      <Cell strong color={c}>
        {money(data.totalCost)}
      </Cell>
    </div>
  );
}

function SectionTitle({ label, accent }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        padding: "2px 2px 0",
        boxSizing: "border-box",
        minHeight: 0,
        height: "100%",
      }}
    >
      <div
        style={{
          background: accent,
          color: PAGE_TEXT,
          borderRadius: "8px",
          padding: "5px 10px",
          fontSize: "0.72rem",
          fontWeight: 800,
          letterSpacing: "0.5px",
          textTransform: "uppercase",
        }}
      >
        {label}
      </div>
    </div>
  );
}

export default function Sales2() {
  const [projects, setProjects] = useState([]);
  const [streamsCatalog, setStreamsCatalog] = useState(FALLBACK_STREAMS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedYear, setSelectedYear] = useState(() => new Date().getFullYear().toString());
  const [yearView, setYearView] = useState(SALES_YEAR_VIEW.CALENDAR);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const response = await fetch(`${API_URL}/api/projects`);
        if (!response.ok) throw new Error(`Failed to fetch projects: ${response.statusText}`);
        const data = await response.json();
        if (!cancelled) {
          setProjects(data.filter((project) => !isExcludedFromProjectLists(project.status)));
        }
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchStreams(API_URL).then((rows) => {
      if (!cancelled) setStreamsCatalog(rows);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const availableCalendarYears = useMemo(() => getAvailableCalendarYears(projects), [projects]);
  const availableFinancialYears = useMemo(() => getAvailableFinancialYears(projects), [projects]);
  const availablePeriods =
    yearView === SALES_YEAR_VIEW.FINANCIAL ? availableFinancialYears : availableCalendarYears;
  const periodLabel = formatSalesTotalsPeriodLabel(selectedYear, yearView);

  useEffect(() => {
    if (availablePeriods.length === 0) return;
    if (!availablePeriods.includes(selectedYear)) setSelectedYear(availablePeriods[0]);
  }, [availablePeriods, selectedYear]);

  const yearFilteredProjects = useMemo(
    () => filterProjectsByPeriod(projects, selectedYear, yearView),
    [projects, selectedYear, yearView]
  );
  const periodProgressMeta = useMemo(
    () => getPeriodProgressMeta(selectedYear, yearView),
    [selectedYear, yearView]
  );
  const data = useMemo(
    () => computeSalesTotalsData(yearFilteredProjects, periodProgressMeta, streamsCatalog),
    [yearFilteredProjects, periodProgressMeta, streamsCatalog]
  );

  const streamLabel = (name) => {
    const row = streamsCatalog.find((s) => s.name === name);
    if (!row) return name;
    if (RETAIL_STREAMS.includes(name)) return name;
    return row.display_name || name;
  };

  const retailRows = RETAIL_STREAMS.map((name) => {
    const t = data.streamTotals?.[name] || emptySplit();
    return {
      key: name,
      label: streamLabel(name),
      salesCount: t.salesCount || 0,
      totalCost: t.totalCost || 0,
      vic: t.vic || 0,
      qld: t.qld || 0,
      nsw: t.nsw || 0,
      vicCost: t.vicCost || 0,
      qldCost: t.qldCost || 0,
      nswCost: t.nswCost || 0,
    };
  });

  const investmentNames = Array.isArray(data.greenStreamNames) ? data.greenStreamNames : [];
  const investmentRows = investmentNames.map((name) => {
    const t = data.streamTotals?.[name] || emptySplit();
    return {
      key: name,
      label: streamLabel(name),
      salesCount: t.salesCount || 0,
      totalCost: t.totalCost || 0,
      vic: t.vic || 0,
      qld: t.qld || 0,
      nsw: t.nsw || 0,
      vicCost: t.vicCost || 0,
      qldCost: t.qldCost || 0,
      nswCost: t.nswCost || 0,
    };
  });

  const retailSubtotal = sumRows(retailRows);
  const investmentSubtotal = sumRows(investmentRows);
  const grand = sumRows([...retailRows, ...investmentRows]);

  const yearViewToggleLabel =
    yearView === SALES_YEAR_VIEW.CALENDAR ? "Calendar Year" : "Financial Year";

  const headMuted = {
    fontSize: "0.62rem",
    fontWeight: 700,
    letterSpacing: "0.25px",
    color: UI.textMuted,
    textTransform: "uppercase",
  };

  const retailBandBg = `color-mix(in srgb, ${MENU.purple} 22%, white)`;
  const investmentBandBg = STREAM_GROUP_COLORS.green.lighter;
  const invCount = Math.max(investmentRows.length, 1);

  return (
    <SalesWorkspaceLayout
      title="Sales 2"
      contentOverflow="hidden"
      headerExtra={
        <>
          <button
            type="button"
            onClick={() =>
              setYearView((v) =>
                v === SALES_YEAR_VIEW.CALENDAR ? SALES_YEAR_VIEW.FINANCIAL : SALES_YEAR_VIEW.CALENDAR
              )
            }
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
      {loading && <p style={{ color: UI.textMuted }}>Loading projects...</p>}
      {error && <p style={{ color: "#cc3333" }}>Error: {error}</p>}

      {!loading && !error && (
        <div
          style={{
            flex: 1,
            minHeight: 0,
            minWidth: 0,
            width: "100%",
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              flex: 1,
              minHeight: 0,
              display: "flex",
              flexDirection: "column",
              gap: "6px",
              overflow: "hidden",
              background: UI.panelBg,
              borderRadius: "12px",
              border: `1px solid ${UI.outline}`,
              padding: "8px",
              boxSizing: "border-box",
            }}
          >
            {/* Column headers — same COLS as every data row */}
            <div style={{ flexShrink: 0 }}>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: COLS,
                  columnGap: "6px",
                  alignItems: "end",
                  padding: "2px 8px 2px",
                }}
              >
                <div style={{ ...headMuted, color: MONUMENT }}>Stream</div>
                <div
                  style={{
                    ...headMuted,
                    color: STREAM_GROUP_COLORS.vic.darker,
                    gridColumn: "2 / 4",
                    textAlign: "center",
                  }}
                >
                  VIC
                </div>
                <div
                  style={{
                    ...headMuted,
                    color: STREAM_GROUP_COLORS.qld.darker,
                    gridColumn: "4 / 6",
                    textAlign: "center",
                  }}
                >
                  QLD
                </div>
                <div
                  style={{
                    ...headMuted,
                    color: STREAM_GROUP_COLORS.nsw.darker,
                    gridColumn: "6 / 8",
                    textAlign: "center",
                  }}
                >
                  NSW
                </div>
                <div
                  style={{
                    ...headMuted,
                    color: MONUMENT,
                    gridColumn: "8 / 10",
                    textAlign: "center",
                  }}
                >
                  TOTAL
                </div>
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: COLS,
                  columnGap: "6px",
                  alignItems: "center",
                  padding: "0 8px 4px",
                }}
              >
                <div />
                {["#", "$", "#", "$", "#", "$", "#", "$"].map((h, i) => (
                  <div key={`${h}-${i}`} style={{ ...headMuted, textAlign: "right" }}>
                    {h}
                  </div>
                ))}
              </div>
            </div>

            <div
              style={{
                flex: 1,
                minHeight: 0,
                overflow: "hidden",
                display: "grid",
                gridTemplateRows: "minmax(0, 1.15fr) minmax(0, 1.6fr) auto",
                gap: "6px",
              }}
            >
              {/* Retail — light purple band + solid purple titles */}
              <div
                style={{
                  minHeight: 0,
                  display: "grid",
                  gridTemplateRows: `auto repeat(${retailRows.length}, minmax(0, 1fr)) auto`,
                  gap: "3px",
                  background: retailBandBg,
                  border: `1px solid ${MENU.purple}`,
                  borderRadius: "10px",
                  padding: "6px",
                  boxSizing: "border-box",
                }}
              >
                <SectionTitle label="Retail" accent={MENU.purple} />
                {retailRows.map((row) => (
                  <DataRow key={row.key} label={row.label} data={row} compact />
                ))}
                <DataRow
                  label="Total Retail"
                  data={retailSubtotal}
                  strong
                  bg={retailBandBg}
                  labelBg={MENU.purple}
                  labelColor={PAGE_TEXT}
                  border={`1px solid ${MENU.purple}`}
                />
              </div>

              {/* Investment — light green band + solid dark green titles */}
              <div
                style={{
                  minHeight: 0,
                  display: "grid",
                  gridTemplateRows: `auto repeat(${invCount}, minmax(0, 1fr)) auto`,
                  gap: "3px",
                  background: investmentBandBg,
                  border: `1px solid ${STREAM_GROUP_COLORS.green.darker}`,
                  borderRadius: "10px",
                  padding: "6px",
                  boxSizing: "border-box",
                }}
              >
                <SectionTitle label="Investment Partners" accent={STREAM_GROUP_COLORS.green.darker} />
                {investmentRows.length === 0 ? (
                  <DataRow label="—" data={emptySplit()} compact />
                ) : (
                  investmentRows.map((row) => (
                    <DataRow key={row.key} label={row.label} data={row} compact />
                  ))
                )}
                <DataRow
                  label="Total Investment"
                  data={investmentSubtotal}
                  strong
                  bg={investmentBandBg}
                  labelBg={STREAM_GROUP_COLORS.green.darker}
                  labelColor={PAGE_TEXT}
                  border={`1px solid ${STREAM_GROUP_COLORS.green.darker}`}
                />
              </div>

              <DataRow
                label="Grand Total"
                data={grand}
                strong
                bg={MONUMENT}
                textColor={PAGE_TEXT}
                labelColor={PAGE_TEXT}
                border={`1px solid ${MONUMENT}`}
              />
            </div>
          </div>

          <div
            style={{
              flexShrink: 0,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "12px",
              paddingTop: "6px",
              fontSize: "0.75rem",
              color: UI.textMuted,
            }}
          >
            <span>
              Period: <strong style={{ color: MONUMENT }}>{periodLabel}</strong>
            </span>
            <span style={{ fontVariantNumeric: "tabular-nums" }}>
              VIC {grand.vic} · QLD {grand.qld} · NSW {grand.nsw}
            </span>
          </div>
        </div>
      )}
    </SalesWorkspaceLayout>
  );
}
