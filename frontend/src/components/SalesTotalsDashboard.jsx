import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { formatSalesTotalsCurrency } from "../utils/salesTotalsCompute";
import {
  SGF_NSW_STREAM,
  SGF_QLD_STREAM,
  SGF_VIC_STREAM,
  greenSalesStreams,
} from "../utils/streamsCatalog";
import { STREAM_GROUP_COLORS } from "../utils/streamColors";

/**
 * Layout rules:
 * - Purple stream: left edge pinned left; right edge resizable
 * - Green totals: right edge pinned right; left edge resizable
 * - VIC/QLD/NSW: equal width; resize any edge updates all three
 * - Grab any state header: slide the trio left/right — no widths change
 */

const FRAME = "#2a2b2e";
const CARD = "#16171a";
const TEXT = "#e6e6e6";
const MUTED = "#8e8e93";
const COL_GAP = 10;
const COL_INSET = 8;
const ROW_H = 26;
const ROW_GAP = 2;
const HEADER_H = 28;
const DEFAULT_WIDTH = 1558;
const DEFAULT_HEIGHT = 662;
const DEFAULT_BOX_X = 0;
const DEFAULT_BOX_Y = 0;
const MIN_WIDTH = 520;
const MIN_HEIGHT = 360;
const DEFAULT_STATE_COL = 270;
const DEFAULT_STATE_SLIDE = 27;
const MIN_STATE_COL = 72;
const DEFAULT_LABEL_COL = 284;
const DEFAULT_NATIONAL_COL = 240;
const MIN_LABEL_COL = 72;
const MIN_NATIONAL_COL = 72;

const VIC = "#4A90E2";
const QLD = "#C45B66";
const NSW = "#D4893A";
const GREEN = "#6BCB4A";
const PURPLE = "#9B8BC4";

/** PDF-safe fills matching grand-total box (hex/rgba — not CSS vars). */
const STATE_TOTAL_FILL = {
  VIC: { bg: "rgba(74,144,226,0.18)", border: "rgba(74,144,226,0.45)" },
  QLD: { bg: "rgba(196,91,102,0.18)", border: "rgba(196,91,102,0.45)" },
  NSW: { bg: "rgba(212,137,58,0.18)", border: "rgba(212,137,58,0.45)" },
};

const CLASSIC_STATE_BORDER = {
  VIC: "#4a6f99",
  QLD: "#8a4552",
  NSW: "#8a6a35",
};

/** Blue → red → orange → green (VIC / QLD / NSW / IP). */
const GRAND_RAINBOW = `linear-gradient(90deg, ${VIC} 0%, ${QLD} 33%, ${NSW} 66%, ${GREEN} 100%)`;
const GRAND_RAINBOW_SOFT = `linear-gradient(90deg, rgba(74,144,226,0.22) 0%, rgba(196,91,102,0.22) 33%, rgba(212,137,58,0.22) 66%, rgba(107,203,74,0.22) 100%)`;
const GRAND_RAINBOW_BORDER = "#ffffff";

const SALES_COLOR_SCHEME_KEY = "sgf.salesTotals.colorScheme";
const SALES_SIMPLE_VIEW_KEY = "sgf.salesTotals.simpleView";
const SALES_COLUMN_LAYOUT_KEY = "sgf.salesTotals.columnLayout";
const COLOR_SCHEME_CLASSIC = "classic";
const COLOR_SCHEME_STREAMS = "streams";

function readSalesColorScheme() {
  try {
    const v = localStorage.getItem(SALES_COLOR_SCHEME_KEY);
    if (v === COLOR_SCHEME_STREAMS || v === COLOR_SCHEME_CLASSIC) return v;
  } catch {
    /* ignore */
  }
  return COLOR_SCHEME_CLASSIC;
}

function readSalesSimpleView() {
  try {
    return localStorage.getItem(SALES_SIMPLE_VIEW_KEY) === "1";
  } catch {
    /* ignore */
  }
  return false;
}

function readSalesColumnLayout() {
  try {
    const raw = localStorage.getItem(SALES_COLUMN_LAYOUT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const num = (v, min, fallback) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.max(min, Math.round(n)) : fallback;
    };
    return {
      stateColWidth: num(parsed.stateColWidth, MIN_STATE_COL, DEFAULT_STATE_COL),
      labelColWidth: num(parsed.labelColWidth, MIN_LABEL_COL, DEFAULT_LABEL_COL),
      nationalColWidth: num(parsed.nationalColWidth, MIN_NATIONAL_COL, DEFAULT_NATIONAL_COL),
      stateSlide: num(parsed.stateSlide, 0, DEFAULT_STATE_SLIDE),
    };
  } catch {
    return null;
  }
}

function writeSalesColumnLayout(layout) {
  try {
    localStorage.setItem(SALES_COLUMN_LAYOUT_KEY, JSON.stringify(layout));
  } catch {
    /* ignore */
  }
}

function solidTone(darker, lighter, outline = darker) {
  const bandAlt = `color-mix(in srgb, ${lighter} 50%, transparent)`;
  return {
    // All text black — coloured/light text is unreadable on these fills.
    accent: "#000000",
    border: outline,
    // Shell uses 50% light so full-light bands read clearly against it.
    shell: bandAlt,
    headerBg: darker,
    headerColor: "#000000",
    fillBg: lighter,
    fillBorder: outline,
    /** Full light + 50% light for alternating row bands. */
    band: lighter,
    bandAlt,
  };
}

function rowBandBackground(tone, index, fallback) {
  if (!tone?.band) return fallback;
  return index % 2 === 0 ? tone.band : tone.bandAlt;
}

