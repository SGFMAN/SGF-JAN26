import React, { useEffect, useMemo, useState } from "react";

import { STREAM_GROUP_COLORS } from "../utils/streamColors";
import {
  FALLBACK_STREAMS,
  SGF_QLD_STREAM,
  SGF_VIC_STREAM,
  fetchStreams,
  greenSalesStreams,
  projectMatchesStream,
} from "../utils/streamsCatalog";

import { UI } from "../utils/uiThemeTokens.js";
const MONUMENT = UI.textPrimary;
const WHITE = UI.cardBg;
const PAGE_TEXT = UI.pageText;
const ROW_H = 18;

function getStreamProjects(monthFilteredProjects, stream, streamsCatalog = FALLBACK_STREAMS) {
  return monthFilteredProjects
    .filter((project) => projectMatchesStream(project.stream || "", stream, streamsCatalog))
    .sort((a, b) => {
      const dateA = a.year ? a.year.toString() : "";
      const dateB = b.year ? b.year.toString() : "";
      if (dateA.includes("-") && dateB.includes("-")) {
        const dayA = parseInt(dateA.split("-")[2] || "0", 10);
        const dayB = parseInt(dateB.split("-")[2] || "0", 10);
        return dayA - dayB;
      }
      return 0;
    });
}

function formatProjectCost(project) {
  if (!project?.project_cost) return "";
  const cost = parseInt(project.project_cost.toString().replace(/[^0-9]/g, "") || 0, 10);
  return cost ? `$${cost.toLocaleString()}` : "";
}

