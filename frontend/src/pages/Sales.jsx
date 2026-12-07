import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import SalesMonthLists from "../components/SalesMonthLists";
import SalesWorkspaceLayout from "../components/SalesWorkspaceLayout";
import { projectPath } from "../utils/projectUrl";
import { SALES_MONTHS, filterProjectsForSalesMonth } from "../utils/salesMonths";
import { isExcludedFromProjectLists } from "../utils/projectStatus";
import { UI, MENU } from "../utils/uiThemeTokens.js";

const MONUMENT = UI.textPrimary;
const WHITE = UI.cardBg;
const API_URL = "";

export default function Sales() {
  const navigate = useNavigate();
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedMonth, setSelectedMonth] = useState(() => SALES_MONTHS[new Date().getMonth()]);
  const [selectedYear, setSelectedYear] = useState(() => new Date().getFullYear().toString());

  useEffect(() => {
    fetchProjects();
  }, []);

  async function fetchProjects() {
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
      console.error("Error fetching projects:", err);
    } finally {
      setLoading(false);
    }
  }

  function handleProjectClick(project) {
    if (project?.access_token) {
      navigate(projectPath(project));
    }
  }

  const selectedMonthIndex = SALES_MONTHS.indexOf(selectedMonth);

  const availableYears = React.useMemo(() => {
    const years = new Set();
    projects.forEach((project) => {
      if (project.year) {
        const projectYear = project.year.toString().trim();
        if (projectYear.includes("-")) {
          const parts = projectYear.split("-");
          if (parts.length >= 1) {
            const year = parts[0].trim();
            if (/^\d{4}$/.test(year)) years.add(year);
          }
        } else if (projectYear.includes("/")) {
          const parts = projectYear.split("/");
          if (parts.length === 3) {
            const year = parts[2].trim();
            if (/^\d{4}$/.test(year)) years.add(year);
          }
        } else if (/^\d{4}$/.test(projectYear)) {
          years.add(projectYear);
        }
      }
    });
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [projects]);

  const monthFilteredProjects = React.useMemo(() => {
    if (selectedMonthIndex < 0) return [];
    return filterProjectsForSalesMonth(projects, selectedYear, selectedMonthIndex).filter((project) => {
      if (isExcludedFromProjectLists(project.status)) return false;
      if ((project.classification || "").trim() === "Home Office / Studio") return false;
      return true;
    });
  }, [projects, selectedYear, selectedMonthIndex]);

  return (
    <SalesWorkspaceLayout
      title={`Sales - ${selectedMonth}`}
      contentOverflow="hidden"
      headerExtra={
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
          {availableYears.map((year) => (
            <option key={year} value={year}>
              {year}
            </option>
          ))}
        </select>
      }
      toolbar={
        <div style={{ display: "flex", width: "100%", gap: "6px" }}>
          {SALES_MONTHS.map((month) => (
            <button
              key={month}
              type="button"
              onClick={() => setSelectedMonth(month)}
              style={{
                flex: "1 1 0",
                minWidth: 0,
                background: selectedMonth === month ? MENU.greenActive : MENU.green,
                color: selectedMonth === month ? MENU.activeText : UI.textSecondary,
                border: `1px solid ${UI.outline}`,
                borderRadius: "8px",
                padding: "6px 4px",
                fontSize: "0.85rem",
                fontWeight: 500,
                cursor: "pointer",
                textAlign: "center",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {month}
            </button>
          ))}
        </div>
      }
    >
      {loading && <p style={{ color: UI.textMuted }}>Loading projects...</p>}
      {error && <p style={{ color: "#cc3333" }}>Error: {error}</p>}
      {!loading && !error && (
        <SalesMonthLists
          monthFilteredProjects={monthFilteredProjects}
          onProjectClick={handleProjectClick}
        />
      )}
    </SalesWorkspaceLayout>
  );
}