/** Classic (current translucent) vs Streams (solid darker header / lighter body). */
function buildSalesColorScheme(scheme, accentByState) {
  const isStreams = scheme === COLOR_SCHEME_STREAMS;
  if (!isStreams) {
    return {
      id: COLOR_SCHEME_CLASSIC,
      bodyText: TEXT,
      bodyMuted: MUTED,
      VIC: {
        accent: accentByState.VIC,
        border: CLASSIC_STATE_BORDER.VIC,
        shell: `${accentByState.VIC}26`,
        headerBg: `${accentByState.VIC}55`,
        headerColor: accentByState.VIC,
        fillBg: STATE_TOTAL_FILL.VIC.bg,
        fillBorder: STATE_TOTAL_FILL.VIC.border,
      },
      QLD: {
        accent: accentByState.QLD,
        border: CLASSIC_STATE_BORDER.QLD,
        shell: `${accentByState.QLD}26`,
        headerBg: `${accentByState.QLD}55`,
        headerColor: accentByState.QLD,
        fillBg: STATE_TOTAL_FILL.QLD.bg,
        fillBorder: STATE_TOTAL_FILL.QLD.border,
      },
      NSW: {
        accent: accentByState.NSW,
        border: CLASSIC_STATE_BORDER.NSW,
        shell: `${accentByState.NSW}26`,
        headerBg: `${accentByState.NSW}55`,
        headerColor: accentByState.NSW,
        fillBg: STATE_TOTAL_FILL.NSW.bg,
        fillBorder: STATE_TOTAL_FILL.NSW.border,
      },
      GREEN: {
        accent: GREEN,
        border: GREEN,
        shell: `${GREEN}26`,
        headerBg: `${GREEN}55`,
        headerColor: GREEN,
        fillBg: "rgba(107,203,74,0.14)",
        fillBorder: "rgba(107,203,74,0.35)",
      },
      NATIONAL: {
        accent: GREEN,
        border: GREEN,
        shell: "rgba(107,203,74,0.08)",
        headerBg: "transparent",
        headerColor: TEXT,
        fillBg: "rgba(107,203,74,0.14)",
        fillBorder: "rgba(107,203,74,0.35)",
      },
      PURPLE: {
        accent: PURPLE,
        border: PURPLE,
        shell: "rgba(155,139,196,0.10)",
        headerBg: "transparent",
        headerColor: MUTED,
        fillBg: "rgba(155,139,196,0.10)",
        fillBorder: PURPLE,
      },
      GRAND: {
        accent: TEXT,
        border: GRAND_RAINBOW_BORDER,
        shell: GRAND_RAINBOW_SOFT,
        headerBg: GRAND_RAINBOW,
        headerColor: "#fff",
        fillBg: GRAND_RAINBOW_SOFT,
        fillBorder: GRAND_RAINBOW_BORDER,
      },
    };
  }

  const vic = STREAM_GROUP_COLORS.vic;
  const qld = STREAM_GROUP_COLORS.qld;
  const nsw = STREAM_GROUP_COLORS.nsw;
  const green = STREAM_GROUP_COLORS.green;
  const greenTone = solidTone(green.darker, green.lighter);
  const rainbow = `linear-gradient(90deg, ${vic.darker} 0%, ${qld.darker} 33%, ${nsw.darker} 66%, ${green.darker} 100%)`;
  const rainbowSoft = `linear-gradient(90deg, ${vic.lighter} 0%, ${qld.lighter} 33%, ${nsw.lighter} 66%, ${green.lighter} 100%)`;

  return {
    id: COLOR_SCHEME_STREAMS,
    bodyText: "#000000",
    bodyMuted: "#000000",
    VIC: solidTone(vic.darker, vic.lighter),
    QLD: solidTone(qld.darker, qld.lighter),
    NSW: solidTone(nsw.darker, nsw.lighter, nsw.outline || nsw.darker),
    GREEN: greenTone,
    NATIONAL: greenTone,
    PURPLE: solidTone(PURPLE, "#d4cce8"),
    GRAND: {
      accent: "#000000",
      border: "#000000",
      shell: rainbowSoft,
      headerBg: rainbow,
      headerColor: "#000000",
      fillBg: rainbowSoft,
      fillBorder: "#000000",
    },
  };
}

function dashCount(n) {
  return String(Number(n) || 0);
}

function dashMoney(n, formatCurrency) {
  return formatCurrency(Number(n) || 0);
}