function ProjectCell({ project, currentCellColor, hoverColor, suburb, street, projectCost, onProjectClick }) {
  const stateCode = (project?.state || "").toString().trim().toUpperCase();
  const stateSuffix = stateCode ? ` [${stateCode}]` : "";
  const interactive = Boolean(onProjectClick);

  return (
    <div
      onClick={interactive ? () => onProjectClick(project) : undefined}
      style={{
        cursor: interactive ? "pointer" : "default",
        color: MONUMENT,
        fontSize: "0.65rem",
        fontWeight: 400,
        lineHeight: `${ROW_H}px`,
        padding: "0 4px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        backgroundColor: currentCellColor,
        height: `${ROW_H}px`,
        boxSizing: "border-box",
        minWidth: 0,
        overflow: "hidden",
      }}
      onMouseEnter={
        interactive ? (e) => {
          e.currentTarget.style.background = hoverColor;
        } : undefined
      }
      onMouseLeave={
        interactive
          ? (e) => {
              e.currentTarget.style.background = currentCellColor;
            }
          : undefined
      }
    >
      <span
        style={{
          textAlign: "left",
          flex: 1,
          minWidth: 0,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
      >
        {suburb} - {street}
        {stateSuffix}
        {(project?.classification || "").trim() === "Renovation" ? (
          <span style={{ fontWeight: 700 }}> [RENOVATION]</span>
        ) : null}
      </span>
      {projectCost ? <span style={{ flexShrink: 0, textAlign: "right" }}>{projectCost}</span> : null}
    </div>
  );
}

function StreamGrid({ stream, streamProjects, gridSize, cellColorLight, cellColorExtraLight, darkerColor, hoverColor, onProjectClick }) {
  const totalCost = streamProjects.reduce((sum, project) => {
    if (project?.project_cost) {
      return sum + parseInt(project.project_cost.toString().replace(/[^0-9]/g, "") || 0, 10);
    }
    return sum;
  }, 0);
  const totalCostFormatted = `$${totalCost.toLocaleString()}`;

  const allCells = Array.from({ length: gridSize }, (_, i) => {
    if (i === 0) return "HEADING";
    if (i === gridSize - 1) return "TOTAL";
    return streamProjects[i - 1] || null;
  });

  return (
    <div
      style={{
        display: "flex",
        width: "100%",
        maxWidth: "100%",
        border: "2px solid #000000",
        boxSizing: "border-box",
        minWidth: 0,
        overflow: "hidden",
      }}
    >
      <div style={{ width: "6px", flexShrink: 0, backgroundColor: darkerColor }} />
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          minWidth: 0,
          overflow: "hidden",
        }}
      >
        {allCells.map((cell, index) => {
          const isEvenRow = (index - 1) % 2 === 0;
          const currentCellColor = isEvenRow ? cellColorLight : cellColorExtraLight;
          const isMiddle = index > 0 && index < gridSize - 1;
          const borderBottom = isMiddle || index === 0 ? "1px solid #000000" : "none";

          if (cell === "HEADING") {
            return (
              <div
                key={`heading-${stream}-${index}`}
                style={{
                  backgroundColor: darkerColor,
                  height: `${ROW_H}px`,
                  boxSizing: "border-box",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: "0 4px",
                  fontWeight: 600,
                  fontSize: "0.85rem",
                  color: WHITE,
                  minWidth: 0,
                  overflow: "hidden",
                  borderBottom,
                  flexShrink: 0,
                }}
              >
                <span
                  style={{
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {stream.toUpperCase()} SALES: {streamProjects.length}
                </span>
              </div>
            );
          }

          if (cell === "TOTAL") {
            return (
              <div
                key={`total-${stream}-${index}`}
                style={{
                  backgroundColor: darkerColor,
                  height: `${ROW_H}px`,
                  boxSizing: "border-box",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "0 4px",
                  fontWeight: 700,
                  fontSize: "0.75rem",
                  color: WHITE,
                  minWidth: 0,
                  overflow: "hidden",
                  gap: "4px",
                  flexShrink: 0,
                }}
              >
                <span>TOTAL</span>
                <span style={{ flexShrink: 0 }}>{totalCostFormatted}</span>
              </div>
            );
          }

          if (!cell) {
            return (
              <div
                key={`empty-${stream}-${index}`}
                style={{
                  backgroundColor: currentCellColor,
                  height: `${ROW_H}px`,
                  boxSizing: "border-box",
                  borderBottom,
                  flexShrink: 0,
                }}
              />
            );
          }

          const project = cell;
          return (
            <div
              key={project.id}
              style={{
                borderBottom,
                flexShrink: 0,
                minWidth: 0,
              }}
            >
              <ProjectCell
                project={project}
                currentCellColor={currentCellColor}
                hoverColor={hoverColor}
                suburb={(project.suburb || "Unknown Suburb").toUpperCase()}
                street={project.street || "No address"}
                projectCost={formatProjectCost(project)}
                onProjectClick={onProjectClick}
              />
            </div>
          );
        })}
      </div>
      <div style={{ width: "6px", flexShrink: 0, backgroundColor: darkerColor }} />
    </div>
  );
}

/** VIC / QLD lists: heading + up to 30 sale rows + total. */
const VIC_QLD_MAX_JOBS = 30;
const VIC_QLD_GRID_SIZE = 2 + VIC_QLD_MAX_JOBS;

/** Green stream grids: heading + ≥5 sale rows + total; grows when sales exceed 5. */
function greenStreamGridSize(saleCount) {
  return 2 + Math.max(5, saleCount || 0);
}

/**
 * Monthly sales list grid — same layout as the Sales page (/sales).
 * Always shows SGF - VIC / SGF - QLD (max 30 jobs) and every green stream (min 5 sale rows each).
 */
export default function SalesMonthLists({ monthFilteredProjects, pageTitle, onProjectClick }) {
  const [streamsCatalog, setStreamsCatalog] = useState(FALLBACK_STREAMS);

  useEffect(() => {
    let cancelled = false;
    fetchStreams("").then((rows) => {
      if (!cancelled) setStreamsCatalog(rows);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const greenStreams = useMemo(() => greenSalesStreams(streamsCatalog), [streamsCatalog]);

  const mid = Math.ceil(greenStreams.length / 2);
  const column3Streams = greenStreams.slice(0, mid);
  const column4Streams = greenStreams.slice(mid);

  const vicProjects = getStreamProjects(monthFilteredProjects, SGF_VIC_STREAM, streamsCatalog).slice(
    0,
    VIC_QLD_MAX_JOBS
  );
  const qldProjects = getStreamProjects(monthFilteredProjects, SGF_QLD_STREAM, streamsCatalog).slice(
    0,
    VIC_QLD_MAX_JOBS
  );

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "8px",
        width: "100%",
        maxWidth: "100%",
        minWidth: 0,
        minHeight: 0,
        flex: 1,
        overflow: "hidden",
        boxSizing: "border-box",
      }}
    >
      {pageTitle ? (
        <h2
          style={{
            margin: 0,
            fontSize: "1.6rem",
            fontWeight: 700,
            color: MONUMENT,
            letterSpacing: "0.5px",
            flexShrink: 0,
          }}
        >
          {pageTitle}
        </h2>
      ) : null}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
          gap: "8px",
          alignItems: "flex-start",
          width: "100%",
          maxWidth: "100%",
          minWidth: 0,
          minHeight: 0,
          overflow: "hidden",
          boxSizing: "border-box",
        }}
      >
        <div style={{ minWidth: 0, maxWidth: "100%", overflow: "hidden" }}>
          <StreamGrid
            stream={SGF_VIC_STREAM}
            streamProjects={vicProjects}
            gridSize={VIC_QLD_GRID_SIZE}
            cellColorLight={STREAM_GROUP_COLORS.vic.lighter}
            cellColorExtraLight={STREAM_GROUP_COLORS.vic.lighter}
            darkerColor={STREAM_GROUP_COLORS.vic.darker}
            hoverColor={STREAM_GROUP_COLORS.vic.darker}
            onProjectClick={onProjectClick}
          />
        </div>

        <div style={{ minWidth: 0, maxWidth: "100%", overflow: "hidden" }}>
          <StreamGrid
            stream={SGF_QLD_STREAM}
            streamProjects={qldProjects}
            gridSize={VIC_QLD_GRID_SIZE}
            cellColorLight={STREAM_GROUP_COLORS.qld.lighter}
            cellColorExtraLight={STREAM_GROUP_COLORS.qld.lighter}
            darkerColor={STREAM_GROUP_COLORS.qld.darker}
            hoverColor={STREAM_GROUP_COLORS.qld.darker}
            onProjectClick={onProjectClick}
          />
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "2px", minWidth: 0, maxWidth: "100%", overflow: "hidden" }}>
          {column3Streams.length === 0 ? (
            <div style={{ fontSize: "0.75rem", color: UI.textMuted, padding: "8px 4px" }}>
              No other streams
            </div>
          ) : (
            column3Streams.map((stream, index) => {
              const streamProjects = getStreamProjects(monthFilteredProjects, stream, streamsCatalog);
              return (
                <div key={stream} style={{ marginTop: index > 0 ? "10px" : 0, minWidth: 0, maxWidth: "100%" }}>
                  <StreamGrid
                    stream={stream}
                    streamProjects={streamProjects}
                    gridSize={greenStreamGridSize(streamProjects.length)}
                    cellColorLight={STREAM_GROUP_COLORS.green.lighter}
                    cellColorExtraLight={STREAM_GROUP_COLORS.green.lighter}
                    darkerColor={STREAM_GROUP_COLORS.green.darker}
                    hoverColor={STREAM_GROUP_COLORS.green.darker}
                    onProjectClick={onProjectClick}
                  />
                </div>
              );
            })
          )}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "2px", minWidth: 0, maxWidth: "100%", overflow: "hidden" }}>
          {column4Streams.map((stream, index) => {
            const streamProjects = getStreamProjects(monthFilteredProjects, stream, streamsCatalog);
            return (
              <div key={stream} style={{ marginTop: index > 0 ? "10px" : 0, minWidth: 0, maxWidth: "100%" }}>
                <StreamGrid
                  stream={stream}
                  streamProjects={streamProjects}
                  gridSize={greenStreamGridSize(streamProjects.length)}
                  cellColorLight={STREAM_GROUP_COLORS.green.lighter}
                  cellColorExtraLight={STREAM_GROUP_COLORS.green.lighter}
                  darkerColor={STREAM_GROUP_COLORS.green.darker}
                  hoverColor={STREAM_GROUP_COLORS.green.darker}
                  onProjectClick={onProjectClick}
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
