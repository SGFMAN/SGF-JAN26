import React from "react";
import { STREAM_GROUP_COLORS } from "../utils/streamColors";
import { formatSalesTotalsCurrency } from "../utils/salesTotalsCompute";
import { UI } from "../utils/uiThemeTokens.js";

const MONUMENT = UI.textPrimary;
const { vic: VIC_COLORS, qld: QLD_COLORS, green: GREEN_COLORS } = STREAM_GROUP_COLORS;

const MAX_JOBS = 45;
const CHART_HEIGHT = 480;
const BAR_AREA_HEIGHT = 440;
const BOTTOM_OFFSET = (CHART_HEIGHT - BAR_AREA_HEIGHT) / 2;

/**
 * Static monthly stacked bar chart for PDF export (VIC / QLD / Investment Partners).
 */
export default function PdfMonthlyBarChart({ monthlyData = [] }) {
  const formatCurrency = formatSalesTotalsCurrency;

  return (
    <div style={{ width: "100%", position: "relative", display: "flex" }}>
      <div
        style={{
          width: "48px",
          flexShrink: 0,
          position: "relative",
          height: `${CHART_HEIGHT}px`,
          marginRight: "8px",
        }}
      >
        {Array.from({ length: MAX_JOBS / 5 + 1 }, (_, i) => {
          const jobCount = i * 5;
          const bottomPosition = BOTTOM_OFFSET + (jobCount / MAX_JOBS) * BAR_AREA_HEIGHT;
          return (
            <div
              key={jobCount}
              style={{
                position: "absolute",
                bottom: `${bottomPosition}px`,
                right: 0,
                transform: "translateY(50%)",
                fontSize: "0.75rem",
                fontWeight: 600,
                color: MONUMENT,
              }}
            >
              {jobCount}
            </div>
          );
        })}
      </div>

      <div style={{ flex: 1, position: "relative", minWidth: 0 }}>
        <div
          style={{
            position: "absolute",
            inset: 0,
            height: `${CHART_HEIGHT}px`,
            pointerEvents: "none",
            padding: "0 8px",
          }}
        >
          {Array.from({ length: MAX_JOBS / 5 + 1 }, (_, i) => {
            const jobCount = i * 5;
            const bottomPosition = BOTTOM_OFFSET + (jobCount / MAX_JOBS) * BAR_AREA_HEIGHT;
            return (
              <div
                key={`grid-${jobCount}`}
                style={{
                  position: "absolute",
                  bottom: `${bottomPosition}px`,
                  left: "8px",
                  right: "8px",
                  height: "1px",
                  backgroundColor: "#d0d0d0",
                  opacity: 0.55,
                }}
              />
            );
          })}
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "space-between",
            gap: "6px",
            height: `${CHART_HEIGHT}px`,
            padding: "0 8px",
            position: "relative",
          }}
        >
          {monthlyData.map((month) => {
            const segments = [
              {
                key: "green",
                height: ((month.greenStreamSalesCount || 0) / MAX_JOBS) * BAR_AREA_HEIGHT,
                count: month.greenStreamSalesCount || 0,
                value: month.greenStreamTotalValue || 0,
                bg: GREEN_COLORS.darker,
              },
              {
                key: "qld",
                height: ((month.qldSalesCount || 0) / MAX_JOBS) * BAR_AREA_HEIGHT,
                count: month.qldSalesCount || 0,
                value: month.qldTotalValue || 0,
                bg: QLD_COLORS.darker,
              },
              {
                key: "vic",
                height: ((month.vicSalesCount || 0) / MAX_JOBS) * BAR_AREA_HEIGHT,
                count: month.vicSalesCount || 0,
                value: month.vicTotalValue || 0,
                bg: VIC_COLORS.darker,
              },
            ].filter((s) => s.height > 0);

            const totalCount =
              (month.vicSalesCount || 0) +
              (month.qldSalesCount || 0) +
              (month.greenStreamSalesCount || 0);
            const totalValue =
              (month.vicTotalValue || 0) +
              (month.qldTotalValue || 0) +
              (month.greenStreamTotalValue || 0);
            const totalHeight = segments.reduce((sum, s) => sum + s.height, 0);

            return (
              <div
                key={month.name}
                style={{
                  flex: "1 1 0",
                  minWidth: 0,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "flex-end",
                  height: "100%",
                  paddingBottom: `${BOTTOM_OFFSET}px`,
                  boxSizing: "border-box",
                }}
              >
                {totalCount > 0 && (
                  <div
                    style={{
                      fontSize: "0.68rem",
                      fontWeight: 700,
                      color: MONUMENT,
                      marginBottom: "4px",
                      textAlign: "center",
                      lineHeight: 1.15,
                    }}
                  >
                    {totalCount}
                    <div style={{ fontWeight: 600, opacity: 0.85 }}>{formatCurrency(totalValue)}</div>
                  </div>
                )}
                <div
                  style={{
                    width: "78%",
                    maxWidth: "72px",
                    height: `${Math.max(totalHeight, 0)}px`,
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "flex-end",
                    borderRadius: "4px 4px 0 0",
                    overflow: "visible",
                  }}
                >
                  {segments.map((seg, si) => {
                    const n = segments.length;
                    const isTop = si === 0;
                    const isBottom = si === n - 1;
                    let radius = "0";
                    if (n === 1) radius = "4px 4px 0 0";
                    else if (isTop) radius = "4px 4px 0 0";
                    else if (isBottom) radius = "0";
                    return (
                      <div
                        key={seg.key}
                        title={`${seg.key}: ${seg.count} — ${formatCurrency(seg.value)}`}
                        style={{
                          height: `${seg.height}px`,
                          background: seg.bg,
                          width: "100%",
                          border: `1px solid ${MONUMENT}`,
                          // Overlap shared edges so VIC/QLD/IP meets read as one line
                          marginTop: si > 0 ? -1 : 0,
                          position: "relative",
                          zIndex: si + 1,
                          borderRadius: radius,
                          boxSizing: "border-box",
                        }}
                      />
                    );
                  })}
                </div>
                <div
                  style={{
                    marginTop: "8px",
                    fontSize: "0.72rem",
                    fontWeight: 700,
                    color: MONUMENT,
                    letterSpacing: "0.3px",
                    textAlign: "center",
                  }}
                >
                  {(month.name || "").slice(0, 3).toUpperCase()}
                </div>
              </div>
            );
          })}
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "center",
            gap: "18px",
            marginTop: "10px",
            fontSize: "0.8rem",
            fontWeight: 600,
            color: MONUMENT,
          }}
        >
          {[
            { label: "VIC", bg: VIC_COLORS.darker },
            { label: "QLD", bg: QLD_COLORS.darker },
            { label: "IP", bg: GREEN_COLORS.darker },
          ].map((item) => (
            <div key={item.label} style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <span
                style={{
                  width: "12px",
                  height: "12px",
                  borderRadius: "2px",
                  background: item.bg,
                  display: "inline-block",
                }}
              />
              {item.label}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