function Cell({
  count,
  value,
  formatCurrency,
  green = false,
  labeled = false,
  textColor = TEXT,
  mutedColor = MUTED,
  greenColor = GREEN,
}) {
  const empty = (Number(count) || 0) === 0 && (Number(value) || 0) === 0;
  const numColor = empty ? mutedColor : green ? greenColor : textColor;
  if (labeled) {
    return (
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "auto auto 1fr auto auto",
          columnGap: 4,
          alignItems: "center",
          padding: "0 7px",
          minWidth: 0,
          width: "100%",
          height: "100%",
          boxSizing: "border-box",
          fontSize: 12,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        <span style={{ fontWeight: 400, color: mutedColor, whiteSpace: "nowrap" }}>Project:</span>
        <span
          style={{
            fontWeight: 700,
            color: numColor,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {dashCount(count)}
        </span>
        <span aria-hidden="true" />
        <span style={{ fontWeight: 400, color: mutedColor, whiteSpace: "nowrap" }}>Value:</span>
        <span
          style={{
            position: "relative",
            display: "inline-block",
            fontWeight: 700,
            color: numColor,
            whiteSpace: "nowrap",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {/* Exact width for 9 digits + commas: $999,999,999 */}
          <span style={{ visibility: "hidden", display: "block" }} aria-hidden="true">
            $999,999,999
          </span>
          <span
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "flex-end",
            }}
          >
            {dashMoney(value, formatCurrency)}
          </span>
        </span>
      </div>
    );
  }
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "minmax(0, 0.55fr) minmax(0, 1.45fr)",
        columnGap: 4,
        alignItems: "center",
        padding: "0 7px",
        minWidth: 0,
        width: "100%",
        height: "100%",
        boxSizing: "border-box",
      }}
    >
      <span
        style={{
          fontSize: 12,
          fontWeight: 700,
          color: numColor,
          fontVariantNumeric: "tabular-nums",
          textAlign: "left",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
      >
        {dashCount(count)}
      </span>
      <span
        style={{
          fontSize: 12,
          fontWeight: 700,
          color: numColor,
          fontVariantNumeric: "tabular-nums",
          textAlign: "right",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
      >
        {dashMoney(value, formatCurrency)}
      </span>
    </div>
  );
}

function ColumnShell({ borderColor, bg, header, children, style }) {
  return (
    <div
      style={{
        position: "relative",
        height: "100%",
        borderRadius: 6,
        background: bg,
        border: `1px solid ${borderColor}`,
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        ...style,
      }}
    >
      {header}
      <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>{children}</div>
    </div>
  );
}

function simpleAvg(count, value) {
  const c = Number(count) || 0;
  const v = Number(value) || 0;
  return c > 0 ? Math.round(v / c) : 0;
}

function SimpleMetricLine({
  label,
  value,
  formatCurrency,
  valueColor = TEXT,
  valueSize = 14,
  labelColor = MUTED,
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "baseline",
        justifyContent: "space-between",
        gap: 8,
        width: "100%",
        minWidth: 0,
      }}
    >
      <span style={{ fontSize: 11, fontWeight: 400, color: labelColor, whiteSpace: "nowrap" }}>
        {label}
      </span>
      <span
        style={{
          fontSize: valueSize,
          fontWeight: 800,
          color: valueColor,
          fontVariantNumeric: "tabular-nums",
          textAlign: "right",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          minWidth: 0,
        }}
      >
        {dashMoney(value, formatCurrency)}
      </span>
    </div>
  );
}

function SimpleTotalCard({
  title,
  count,
  value,
  average,
  projected,
  formatCurrency,
  accentColor,
  borderColor,
  fillBg,
  fillBorder,
  splitRows = null,
  showAverageProjected = true,
  fixedHeight = null,
  headerBg = null,
  headerColor = null,
  shellBg = null,
  mutedColor = MUTED,
  metricValueColor = null,
}) {
  const moneySlot = (amount, size = 17, color = accentColor) => (
    <span
      style={{
        position: "relative",
        display: "inline-block",
        fontWeight: 800,
        fontSize: size,
        color,
        whiteSpace: "nowrap",
        fontVariantNumeric: "tabular-nums",
      }}
    >
      <span style={{ visibility: "hidden", display: "block" }} aria-hidden="true">
        $999,999,999
      </span>
      <span
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "flex-end",
        }}
      >
        {dashMoney(amount, formatCurrency)}
      </span>
    </span>
  );

  return (
    <div
      data-simple-card
      style={{
        minWidth: 0,
        width: "100%",
        height: fixedHeight != null ? fixedHeight : "auto",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <ColumnShell
        borderColor={borderColor}
        bg={shellBg || `${accentColor}26`}
        style={{ minWidth: 0, width: "100%", height: "100%", flex: 1 }}
        header={
          <div
            style={{
              height: HEADER_H,
              flexShrink: 0,
              background: headerBg || `${accentColor}55`,
              borderBottom: `1px solid ${borderColor}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 11,
              fontWeight: 800,
              letterSpacing: 0.4,
              color: headerColor || accentColor,
              textTransform: "uppercase",
              padding: "0 8px",
              textAlign: "center",
            }}
          >
            {title}
          </div>
        }
      >
        <div
          style={{
            margin: COL_INSET,
            padding: "8px 8px 10px",
            borderRadius: 6,
            background: fillBg,
            border: `1px solid ${fillBorder}`,
            boxSizing: "border-box",
            flex: 1,
            minHeight: 0,
            display: "flex",
            flexDirection: "column",
            gap: 6,
          }}
        >
          <div
            style={{
              fontSize: 28,
              fontWeight: 800,
              color: accentColor,
              fontVariantNumeric: "tabular-nums",
              lineHeight: 1,
              textAlign: "left",
            }}
          >
            {dashCount(count)}
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "baseline",
              justifyContent: "space-between",
              gap: 8,
              width: "100%",
              minWidth: 0,
              fontSize: 12,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            <span style={{ fontWeight: 400, color: mutedColor, whiteSpace: "nowrap" }}>Total Value:</span>
            {moneySlot(value, 17)}
          </div>

          {splitRows ? (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "3.2em auto auto 1fr auto auto",
                columnGap: 4,
                rowGap: 6,
                width: "100%",
                minWidth: 0,
                fontSize: 12,
                fontVariantNumeric: "tabular-nums",
                alignItems: "center",
              }}
            >
              {splitRows}
            </div>
          ) : null}

          {showAverageProjected ? (
            <>
              <SimpleMetricLine
                label="Average Project Value:"
                value={average}
                formatCurrency={formatCurrency}
                valueColor={metricValueColor || TEXT}
                valueSize={14}
                labelColor={mutedColor}
              />
              <SimpleMetricLine
                label="Projected value:"
                value={projected}
                formatCurrency={formatCurrency}
                valueColor={metricValueColor || TEXT}
                valueSize={14}
                labelColor={mutedColor}
              />
            </>
          ) : null}
        </div>
      </ColumnShell>
    </div>
  );
}

function SimplifiedYearlySalesView({
  keys,
  retailByState,
  greenStreamsTotal,
  ipByState,
  stateTotals,
  grandTotal,
  palette,
  formatCurrency,
  projectedFor,
  projectedYearEndValue,
  calendarYearMeta,
}) {
  const wrapRef = useRef(null);
  const [cardHeight, setCardHeight] = useState(null);
  const colCount = Math.max(1, keys.length + 1);
  const bodyMuted = palette.bodyMuted;
  const bodyText = palette.bodyText;

  const sectionLabel = (text) => (
    <div
      style={{
        fontSize: 10,
        fontWeight: 800,
        letterSpacing: 0.8,
        color: palette.id === COLOR_SCHEME_STREAMS ? bodyText : MUTED,
        textTransform: "uppercase",
        marginBottom: 8,
      }}
    >
      {text}
    </div>
  );
  const cardRowStyle = {
    display: "grid",
    gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))`,
    gap: COL_GAP,
    alignItems: "start",
  };

  const projectedOrZero = (key) => {
    if (!calendarYearMeta || calendarYearMeta.mode === "future") return 0;
    return projectedFor(key) || 0;
  };

  const grandProjected =
    !calendarYearMeta || calendarYearMeta.mode === "future"
      ? 0
      : projectedYearEndValue != null
        ? Number(projectedYearEndValue)
        : 0;

  const ipSplitRows = keys.map((key) => {
    const split = ipByState?.[key] || { count: 0, value: 0 };
    const numColor =
      palette.id === COLOR_SCHEME_STREAMS ? bodyText : palette[key]?.accent || TEXT;
    const labelInk = palette.id === COLOR_SCHEME_STREAMS ? bodyMuted : MUTED;
    return (
      <React.Fragment key={`ip-split-${key}`}>
        <span style={{ fontWeight: 700, color: numColor, whiteSpace: "nowrap" }}>{key}</span>
        <span style={{ fontWeight: 400, color: labelInk, whiteSpace: "nowrap" }}>Project:</span>
        <span style={{ fontWeight: 700, color: numColor, whiteSpace: "nowrap" }}>
          {dashCount(split.count)}
        </span>
        <span aria-hidden="true" />
        <span style={{ fontWeight: 400, color: labelInk, whiteSpace: "nowrap" }}>Value:</span>
        <span
          style={{
            position: "relative",
            display: "inline-block",
            fontWeight: 700,
            fontSize: 14,
            color: numColor,
            whiteSpace: "nowrap",
          }}
        >
          <span style={{ visibility: "hidden", display: "block" }} aria-hidden="true">
            $999,999,999
          </span>
          <span
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "flex-end",
            }}
          >
            {dashMoney(split.value, formatCurrency)}
          </span>
        </span>
      </React.Fragment>
    );
  });

  useLayoutEffect(() => {
    const root = wrapRef.current;
    if (!root) return undefined;

    const equalize = () => {
      const cards = root.querySelectorAll("[data-simple-card]");
      if (!cards.length) return;
      cards.forEach((el) => {
        el.style.height = "auto";
      });
      let maxH = 0;
      cards.forEach((el) => {
        maxH = Math.max(maxH, el.offsetHeight);
      });
      const next = Math.ceil(maxH);
      const nextPx = `${next}px`;
      cards.forEach((el) => {
        el.style.height = nextPx;
      });
      setCardHeight((prev) => (prev === next ? prev : next));
    };

    equalize();
    let cancelled = false;
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!cancelled) equalize();
      });
    }
    return () => {
      cancelled = true;
    };
  }, [
    keys,
    retailByState,
    greenStreamsTotal,
    ipByState,
    stateTotals,
    grandTotal,
    projectedYearEndValue,
    calendarYearMeta,
    palette,
  ]);

  const cardFromTone = (tone, extra = {}) => ({
    accentColor: tone.accent,
    borderColor: tone.border,
    shellBg: tone.shell,
    headerBg: tone.headerBg,
    headerColor: tone.headerColor,
    fillBg: tone.fillBg,
    fillBorder: tone.fillBorder,
    mutedColor: bodyMuted,
    metricValueColor: bodyText,
    fixedHeight: cardHeight,
    ...extra,
  });

  return (
    <div
      ref={wrapRef}
      style={{
        flex: "0 1 auto",
        minHeight: 0,
        overflow: "auto",
        display: "flex",
        flexDirection: "column",
        gap: 16,
      }}
    >
      <div>
        {sectionLabel("Retail")}
        <div style={cardRowStyle}>
          {keys.map((key) => {
            const count = retailByState[key]?.count || 0;
            const value = retailByState[key]?.value || 0;
            return (
              <SimpleTotalCard
                key={`retail-${key}`}
                title={`Total ${key} Retail`}
                count={count}
                value={value}
                average={simpleAvg(count, value)}
                projected={projectedOrZero(key)}
                formatCurrency={formatCurrency}
                {...cardFromTone(palette[key])}
              />
            );
          })}
          <SimpleTotalCard
            title="Total Investment Partner"
            count={greenStreamsTotal?.salesCount || 0}
            value={greenStreamsTotal?.totalCost || 0}
            average={0}
            projected={0}
            formatCurrency={formatCurrency}
            splitRows={ipSplitRows}
            showAverageProjected={false}
            {...cardFromTone(palette.GREEN)}
          />
        </div>
      </div>

      <div>
        {sectionLabel("VIC / QLD / NSW Breakdown")}
        <div style={cardRowStyle}>
          {keys.map((key) => {
            const st = stateTotals[key] || { salesCount: 0, totalCost: 0, averagePrice: 0 };
            return (
              <SimpleTotalCard
                key={`break-${key}`}
                title={`${key} Total Sales`}
                count={st.salesCount || 0}
                value={st.totalCost || 0}
                average={st.averagePrice || simpleAvg(st.salesCount, st.totalCost)}
                projected={projectedOrZero(key)}
                formatCurrency={formatCurrency}
                {...cardFromTone(palette[key])}
              />
            );
          })}
          <SimpleTotalCard
            title="Grand Total Sales"
            count={grandTotal?.totalSales || 0}
            value={grandTotal?.totalCost || 0}
            average={
              grandTotal?.totalSales > 0
                ? Math.round(grandTotal.totalCost / grandTotal.totalSales)
                : 0
            }
            projected={grandProjected}
            formatCurrency={formatCurrency}
            {...cardFromTone(palette.GRAND)}
          />
        </div>
      </div>
    </div>
  );
}

