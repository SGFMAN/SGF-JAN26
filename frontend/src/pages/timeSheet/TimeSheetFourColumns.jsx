import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { PAY_PERIOD_WEEKDAY_ORDER, isTimesheetSunday } from "../../utils/timeSheetPayCycle";
import {
  applyTimesheetDayRules,
  createDefaultDayEntries,
  isLeaveTimesheetProject,
  loadUserTemplate,
  saveUserTemplate,
  WORK_HOUR_OPTIONS,
  DEFAULT_PROJECT_VALUE,
  DEFAULT_WORK_HOURS_MINUTES,
} from "../../utils/timeSheetTime";
import {
  formatConstructionProjectLabel,
  FIXED_TIMESHEET_PROJECTS,
  fixedProjectsForTimesheetDay,
  getCachedConstructionProjects,
  prefetchConstructionProjectsForTimeSheet,
} from "../../utils/timeSheetProjects";
import TimeSelect from "./TimeSelect";
import { measureTextWidth } from "../../utils/measureTextWidth.js";
import { fetchMyTimesheet, saveTimesheetDraft } from "../../utils/timeSheetExport";

import {
  TIMESHEET_GAP,
  TIMESHEET_WEEKEND_GAP,
  DISPLAY_ROWS_PER_WEEK,
  MOBILE_TIMESHEET_CONTROL_HEIGHT_PX,
} from "../../utils/timesheetLayout";
import { UI, TEXT, STREAM, outlineBorder } from "../../utils/uiThemeTokens.js";

const MAIN_AREA_BG = UI.panelBg;
const LAYOUT_GAP = TIMESHEET_GAP;
const ROW_GAP_MIN = LAYOUT_GAP;
const CONTENT_INSET_X = LAYOUT_GAP;
const DRAFT_SAVE_DELAY_MS = 400;

/** Equal gaps: padding (top/bottom/left/right) + between 6 visible rows + weekend spacer. */
function useUniformCellGap(panelRefs, deps, enabled = true) {
  const [cellGap, setCellGap] = useState(ROW_GAP_MIN);

  useLayoutEffect(() => {
    if (!enabled) return undefined;
    const measure = () => {
      const panels = panelRefs.current.filter(Boolean);
      if (!panels.length) return;

      let gap = ROW_GAP_MIN;
      for (const panel of panels) {
        const rows = panel.querySelectorAll("[data-day-row]");
        if (rows.length !== DISPLAY_ROWS_PER_WEEK) continue;

        let rowsHeight = 0;
        rows.forEach((row) => {
          rowsHeight += row.getBoundingClientRect().height;
        });

        const weekendGap = panel.querySelector("[data-weekend-gap]");
        const weekendGapHeight = weekendGap?.getBoundingClientRect().height ?? TIMESHEET_WEEKEND_GAP;

        const panelHeight = panel.getBoundingClientRect().height;
        const next = (panelHeight - rowsHeight - weekendGapHeight) / 7;
        if (next > 0) gap = Math.max(gap, next);
      }

      setCellGap(gap);
    };

    measure();
    const observers = panelRefs.current
      .filter(Boolean)
      .map((panel) => {
        const ro = new ResizeObserver(measure);
        ro.observe(panel);
        return ro;
      });

    return () => observers.forEach((ro) => ro.disconnect());
  }, [enabled, ...deps]);

  return cellGap;
}

function shortWeekday(weekday) {
  return weekday.slice(0, 3);
}

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function ordinalSuffix(day) {
  if (day >= 11 && day <= 13) return "th";
  switch (day % 10) {
    case 1:
      return "st";
    case 2:
      return "nd";
    case 3:
      return "rd";
    default:
      return "th";
  }
}

function formatDayDateLine(day, includeDate) {
  const weekday = shortWeekday(day.weekday);
  if (!includeDate || !day.date) return weekday;

  const date = day.date instanceof Date ? day.date : new Date(day.date);
  if (Number.isNaN(date.getTime())) return weekday;

  const dayNum = date.getDate();
  return `${weekday} - ${dayNum}${ordinalSuffix(dayNum)} ${SHORT_MONTHS[date.getMonth()]}`;
}

function startOfLocalDay(date) {
  const d = date instanceof Date ? new Date(date) : new Date(date);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function getDayHighlight(day, showDates, week) {
  if (!showDates || !day.date) {
    return { rowStyle: {}, dayTextColor: TEXT.dark };
  }

  const dayMs = startOfLocalDay(day.date);
  const todayMs = startOfLocalDay(new Date());

  if (dayMs === todayMs) {
    return {
      rowStyle: { backgroundColor: STREAM.streamGreenLight, borderRadius: "4px" },
      dayTextColor: TEXT.dark,
    };
  }

  if (dayMs < todayMs) {
    return {
      rowStyle: {
        backgroundColor: week === 2 ? STREAM.qldRedLight : STREAM.vicBlueLight,
        borderRadius: "4px",
      },
      dayTextColor: TEXT.dark,
    };
  }

  return { rowStyle: {}, dayTextColor: TEXT.dark };
}

function buildWeekDisplayItems(weekDays, weekStartIndex) {
  const items = [];
  let lastWeekday = null;

  for (let i = 0; i < weekDays.length; i++) {
    const day = weekDays[i];
    if (isTimesheetSunday(day)) continue;

    if (day.weekday === "Monday" && lastWeekday === "Saturday") {
      items.push({ type: "weekendGap", key: `weekend-gap-${weekStartIndex + i}` });
    }

    items.push({
      type: "day",
      day,
      index: weekStartIndex + i,
      key: day.iso ?? day.key ?? `day-${weekStartIndex + i}`,
    });
    lastWeekday = day.weekday ?? day.expectedWeekday;
  }

  return items;
}

export default function TimeSheetFourColumns({
  users,
  selectedUserId,
  onUserChange,
  loadingUsers,
  showDates = false,
  periodDays = [],
  persistTemplate = false,
  cycleKey = "",
  hideUserSelect = false,
  autoSize = false,
  fitToWidth = false,
  resetSignal = 0,
  exportDayEntriesRef = null,
}) {
  const [dayEntries, setDayEntries] = useState(createDefaultDayEntries);
  const [constructionProjects, setConstructionProjects] = useState(
    () => getCachedConstructionProjects() ?? []
  );
  const [loadingProjects, setLoadingProjects] = useState(
    () => getCachedConstructionProjects() == null
  );
  const week1PanelRef = useRef(null);
  const week2PanelRef = useRef(null);
  const weekPanelRefs = useRef([]);
  const skipAutoSaveRef = useRef(false);
  const readyToSaveRef = useRef(false);
  const userEditedRef = useRef(false);
  const pendingSaveRef = useRef(false);
  const latestEntriesRef = useRef(dayEntries);
  const periodDaysRef = useRef(periodDays);
  const saveMetaRef = useRef({ selectedUserId, cycleKey, showDates, persistTemplate });

  latestEntriesRef.current = dayEntries;
  periodDaysRef.current = periodDays;
  saveMetaRef.current = { selectedUserId, cycleKey, showDates, persistTemplate };

  useEffect(() => {
    return () => {
      if (!pendingSaveRef.current) return;
      const meta = saveMetaRef.current;
      if (meta.persistTemplate || !meta.showDates || !meta.cycleKey || !meta.selectedUserId) return;
      pendingSaveRef.current = false;
      const entries = latestEntriesRef.current;
      void saveTimesheetDraft({
        cycleKey: meta.cycleKey,
        periodDays: periodDaysRef.current,
        dayEntries: entries,
      }).catch((error) => {
        if (error?.cycleClosed) {
          window.dispatchEvent(new CustomEvent("sgf-timesheet-cycle-changed"));
          return;
        }
        console.error("Time sheet save:", error);
      });
    };
  }, []);

  const hasUser = Boolean(selectedUserId);

  const days = showDates
    ? periodDays
    : PAY_PERIOD_WEEKDAY_ORDER.map((weekday, index) => ({ key: `template-${index}`, weekday }));

  weekPanelRefs.current = [week1PanelRef.current, week2PanelRef.current];
  const cellGap = useUniformCellGap(
    weekPanelRefs,
    [dayEntries, showDates, days.length],
    !autoSize
  );

  const userSelectPlaceholder = loadingUsers
    ? "Loading..."
    : users.length === 0
      ? "No users"
      : "Select a user";

  const longestUserLabel = useMemo(() => {
    const labels = [userSelectPlaceholder, ...users.map((u) => u.name || "")];
    return labels.reduce((longest, label) => (label.length > longest.length ? label : longest), "");
  }, [users, userSelectPlaceholder]);

  const userSelectWidth = useMemo(
    () => Math.ceil(measureTextWidth(longestUserLabel, { sizeRem: 0.95, weight: 400 }) + 44),
    [longestUserLabel]
  );

  const longestProjectLabel = useMemo(() => {
    const labels = [
      ...FIXED_TIMESHEET_PROJECTS.map((project) => project.label),
      ...constructionProjects.map((project) => formatConstructionProjectLabel(project)),
    ];
    return labels.reduce(
      (longest, label) => (label.length > longest.length ? label : longest),
      ""
    );
  }, [constructionProjects]);

  const projectColumnWidth = useMemo(
    () => Math.ceil(measureTextWidth(longestProjectLabel, { sizeRem: 0.95, weight: 600 }) + 36),
    [longestProjectLabel]
  );

  const longestHourLabel = useMemo(() => {
    const labels = WORK_HOUR_OPTIONS.map((option) => option.label);
    return labels.reduce(
      (longest, label) => (label.length > longest.length ? label : longest),
      labels[0] ?? ""
    );
  }, []);

  const timeColumnWidth = useMemo(
    () => Math.ceil(measureTextWidth(longestHourLabel, { sizeRem: 0.95, weight: 600 }) + 36),
    [longestHourLabel]
  );

  const longestDayLabel = useMemo(() => {
    if (!showDates) {
      return PAY_PERIOD_WEEKDAY_ORDER.reduce((longest, weekday) => {
        const label = shortWeekday(weekday);
        return label.length > longest.length ? label : longest;
      }, "");
    }
    return days.reduce((longest, day) => {
      const label = formatDayDateLine(day, true);
      return label.length > longest.length ? label : longest;
    }, "");
  }, [days, showDates]);

  const dayColumnWidth = useMemo(
    () => Math.ceil(measureTextWidth(longestDayLabel, { sizeRem: 0.82, weight: 600 }) + 8),
    [longestDayLabel]
  );

  const rowColumns = fitToWidth
    ? "minmax(0, 1.05fr) minmax(4.5rem, 0.7fr) minmax(0, 1.35fr)"
    : `${dayColumnWidth}px ${timeColumnWidth}px ${projectColumnWidth}px`;
  const rowColumnGap = fitToWidth ? "6px" : "12px";
  const selectFontSize = fitToWidth ? "0.88rem" : "0.95rem";
  const dayFontSize = fitToWidth ? "0.8rem" : "0.82rem";
  const weekInternalGap = fitToWidth ? 4 : autoSize ? ROW_GAP_MIN : cellGap;
  const weekendGapHeight = fitToWidth ? 4 : TIMESHEET_WEEKEND_GAP;
  const controlHeight = fitToWidth ? MOBILE_TIMESHEET_CONTROL_HEIGHT_PX : null;

  useEffect(() => {
    let cancelled = false;
    readyToSaveRef.current = false;
    userEditedRef.current = false;
    pendingSaveRef.current = false;

    if (!selectedUserId) {
      setDayEntries(createDefaultDayEntries());
      return undefined;
    }

    if (persistTemplate || !(showDates && cycleKey)) {
      const loaded = persistTemplate
        ? loadUserTemplate(selectedUserId) ?? createDefaultDayEntries()
        : createDefaultDayEntries();
      const normalized = applyTimesheetDayRules(loaded);
      skipAutoSaveRef.current = normalized === loaded;
      setDayEntries(normalized);
      readyToSaveRef.current = Boolean(persistTemplate);
      return undefined;
    }

    setDayEntries(createDefaultDayEntries());

    (async () => {
      try {
        const remote = await fetchMyTimesheet(cycleKey);
        if (cancelled) return;
        if (userEditedRef.current) {
          readyToSaveRef.current = true;
          const edited = applyTimesheetDayRules(latestEntriesRef.current);
          latestEntriesRef.current = edited;
          setDayEntries(edited);
          await saveTimesheetDraft({
            cycleKey,
            periodDays: periodDaysRef.current,
            dayEntries: edited,
          });
          return;
        }
        if (remote?.dayEntries) {
          const normalized = applyTimesheetDayRules(remote.dayEntries);
          skipAutoSaveRef.current = normalized === remote.dayEntries;
          setDayEntries(normalized);
        } else if (remote) {
          skipAutoSaveRef.current = true;
          setDayEntries(createDefaultDayEntries());
        }
      } catch (error) {
        if (error?.cycleClosed) {
          window.dispatchEvent(new CustomEvent("sgf-timesheet-cycle-changed"));
        } else {
          console.error("Time sheet load:", error);
        }
      } finally {
        if (!cancelled) readyToSaveRef.current = true;
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [selectedUserId, persistTemplate, showDates, cycleKey]);

  useEffect(() => {
    if (!resetSignal) return;
    userEditedRef.current = true;
    setDayEntries(createDefaultDayEntries());
  }, [resetSignal]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (!getCachedConstructionProjects()) setLoadingProjects(true);
        const projects = await prefetchConstructionProjectsForTimeSheet();
        if (!cancelled) setConstructionProjects(projects);
      } catch (e) {
        console.error("TimeSheet projects fetch:", e);
        if (!cancelled) setConstructionProjects([]);
      } finally {
        if (!cancelled) setLoadingProjects(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedUserId || !readyToSaveRef.current) return undefined;
    if (skipAutoSaveRef.current) {
      skipAutoSaveRef.current = false;
      return undefined;
    }
    if (persistTemplate) {
      saveUserTemplate(selectedUserId, dayEntries);
      return undefined;
    }
    if (!(showDates && cycleKey)) return undefined;

    userEditedRef.current = true;
    pendingSaveRef.current = true;
    const handle = setTimeout(() => {
      pendingSaveRef.current = false;
      void saveTimesheetDraft({
        cycleKey,
        periodDays: periodDaysRef.current,
        dayEntries,
      }).catch((error) => {
        if (error?.cycleClosed) {
          window.dispatchEvent(new CustomEvent("sgf-timesheet-cycle-changed"));
          return;
        }
        console.error("Time sheet save:", error);
      });
    }, DRAFT_SAVE_DELAY_MS);

    return () => clearTimeout(handle);
  }, [dayEntries, persistTemplate, showDates, cycleKey, selectedUserId]);

  useEffect(() => {
    if (exportDayEntriesRef) {
      exportDayEntriesRef.current = dayEntries;
    }
  }, [dayEntries, exportDayEntriesRef]);

  function updateDayEntry(index, updater) {
    if (!hasUser) return;
    userEditedRef.current = true;
    setDayEntries((prev) =>
      applyTimesheetDayRules(
        prev.map((entry, i) => (i === index ? { ...entry, ...updater(entry) } : entry))
      )
    );
  }

  const projectSelectStyle = {
    width: "100%",
    height: controlHeight != null ? `${controlHeight}px` : undefined,
    fontSize: selectFontSize,
    fontWeight: 600,
    padding: fitToWidth ? "0 4px" : "5px 6px",
    borderRadius: "4px",
    border: outlineBorder,
    color: TEXT.dark,
    background: UI.cardBg,
    boxSizing: "border-box",
    cursor: hasUser ? "pointer" : "not-allowed",
    opacity: hasUser ? 1 : 0.65,
    minWidth: 0,
  };

  const headerCell = {
    fontSize: fitToWidth ? "0.72rem" : "0.72rem",
    fontWeight: 600,
    color: TEXT.dark,
    textAlign: "center",
  };

  const uniformGapStyle = {
    gap: autoSize ? ROW_GAP_MIN : cellGap,
    paddingLeft: autoSize ? CONTENT_INSET_X : cellGap,
    paddingRight: autoSize ? CONTENT_INSET_X : cellGap,
    paddingBottom: autoSize ? CONTENT_INSET_X : cellGap,
    paddingTop: autoSize ? CONTENT_INSET_X : cellGap,
    boxSizing: "border-box",
    overflow: "visible",
  };

  function weekHeadingStyle(week) {
    return {
      color: TEXT.light,
      background: week === 2 ? STREAM.qldRed : STREAM.vicBlue,
      margin: "0 auto",
      maxWidth: "100%",
      fontSize: fitToWidth ? "0.78rem" : "0.82rem",
      fontWeight: 600,
      textAlign: "center",
      padding: fitToWidth ? "2px 6px" : "3px 8px",
      lineHeight: 1.15,
      borderRadius: fitToWidth ? "6px" : "8px",
      boxSizing: "border-box",
      cursor: "default",
      userSelect: "none",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
    };
  }

  function renderDayRow(day, index, week) {
    const entry = dayEntries[index] ?? createDefaultDayEntries()[0];
    const { rowStyle, dayTextColor } = getDayHighlight(day, showDates, week);
    const saturday = (day.weekday || day.expectedWeekday) === "Saturday";
    const fixedProjects = fixedProjectsForTimesheetDay(saturday);
    const hoursLocked = !saturday && isLeaveTimesheetProject(entry.projectId);
    return (
      <div
        key={day.iso ?? day.key}
        data-day-row
        style={{
          display: "grid",
          gridTemplateColumns: rowColumns,
          columnGap: rowColumnGap,
          alignItems: "center",
          padding: fitToWidth ? "4px 2px" : "4px 6px",
          minHeight: controlHeight != null ? `${controlHeight + 8}px` : undefined,
          flex: "0 0 auto",
          boxSizing: "border-box",
          width: fitToWidth ? "100%" : "max-content",
          minWidth: fitToWidth ? 0 : "100%",
          overflow: fitToWidth ? "hidden" : "visible",
          ...rowStyle,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            whiteSpace: fitToWidth ? "normal" : "nowrap",
            minWidth: 0,
            minHeight: controlHeight != null ? `${controlHeight}px` : undefined,
          }}
        >
          <span
            style={{
              fontWeight: 600,
              fontSize: dayFontSize,
              color: dayTextColor,
              lineHeight: 1.2,
              overflow: fitToWidth ? "hidden" : undefined,
              textOverflow: fitToWidth ? "ellipsis" : undefined,
            }}
          >
            {formatDayDateLine(day, showDates)}
          </span>
        </div>

        <TimeSelect
          disabled={!hasUser || hoursLocked}
          value={hoursLocked ? DEFAULT_WORK_HOURS_MINUTES : entry.workMinutes}
          options={WORK_HOUR_OPTIONS}
          onChange={(minutes) =>
            updateDayEntry(index, () => ({
              workMinutes: minutes,
            }))
          }
          style={
            fitToWidth
              ? {
                  fontSize: selectFontSize,
                  height: `${controlHeight}px`,
                  padding: "0 2px",
                }
              : undefined
          }
        />

        <select
          value={entry.projectId || DEFAULT_PROJECT_VALUE}
          disabled={!hasUser || loadingProjects}
          onChange={(e) =>
            updateDayEntry(index, (current) => {
              const projectId = e.target.value;
              if (isLeaveTimesheetProject(projectId)) {
                return {
                  projectId,
                  workMinutes: DEFAULT_WORK_HOURS_MINUTES,
                  overtimeMinutes: 0,
                };
              }
              return { ...current, projectId };
            })
          }
          style={{
            ...projectSelectStyle,
            cursor: !hasUser || loadingProjects ? "not-allowed" : "pointer",
            opacity: !hasUser || loadingProjects ? 0.65 : 1,
          }}
        >
          {fixedProjects.map((project) => (
            <option key={project.value} value={project.value}>
              {project.label}
            </option>
          ))}
          {constructionProjects.map((project) => (
            <option key={project.id} value={String(project.id)}>
              {formatConstructionProjectLabel(project)}
            </option>
          ))}
        </select>
      </div>
    );
  }

  function renderColumnHeaderRow() {
    return (
      <div style={{ paddingBottom: fitToWidth ? 0 : "4px" }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: rowColumns,
            columnGap: rowColumnGap,
            width: fitToWidth ? "100%" : "max-content",
            maxWidth: "100%",
          }}
        >
          <div style={{ ...headerCell, textAlign: "left" }}>Day</div>
          <div style={headerCell}>Hours</div>
          <div style={headerCell}>Project</div>
        </div>
      </div>
    );
  }

  const weekPanelStyle = {
    background: MAIN_AREA_BG,
    borderRadius: fitToWidth ? "10px" : "12px",
    padding: fitToWidth ? 6 : LAYOUT_GAP,
    boxShadow: "0 2px 8px rgba(0,0,0,0.06)",
    border: outlineBorder,
    boxSizing: "border-box",
    overflow: fitToWidth ? "hidden" : "visible",
  };

  function renderWeekSection(title, week, weekDays, weekStartIndex, panelRef) {
    return (
      <div
        ref={panelRef}
        style={{
          ...weekPanelStyle,
          display: "flex",
          flexDirection: "column",
          gap: weekInternalGap,
          ...(autoSize
            ? { flex: "0 0 auto", width: "100%" }
            : { flex: "1 1 0", minHeight: 0, ...uniformGapStyle }),
        }}
      >
        <div style={weekHeadingStyle(week)} aria-hidden="true">
          {title}
        </div>
        {renderColumnHeaderRow()}
        <div style={{ width: fitToWidth ? "100%" : "max-content", minWidth: fitToWidth ? 0 : "100%" }}>
          {buildWeekDisplayItems(weekDays, weekStartIndex).map((item) => {
            if (item.type === "weekendGap") {
              return (
                <div
                  key={item.key}
                  data-weekend-gap
                  aria-hidden="true"
                  style={{ height: weekendGapHeight, flexShrink: 0 }}
                />
              );
            }
            return renderDayRow(item.day, item.index, week);
          })}
        </div>
      </div>
    );
  }

  const week1Days = days.slice(0, 7);
  const week2Days = days.slice(7, 14);

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: fitToWidth ? "6px" : "24px",
        ...(autoSize ? {} : { height: "100%", minHeight: 0 }),
        width: fitToWidth ? "100%" : autoSize ? "max-content" : "100%",
        maxWidth: fitToWidth ? "100%" : undefined,
        boxSizing: "border-box",
        position: "relative",
      }}
    >
      {!hideUserSelect && (
        <div
          style={{
            display: "inline-flex",
            gap: "12px",
            alignItems: "flex-end",
            flexShrink: 0,
            alignSelf: "flex-start",
          }}
        >
          <div>
            <h2 style={{ fontSize: "1.05rem", marginTop: 0, marginBottom: "12px", fontWeight: 600, color: TEXT.dark }}>User</h2>
            <select
              value={selectedUserId}
              onChange={onUserChange}
              disabled={loadingUsers}
              style={{
                width: `${userSelectWidth}px`,
                minWidth: "120px",
                padding: "10px 12px",
                borderRadius: "8px",
                border: "none",
                fontSize: "0.95rem",
                color: TEXT.dark,
                background: UI.cardBg,
                boxSizing: "border-box",
                cursor: "pointer",
                display: "block",
              }}
            >
              <option value="">{userSelectPlaceholder}</option>
              {users.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: fitToWidth ? 6 : LAYOUT_GAP,
          ...(autoSize
            ? { flex: "0 0 auto", width: "100%" }
            : { flex: "1 1 0", minWidth: 0, minHeight: 0, width: "100%", height: "100%" }),
          boxSizing: "border-box",
        }}
      >
        {renderWeekSection("Week 1", 1, week1Days, 0, week1PanelRef)}
        {renderWeekSection("Week 2", 2, week2Days, 7, week2PanelRef)}
      </div>
    </div>
  );
}