export default function SalesTotalsDashboard({
  data,
  selectedYear,
  streamColors,
  onStateClick,
  fillAvailable = false,
  visibleStates = { VIC: true, QLD: true, NSW: true },
}) {
  const {
    streamTotals,
    greenStreamsTotal,
    stateTotals,
    grandTotal,
    calendarYearMeta,
    projectedVicStateValue,
    projectedQldStateValue,
    projectedNswStateValue,
    projectedYearEndValue,
    greenStreamNames,
  } = data;

  const formatCurrency = formatSalesTotalsCurrency;
  const greenNames = Array.isArray(greenStreamNames) ? greenStreamNames : greenSalesStreams();
  const keys = ["VIC", "QLD", "NSW"].filter((k) => visibleStates?.[k] !== false);

  const accent = {
    VIC: streamColors?.[SGF_VIC_STREAM]?.darker || STREAM_GROUP_COLORS.vic.darker || VIC,
    QLD: streamColors?.[SGF_QLD_STREAM]?.darker || STREAM_GROUP_COLORS.qld.darker || QLD,
    NSW: streamColors?.[SGF_NSW_STREAM]?.darker || STREAM_GROUP_COLORS.nsw.darker || NSW,
  };

  const retailByState = {
    VIC: {
      count: streamTotals[SGF_VIC_STREAM]?.salesCount || 0,
      value: streamTotals[SGF_VIC_STREAM]?.totalCost || 0,
    },
    QLD: {
      count: streamTotals[SGF_QLD_STREAM]?.salesCount || 0,
      value: streamTotals[SGF_QLD_STREAM]?.totalCost || 0,
    },
    NSW: {
      count: streamTotals[SGF_NSW_STREAM]?.salesCount || 0,
      value: streamTotals[SGF_NSW_STREAM]?.totalCost || 0,
    },
  };
  const retailTotal = {
    count: retailByState.VIC.count + retailByState.QLD.count + retailByState.NSW.count,
    value: retailByState.VIC.value + retailByState.QLD.value + retailByState.NSW.value,
  };

  const partners = greenNames.map((stream) => {
    const t = streamTotals[stream] || {
      salesCount: 0,
      totalCost: 0,
      vic: 0,
      qld: 0,
      nsw: 0,
      vicCost: 0,
      qldCost: 0,
      nswCost: 0,
    };
    return {
      stream,
      total: { count: t.salesCount || 0, value: t.totalCost || 0 },
      byState: {
        VIC: { count: t.vic || 0, value: t.vicCost || 0 },
        QLD: { count: t.qld || 0, value: t.qldCost || 0 },
        NSW: { count: t.nsw || 0, value: t.nswCost || 0 },
      },
    };
  });

  const ipByState = {
    VIC: {
      count: partners.reduce((s, p) => s + p.byState.VIC.count, 0),
      value: partners.reduce((s, p) => s + p.byState.VIC.value, 0),
    },
    QLD: {
      count: partners.reduce((s, p) => s + p.byState.QLD.count, 0),
      value: partners.reduce((s, p) => s + p.byState.QLD.value, 0),
    },
    NSW: {
      count: partners.reduce((s, p) => s + p.byState.NSW.count, 0),
      value: partners.reduce((s, p) => s + p.byState.NSW.value, 0),
    },
  };

  const projectedFor = (key) => {
    if (!calendarYearMeta || calendarYearMeta.mode === "future") return 0;
    const v =
      key === "VIC"
        ? projectedVicStateValue
        : key === "QLD"
          ? projectedQldStateValue
          : projectedNswStateValue;
    return v != null ? Number(v) : 0;
  };

  const activate = (state) =>
    onStateClick
      ? {
          role: "button",
          tabIndex: 0,
          onClick: () => onStateClick(state),
          onKeyDown: (e) => {
            if (e.key === "Enter" || e.key === " ") onStateClick(state);
          },
        }
      : {};

  const [boxSize, setBoxSize] = useState({ width: DEFAULT_WIDTH, height: DEFAULT_HEIGHT });
  const [boxPos, setBoxPos] = useState({ left: DEFAULT_BOX_X, top: DEFAULT_BOX_Y });
  const [isBoxDragging, setIsBoxDragging] = useState(false);
  const [simpleView, setSimpleView] = useState(readSalesSimpleView);
  const [colorScheme, setColorScheme] = useState(readSalesColorScheme);
  const palette = buildSalesColorScheme(colorScheme, accent);
  const savedLayout = useMemo(() => readSalesColumnLayout(), []);
  const [stateColWidth, setStateColWidth] = useState(
    () => savedLayout?.stateColWidth ?? DEFAULT_STATE_COL
  );
  const [labelColWidth, setLabelColWidth] = useState(
    () => savedLayout?.labelColWidth ?? DEFAULT_LABEL_COL
  );
  const [nationalColWidth, setNationalColWidth] = useState(
    () => savedLayout?.nationalColWidth ?? DEFAULT_NATIONAL_COL
  );
  /** Slide offset of the state trio inside the middle flex region (px from left). */
  const [stateSlide, setStateSlide] = useState(() => savedLayout?.stateSlide ?? DEFAULT_STATE_SLIDE);

  const dragRef = useRef(null);
  const midRef = useRef(null);
  const shellRef = useRef(null);
  const boxPosRef = useRef(boxPos);
  const boxSizeRef = useRef(boxSize);
  boxPosRef.current = boxPos;
  boxSizeRef.current = boxSize;

  const stateCount = keys.length;
  const stateGaps = Math.max(0, stateCount - 1) * COL_GAP;
  const trioWidth = stateCount * stateColWidth + stateGaps;

  const maxStateWidthForMid = (midW) =>
    Math.max(MIN_STATE_COL, Math.floor((Math.max(0, midW) - stateGaps) / Math.max(1, stateCount)));

  const getShellSize = useCallback(() => {
    const shell = shellRef.current;
    if (!shell) return { w: 0, h: 0 };
    return { w: shell.clientWidth, h: shell.clientHeight };
  }, []);

  const clampBoxInShell = useCallback((left, top, width, height) => {
    const { w: shellW, h: shellH } = getShellSize();
    if (shellW <= 0 || shellH <= 0) {
      return { left, top, width, height };
    }
    const nextW = Math.max(MIN_WIDTH, Math.min(width, shellW));
    const nextH =
      height == null ? null : Math.max(MIN_HEIGHT, Math.min(height, shellH));
    const maxLeft = Math.max(0, shellW - nextW);
    const maxTop = Math.max(0, shellH - (nextH ?? Math.min(shellH, MIN_HEIGHT)));
    return {
      left: Math.max(0, Math.min(maxLeft, left)),
      top: Math.max(0, Math.min(maxTop, top)),
      width: nextW,
      height: nextH,
    };
  }, [getShellSize]);

  // Place box centered (or top-centered) on first layout; re-clamp if shell shrinks
  useLayoutEffect(() => {
    const shell = shellRef.current;
    const box = dragRef.current;
    if (!shell || !box) return;
    const shellW = shell.clientWidth;
    const shellH = shell.clientHeight;
    if (shellW <= 0 || shellH <= 0) return;

    const pos = boxPosRef.current;
    const size = boxSizeRef.current;
    const boxH = size.height != null ? size.height : Math.round(box.getBoundingClientRect().height);
    const nextW = Math.min(size.width, shellW);

    if (pos.left == null || pos.top == null) {
      const left = Math.max(0, Math.round((shellW - nextW) / 2));
      const top = fillAvailable ? 0 : Math.max(0, Math.round((shellH - boxH) / 2));
      setBoxPos({ left, top });
      if (nextW !== size.width) {
        setBoxSize((s) => ({ ...s, width: nextW }));
      }
      return;
    }

    const clamped = clampBoxInShell(pos.left, pos.top, size.width, size.height);
    if (
      clamped.left !== pos.left ||
      clamped.top !== pos.top ||
      clamped.width !== size.width ||
      clamped.height !== size.height
    ) {
      setBoxPos({ left: clamped.left, top: clamped.top });
      if (clamped.width !== size.width || clamped.height !== size.height) {
        setBoxSize({ width: clamped.width, height: clamped.height });
      }
    }
  }, [boxSize.width, boxSize.height, clampBoxInShell, fillAvailable]);

  // Keep trio inside middle (purple|gap … gap|green) — clamp width + slide
  useLayoutEffect(() => {
    // Hidden in simple view — clientWidth is 0 and must not overwrite saved widths.
    if (simpleView) return;
    const mid = midRef.current;
    if (!mid) return;
    const midW = mid.clientWidth;
    if (midW <= 0) return;
    const maxW = maxStateWidthForMid(midW);
    if (stateColWidth > maxW) {
      setStateColWidth(maxW);
      return;
    }
    const maxSlide = Math.max(0, midW - trioWidth);
    setStateSlide((s) => Math.max(0, Math.min(maxSlide, s)));
  }, [
    simpleView,
    trioWidth,
    stateColWidth,
    boxSize.width,
    labelColWidth,
    nationalColWidth,
    stateCount,
    stateGaps,
  ]);

  useEffect(() => {
    writeSalesColumnLayout({
      stateColWidth,
      labelColWidth,
      nationalColWidth,
      stateSlide,
    });
  }, [stateColWidth, labelColWidth, nationalColWidth, stateSlide]);

  const onBoxResizeStart = useCallback(
    (edge, e) => {
      e.preventDefault();
      e.stopPropagation();
      const startX = e.clientX;
      const startY = e.clientY;
      const startW = boxSize.width;
      const el = dragRef.current;
      const startH =
        boxSize.height != null ? boxSize.height : el ? el.getBoundingClientRect().height : MIN_HEIGHT;
      const startLeft = boxPos.left ?? 0;
      const startTop = boxPos.top ?? 0;
      const { w: shellW, h: shellH } = getShellSize();

      const onMove = (ev) => {
        let nextLeft = startLeft;
        let nextTop = startTop;
        let nextW = startW;
        let nextH = startH;

        if (edge === "right" || edge === "corner") {
          const maxW = Math.max(MIN_WIDTH, shellW - startLeft);
          nextW = Math.max(MIN_WIDTH, Math.min(maxW, startW + (ev.clientX - startX)));
        }
        if (edge === "left") {
          const rightEdge = startLeft + startW;
          const rawLeft = startLeft + (ev.clientX - startX);
          nextLeft = Math.max(0, Math.min(rightEdge - MIN_WIDTH, rawLeft));
          nextW = rightEdge - nextLeft;
        }
        if (edge === "bottom" || edge === "corner") {
          const maxH = Math.max(MIN_HEIGHT, shellH - startTop);
          nextH = Math.max(MIN_HEIGHT, Math.min(maxH, startH + (ev.clientY - startY)));
        }

        setBoxPos({ left: Math.round(nextLeft), top: Math.round(nextTop) });
        setBoxSize({
          width: Math.round(nextW),
          height: edge === "left" || edge === "right" ? boxSize.height : Math.round(nextH),
        });
      };
      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    },
    [boxPos.left, boxPos.top, boxSize.height, boxSize.width, getShellSize]
  );

  /** Purple — resize from right edge only. */
  const onLabelResizeStart = useCallback(
    (e) => {
      e.preventDefault();
      e.stopPropagation();
      const startX = e.clientX;
      const startW = labelColWidth;
      const onMove = (ev) => {
        setLabelColWidth(Math.max(MIN_LABEL_COL, Math.round(startW + (ev.clientX - startX))));
      };
      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    },
    [labelColWidth]
  );

  /** Green — resize from left edge only. */
  const onNationalResizeStart = useCallback(
    (e) => {
      e.preventDefault();
      e.stopPropagation();
      const startX = e.clientX;
      const startW = nationalColWidth;
      const onMove = (ev) => {
        setNationalColWidth(Math.max(MIN_NATIONAL_COL, Math.round(startW - (ev.clientX - startX))));
      };
      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    },
    [nationalColWidth]
  );

  /** State columns — any edge; all three stay equal; never grow under purple/green. */
  const onStateResizeStart = useCallback(
    (side, e) => {
      e.preventDefault();
      e.stopPropagation();
      const startX = e.clientX;
      const startW = stateColWidth;
      const startSlide = stateSlide;
      const startTrio = stateCount * startW + stateGaps;
      const midW = midRef.current?.clientWidth ?? 0;

      const onMove = (ev) => {
        const delta = side === "left" ? startX - ev.clientX : ev.clientX - startX;
        let nextW = Math.max(MIN_STATE_COL, Math.round(startW + delta));
        let nextTrio = stateCount * nextW + stateGaps;
        let nextSlide = startSlide;

        if (side === "right") {
          // Left edge stays put — stop at green box
          const maxTrio = Math.max(0, midW - startSlide);
          if (nextTrio > maxTrio) {
            nextW = Math.max(
              MIN_STATE_COL,
              Math.floor((maxTrio - stateGaps) / Math.max(1, stateCount))
            );
          }
          nextSlide = startSlide;
        } else {
          // Right edge stays put — stop at purple (slide >= 0) and green
          const rightEdge = Math.min(midW, startSlide + startTrio);
          nextSlide = rightEdge - nextTrio;
          if (nextSlide < 0) {
            nextSlide = 0;
            nextW = Math.max(
              MIN_STATE_COL,
              Math.floor((rightEdge - stateGaps) / Math.max(1, stateCount))
            );
            nextTrio = stateCount * nextW + stateGaps;
          }
          if (nextSlide + nextTrio > midW) {
            nextW = Math.max(
              MIN_STATE_COL,
              Math.floor((midW - nextSlide - stateGaps) / Math.max(1, stateCount))
            );
          }
        }

        setStateColWidth(nextW);
        setStateSlide(Math.max(0, nextSlide));
      };
      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    },
    [stateColWidth, stateSlide, stateCount, stateGaps]
  );

  /** Header grab — slide trio only; no width changes. */
  const onStateSlideStart = useCallback(
    (e) => {
      e.preventDefault();
      e.stopPropagation();
      const startX = e.clientX;
      const startSlide = stateSlide;
      const mid = midRef.current;
      const maxSlide = mid ? Math.max(0, mid.clientWidth - trioWidth) : 0;

      const onMove = (ev) => {
        const next = startSlide + (ev.clientX - startX);
        setStateSlide(Math.max(0, Math.min(maxSlide, Math.round(next))));
      };
      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    },
    [stateSlide, trioWidth]
  );

  /** Grab near Yearly Sales heading — move the whole sales box. */
  const onBoxMoveStart = useCallback(
    (e) => {
      if (e.button != null && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      const startX = e.clientX;
      const startY = e.clientY;
      const startLeft = boxPos.left ?? 0;
      const startTop = boxPos.top ?? 0;
      const box = dragRef.current;
      const boxW = boxSize.width;
      const boxH =
        boxSize.height != null
          ? boxSize.height
          : box
            ? box.getBoundingClientRect().height
            : MIN_HEIGHT;
      const { w: shellW, h: shellH } = getShellSize();
      const maxLeft = Math.max(0, shellW - boxW);
      const maxTop = Math.max(0, shellH - boxH);
      setIsBoxDragging(true);

      const onMove = (ev) => {
        const nextLeft = Math.max(0, Math.min(maxLeft, startLeft + (ev.clientX - startX)));
        const nextTop = Math.max(0, Math.min(maxTop, startTop + (ev.clientY - startY)));
        setBoxPos({ left: Math.round(nextLeft), top: Math.round(nextTop) });
      };
      const onUp = () => {
        setIsBoxDragging(false);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    },
    [boxPos.left, boxPos.top, boxSize.height, boxSize.width, getShellSize]
  );

  useEffect(() => {
    const onWin = () => {
      const pos = boxPosRef.current;
      const size = boxSizeRef.current;
      if (pos.left == null || pos.top == null) return;
      const clamped = clampBoxInShell(pos.left, pos.top, size.width, size.height);
      setBoxPos({ left: clamped.left, top: clamped.top });
      setBoxSize({ width: clamped.width, height: clamped.height });
    };
    window.addEventListener("resize", onWin);
    return () => window.removeEventListener("resize", onWin);
  }, [clampBoxInShell]);

  const handleEdge = (cursor) => ({
    position: "absolute",
    zIndex: 8,
    background: "transparent",
    cursor,
    touchAction: "none",
  });

  const ink = palette.bodyText;
  const rows = [
    {
      key: "retail",
      label: "Retail",
      labelColor: colorScheme === COLOR_SCHEME_STREAMS ? ink : PURPLE,
      stripe: PURPLE,
      bg: "rgba(155,139,196,0.16)",
      byState: retailByState,
      total: retailTotal,
      greenNums: false,
    },
    ...partners.map((p, i) => ({
      key: p.stream,
      label: p.stream,
      labelColor: ink,
      stripe: "#5A9A3A",
      bg: i % 2 === 0 ? "rgba(255,255,255,0.03)" : "rgba(107,203,74,0.05)",
      byState: p.byState,
      total: p.total,
      greenNums: false,
      isPartner: true,
    })),
    {
      key: "ip-sub",
      label: "Investment subtotal",
      labelColor: colorScheme === COLOR_SCHEME_STREAMS ? ink : GREEN,
      stripe: GREEN,
      bg: "rgba(107,203,74,0.14)",
      byState: ipByState,
      total: {
        count: greenStreamsTotal.salesCount,
        value: greenStreamsTotal.totalCost,
      },
      greenNums: true,
      spacerBefore: true,
    },
  ];
  const cellColors = {
    textColor: ink,
    mutedColor: palette.bodyMuted,
    greenColor: colorScheme === COLOR_SCHEME_STREAMS ? ink : GREEN,
  };

  const boxPlaced = boxPos.left != null && boxPos.top != null;

  return (
    <div
      ref={shellRef}
      style={{
        width: "100%",
        minWidth: 0,
        minHeight: 0,
        flex: fillAvailable ? 1 : undefined,
        height: fillAvailable ? "100%" : undefined,
        boxSizing: "border-box",
        padding: fillAvailable ? "0 0 8px" : 0,
        position: "relative",
        overflow: "hidden",
      }}
    >
      <div
        ref={dragRef}
        style={{
          position: "absolute",
          left: boxPlaced ? boxPos.left : "50%",
          top: boxPlaced ? boxPos.top : fillAvailable ? 0 : "50%",
          transform: boxPlaced ? undefined : fillAvailable ? "translateX(-50%)" : "translate(-50%, -50%)",
          width: boxSize.width,
          height: boxSize.height != null ? boxSize.height : "auto",
          maxWidth: "100%",
          background: FRAME,
          borderRadius: 12,
          padding: 10,
          boxSizing: "border-box",
          zIndex: isBoxDragging ? 2 : 1,
        }}
      >
        <div
          title="Drag to resize"
          onPointerDown={(e) => onBoxResizeStart("left", e)}
          style={{ ...handleEdge("ew-resize"), left: 0, top: 12, bottom: 12, width: 8 }}
        />
        <div
          title="Drag to resize"
          onPointerDown={(e) => onBoxResizeStart("right", e)}
          style={{ ...handleEdge("ew-resize"), right: 0, top: 12, bottom: 12, width: 8 }}
        />
        <div
          title="Drag to resize"
          onPointerDown={(e) => onBoxResizeStart("bottom", e)}
          style={{ ...handleEdge("ns-resize"), left: 12, right: 12, bottom: 0, height: 8 }}
        />
        <div
          title="Drag to resize"
          onPointerDown={(e) => onBoxResizeStart("corner", e)}
          style={{
            ...handleEdge("nwse-resize"),
            right: 0,
            bottom: 0,
            width: 14,
            height: 14,
            borderRadius: 3,
            background: "rgba(255,255,255,0.18)",
            border: "1px solid rgba(255,255,255,0.35)",
          }}
        />

        <div
          style={{
            background: CARD,
            borderRadius: 10,
            padding: "14px 14px 12px",
            boxSizing: "border-box",
            height: boxSize.height != null ? "100%" : "auto",
            display: "flex",
            flexDirection: "column",
            minHeight: 0,
            overflow: "hidden",
          }}
        >
          <div
            title="Drag to move"
            onPointerDown={onBoxMoveStart}
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 12,
              flexShrink: 0,
              cursor: isBoxDragging ? "grabbing" : "grab",
              userSelect: "none",
              touchAction: "none",
              padding: "2px 0 4px",
              gap: 12,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
              <div style={{ fontSize: 20, fontWeight: 800, color: TEXT, pointerEvents: "none" }}>
                Yearly Sales
              </div>
              <button
                type="button"
                title={simpleView ? "Show full view" : "Show simplified view"}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  setSimpleView((v) => {
                    const next = !v;
                    try {
                      localStorage.setItem(SALES_SIMPLE_VIEW_KEY, next ? "1" : "0");
                    } catch {
                      /* ignore */
                    }
                    return next;
                  });
                }}
                style={{
                  border: `1px solid ${MUTED}`,
                  background: simpleView ? "rgba(255,255,255,0.12)" : "transparent",
                  color: TEXT,
                  borderRadius: 6,
                  padding: "4px 10px",
                  fontSize: 11,
                  fontWeight: 600,
                  letterSpacing: 0.3,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  flexShrink: 0,
                }}
              >
                {simpleView ? "Full view" : "Simple view"}
              </button>
              <button
                type="button"
                title={
                  colorScheme === COLOR_SCHEME_STREAMS
                    ? "Switch back to classic colours"
                    : "Try Streams-style solid colours"
                }
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  setColorScheme((prev) => {
                    const next =
                      prev === COLOR_SCHEME_STREAMS ? COLOR_SCHEME_CLASSIC : COLOR_SCHEME_STREAMS;
                    try {
                      localStorage.setItem(SALES_COLOR_SCHEME_KEY, next);
                    } catch {
                      /* ignore */
                    }
                    return next;
                  });
                }}
                style={{
                  border: `1px solid ${MUTED}`,
                  background:
                    colorScheme === COLOR_SCHEME_STREAMS ? "rgba(255,255,255,0.12)" : "transparent",
                  color: TEXT,
                  borderRadius: 6,
                  padding: "4px 10px",
                  fontSize: 11,
                  fontWeight: 600,
                  letterSpacing: 0.3,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  flexShrink: 0,
                }}
              >
                {colorScheme === COLOR_SCHEME_STREAMS ? "Classic colours" : "Streams colours"}
              </button>
            </div>
            <div
              style={{
                fontSize: 13,
                fontWeight: 600,
                color: MUTED,
                pointerEvents: "none",
              }}
            >
              {selectedYear || ""}
            </div>
          </div>

          {simpleView ? (
            <SimplifiedYearlySalesView
              keys={keys}
              retailByState={retailByState}
              greenStreamsTotal={greenStreamsTotal}
              ipByState={ipByState}
              stateTotals={stateTotals}
              grandTotal={grandTotal}
              palette={palette}
              formatCurrency={formatCurrency}
              projectedFor={projectedFor}
              projectedYearEndValue={projectedYearEndValue}
              calendarYearMeta={calendarYearMeta}
            />
          ) : null}

          {/* MAIN ROW: purple | middle (sliding states) | green */}
          <div
            style={{
              flex: 1,
              minHeight: 0,
              display: simpleView ? "none" : "flex",
              flexDirection: "row",
              alignItems: "stretch",
              gap: COL_GAP,
              width: "100%",
            }}
          >
            {/* PURPLE — left pinned; resize from right */}
            <div style={{ position: "relative", width: labelColWidth, flex: "0 0 auto", minWidth: 0 }}>
              <ColumnShell
                borderColor={palette.PURPLE.border}
                bg={palette.PURPLE.shell}
                header={
                  <div
                    style={{
                      height: HEADER_H,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 10,
                      fontWeight: 700,
                      letterSpacing: 0.8,
                      color: palette.PURPLE.headerColor,
                      background: palette.PURPLE.headerBg,
                      textTransform: "uppercase",
                      flexShrink: 0,
                    }}
                  >
                    Sales Stream
                  </div>
                }
              >
                <div style={{ display: "flex", flexDirection: "column", gap: ROW_GAP, paddingTop: 6 }}>
                  {rows.map((row, rowIndex) => (
                    <React.Fragment key={`L-${row.key}`}>
                      {row.isPartner && rows[1]?.key === row.key ? (
                        <>
                          <div style={{ height: ROW_H }} aria-hidden="true" />
                          <div
                            style={{
                              padding: "5px 0 1px 10px",
                              fontSize: 10,
                              fontWeight: 800,
                              letterSpacing: 0.8,
                              color: colorScheme === COLOR_SCHEME_STREAMS ? ink : GREEN,
                              textTransform: "uppercase",
                            }}
                          >
                            Investment Partners
                          </div>
                        </>
                      ) : null}
                      {row.spacerBefore ? <div style={{ height: ROW_H }} /> : null}
                      <div
                        style={{
                          height: ROW_H,
                          background: rowBandBackground(palette.PURPLE, rowIndex, row.bg),
                          display: "flex",
                          alignItems: "center",
                          boxSizing: "border-box",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          title={row.label}
                          style={{
                            padding: "0 10px",
                            fontSize: 12,
                            fontWeight: 650,
                            color: row.labelColor,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {row.label}
                        </div>
                      </div>
                    </React.Fragment>
                  ))}
                </div>
                <div style={{ flex: 1 }} />
              </ColumnShell>
              <div
                title="Resize stream column"
                onPointerDown={onLabelResizeStart}
                style={{
                  position: "absolute",
                  right: -4,
                  top: 0,
                  bottom: 0,
                  width: 8,
                  cursor: "col-resize",
                  zIndex: 9,
                  touchAction: "none",
                }}
              />
            </div>

            {/* MIDDLE — state trio slides here; widths unchanged on slide */}
            <div
              ref={midRef}
              style={{
                flex: "1 1 auto",
                minWidth: 0,
                position: "relative",
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  position: "absolute",
                  top: 0,
                  bottom: 0,
                  left: stateSlide,
                  display: "flex",
                  flexDirection: "row",
                  gap: COL_GAP,
                  width: trioWidth,
                }}
              >
                {keys.map((key) => (
                  <div
                    key={key}
                    style={{
                      position: "relative",
                      width: stateColWidth,
                      flex: "0 0 auto",
                      height: "100%",
                    }}
                  >
                    <ColumnShell
                      borderColor={palette[key].border}
                      bg={palette[key].shell}
                      header={
                        <div
                          title="Drag to slide columns — widths stay the same"
                          onPointerDown={onStateSlideStart}
                          style={{
                            height: HEADER_H,
                            flexShrink: 0,
                            background: palette[key].headerBg,
                            borderBottom: `1px solid ${palette[key].border}`,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: 12,
                            fontWeight: 800,
                            letterSpacing: 0.4,
                            color: palette[key].headerColor,
                            cursor: "grab",
                            userSelect: "none",
                            touchAction: "none",
                          }}
                        >
                          {key}
                        </div>
                      }
                    >
                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: ROW_GAP,
                          paddingTop: 6,
                        }}
                      >
                        {rows.map((row, rowIndex) => (
                          <React.Fragment key={`${key}-${row.key}`}>
                            {row.isPartner && rows[1]?.key === row.key ? (
                              <>
                                <div style={{ height: ROW_H }} aria-hidden="true" />
                                <div style={{ height: 18 }} aria-hidden="true" />
                              </>
                            ) : null}
                            {row.spacerBefore ? <div style={{ height: ROW_H }} /> : null}
                            <div
                              style={{
                                height: ROW_H,
                                background: rowBandBackground(palette[key], rowIndex, row.bg),
                              }}
                            >
                              <Cell
                                count={row.byState[key].count}
                                value={row.byState[key].value}
                                formatCurrency={formatCurrency}
                                green={row.greenNums}
                                labeled
                                {...cellColors}
                              />
                            </div>
                          </React.Fragment>
                        ))}
                      </div>

                      <div style={{ flex: 1 }} />

                      {(() => {
                        const st = stateTotals[key] || { salesCount: 0, averagePrice: 0, totalCost: 0 };
                        const tone = palette[key];
                        const color = tone.accent;
                        const metricRow = (label, value, opts = {}) => (
                          <div
                            style={{
                              display: "flex",
                              alignItems: "baseline",
                              justifyContent: "space-between",
                              gap: 8,
                              width: "100%",
                              minWidth: 0,
                            }}
                          >
                            <span
                              style={{
                                fontSize: 11,
                                fontWeight: 400,
                                color: palette.bodyMuted,
                                whiteSpace: "nowrap",
                                flexShrink: 0,
                              }}
                            >
                              {label}
                            </span>
                            <span
                              style={{
                                fontSize: opts.valueSize || 11,
                                fontWeight: opts.valueWeight || 600,
                                color: opts.valueColor || palette.bodyText,
                                fontVariantNumeric: "tabular-nums",
                                textAlign: "right",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                                minWidth: 0,
                              }}
                            >
                              {value}
                            </span>
                          </div>
                        );
                        return (
                          <div
                            {...activate(key)}
                            style={{
                              margin: COL_INSET,
                              padding: "8px 8px 10px",
                              borderRadius: 6,
                              background: tone.fillBg,
                              border: `1px solid ${tone.fillBorder}`,
                              boxSizing: "border-box",
                              cursor: onStateClick ? "pointer" : undefined,
                            }}
                          >
                            <div
                              style={{
                                fontSize: 11,
                                fontWeight: 800,
                                color: palette.bodyText,
                                letterSpacing: 0.4,
                                marginBottom: 4,
                              }}
                            >
                              {key} TOTAL SALES
                            </div>
                            <div
                              style={{
                                fontSize: 28,
                                fontWeight: 800,
                                color,
                                fontVariantNumeric: "tabular-nums",
                                lineHeight: 1,
                                textAlign: "left",
                              }}
                            >
                              {st.salesCount}
                            </div>
                            <div
                              style={{
                                marginTop: 8,
                                display: "flex",
                                flexDirection: "column",
                                gap: 3,
                                width: "100%",
                              }}
                            >
                              {metricRow("Total Value", formatCurrency(st.totalCost || 0), {
                                valueSize: 12,
                                valueWeight: 800,
                                valueColor: color,
                              })}
                              {metricRow("Average sale", formatCurrency(st.averagePrice || 0))}
                              {metricRow("Projected value", formatCurrency(projectedFor(key)))}
                            </div>
                          </div>
                        );
                      })()}
                    </ColumnShell>

                    <div
                      title="Resize state columns"
                      onPointerDown={(e) => onStateResizeStart("left", e)}
                      style={{
                        position: "absolute",
                        left: -4,
                        top: 0,
                        bottom: 0,
                        width: 8,
                        cursor: "col-resize",
                        zIndex: 9,
                        touchAction: "none",
                      }}
                    />
                    <div
                      title="Resize state columns"
                      onPointerDown={(e) => onStateResizeStart("right", e)}
                      style={{
                        position: "absolute",
                        right: -4,
                        top: 0,
                        bottom: 0,
                        width: 8,
                        cursor: "col-resize",
                        zIndex: 9,
                        touchAction: "none",
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* GREEN — right pinned; resize from left */}
            <div style={{ position: "relative", width: nationalColWidth, flex: "0 0 auto", minWidth: 0 }}>
              <ColumnShell
                borderColor={palette.NATIONAL.border}
                bg={palette.NATIONAL.shell}
                header={
                  <div
                    style={{
                      height: HEADER_H,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 10,
                      fontWeight: 800,
                      letterSpacing: 0.55,
                      color: palette.NATIONAL.headerColor,
                      background: palette.NATIONAL.headerBg,
                      textTransform: "uppercase",
                      flexShrink: 0,
                    }}
                  >
                    National Total
                  </div>
                }
              >
                <div style={{ display: "flex", flexDirection: "column", gap: ROW_GAP, paddingTop: 6 }}>
                  {rows.map((row, rowIndex) => (
                    <React.Fragment key={`R-${row.key}`}>
                      {row.isPartner && rows[1]?.key === row.key ? (
                        <>
                          <div style={{ height: ROW_H }} aria-hidden="true" />
                          <div style={{ height: 18 }} aria-hidden="true" />
                        </>
                      ) : null}
                      {row.spacerBefore ? <div style={{ height: ROW_H }} /> : null}
                      <div
                        style={{
                          height: ROW_H,
                          background: rowBandBackground(palette.NATIONAL, rowIndex, row.bg),
                        }}
                      >
                        <Cell
                          count={row.total.count}
                          value={row.total.value}
                          formatCurrency={formatCurrency}
                          green
                          {...cellColors}
                        />
                      </div>
                    </React.Fragment>
                  ))}
                </div>
                <div style={{ flex: 1 }} />
                <div
                  style={{
                    margin: COL_INSET,
                    padding: "8px 8px 10px",
                    borderRadius: 6,
                    background: palette.GRAND.fillBg,
                    border: `1px solid ${palette.GRAND.fillBorder}`,
                    boxSizing: "border-box",
                  }}
                >
                  <div
                    style={{
                      fontSize: 11,
                      fontWeight: 800,
                      color: palette.GRAND.headerColor,
                      letterSpacing: 0.4,
                      marginBottom: 4,
                      padding: "4px 6px",
                      borderRadius: 4,
                      background: palette.GRAND.headerBg,
                    }}
                  >
                    GRAND TOTAL SALES
                  </div>
                  <div
                    style={{
                      fontSize: 28,
                      fontWeight: 800,
                      color: palette.GRAND.accent,
                      fontVariantNumeric: "tabular-nums",
                      lineHeight: 1,
                      textAlign: "left",
                    }}
                  >
                    {grandTotal.totalSales}
                  </div>
                  <div
                    style={{
                      marginTop: 8,
                      display: "flex",
                      flexDirection: "column",
                      gap: 3,
                      width: "100%",
                    }}
                  >
                    {[
                      {
                        label: "Total Value",
                        value: formatCurrency(grandTotal.totalCost || 0),
                        valueSize: 12,
                        valueWeight: 800,
                        valueColor: palette.GRAND.accent,
                      },
                      {
                        label: "Average sale",
                        value: formatCurrency(
                          grandTotal.totalSales > 0
                            ? Math.round(grandTotal.totalCost / grandTotal.totalSales)
                            : 0
                        ),
                      },
                      {
                        label: "Projected value",
                        value: formatCurrency(
                          !calendarYearMeta || calendarYearMeta.mode === "future"
                            ? 0
                            : projectedYearEndValue != null
                              ? Number(projectedYearEndValue)
                              : 0
                        ),
                      },
                    ].map((row) => (
                      <div
                        key={row.label}
                        style={{
                          display: "flex",
                          alignItems: "baseline",
                          justifyContent: "space-between",
                          gap: 8,
                          width: "100%",
                          minWidth: 0,
                        }}
                      >
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 400,
                            color: palette.bodyMuted,
                            whiteSpace: "nowrap",
                            flexShrink: 0,
                          }}
                        >
                          {row.label}
                        </span>
                        <span
                          style={{
                            fontSize: row.valueSize || 11,
                            fontWeight: row.valueWeight || 600,
                            color: row.valueColor || palette.bodyText,
                            fontVariantNumeric: "tabular-nums",
                            textAlign: "right",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                            minWidth: 0,
                          }}
                        >
                          {row.value}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </ColumnShell>
              <div
                title="Resize totals column"
                onPointerDown={onNationalResizeStart}
                style={{
                  position: "absolute",
                  left: -4,
                  top: 0,
                  bottom: 0,
                  width: 8,
                  cursor: "col-resize",
                  zIndex: 9,
                  touchAction: "none",
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
