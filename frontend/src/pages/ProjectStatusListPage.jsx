import React, { useState, useEffect, Fragment, useMemo } from "react";
import { isExcludedFromProjectLists, isCancelledStatus } from "../utils/projectStatus";
import { Link, useLocation } from "react-router-dom";
import MainSidebarMenu from "../components/MainSidebarMenu";
import SalesPageLayout from "../components/SalesPageLayout";
import ProjectListToolbar from "../components/ProjectListToolbar";
import { getStateFilter } from "../utils/stateFilter";
import { useProjectListSearch } from "../utils/projectListSearch";
import {
  applyProjectListFilters,
  buildProjectListHeadingCount,
  getAvailableFieldValues,
} from "../utils/projectListFilters";
import ProjectRectangleCard from "../components/ProjectRectangleCard";
import ProjectListGroupHeader from "../components/ProjectListGroupHeader";
import { getProjectListGroupKey } from "../utils/projectListGrouping";
import useAppLogo from "../hooks/useAppLogo.js";
import { UI } from "../utils/uiThemeTokens.js";
import { fetchProjectsList, getCachedProjectsList } from "../utils/projectsListCache";

const MONUMENT = UI.textPrimary;
const SECTION_GREY = UI.panelBg;
const LIGHT_MONUMENT = UI.pageBg;
const PAGE_TEXT = UI.pageText;

/**
 * Shared project list page for a single status (Pre-Engagement, Permit, etc.).
 * Mirrors InConstruction layout; status matching is supplied by the caller.
 */
export default function ProjectStatusListPage({
  title,
  pathname,
  matchStatus,
  emptyLabel,
  getCardNote,
  /** When true, sales statuses (Enquiry / Quote / Hotlist / On Ice) are not stripped by the default exclude filter. */
  allowExcludedStatuses = false,
  /** "sales" shows Enquiry/Quotes/Hot List/Sales sidebar; default is Design menu. */
  sidebarVariant = "design",
}) {
  const logo = useAppLogo();
  const location = useLocation();
  const cachedProjects = getCachedProjectsList("card");
  const [projects, setProjects] = useState(() => cachedProjects || []);
  const [loading, setLoading] = useState(() => !cachedProjects);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useProjectListSearch();
  const [selectedField, setSelectedField] = useState("");
  const [selectedValue, setSelectedValue] = useState("");
  const [stateFilter, setStateFilter] = useState(getStateFilter());
  const [sortMode, setSortMode] = useState("suburb");

  useEffect(() => {
    fetchProjects();
  }, []);

  useEffect(() => {
    let isMounted = true;

    const handleFocus = () => {
      if (isMounted && location.pathname === pathname) {
        fetchProjects({ soft: true });
      }
    };

    const handleVisibilityChange = () => {
      if (isMounted && !document.hidden && location.pathname === pathname) {
        fetchProjects({ soft: true });
      }
    };

    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      isMounted = false;
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [location.pathname, pathname]);

  useEffect(() => {
    setSelectedValue("");
  }, [selectedField]);

  async function fetchProjects(options = {}) {
    try {
      if (!options.soft && !getCachedProjectsList("card")) setLoading(true);
      setError(null);
      const data = await fetchProjectsList({ view: "card", force: Boolean(options.force) });
      setProjects(data);
    } catch (err) {
      setError(err.message);
      console.error("Error fetching projects:", err);
    } finally {
      setLoading(false);
    }
  }

  const scopeFilter = (project) => {
    if (isCancelledStatus(project.status)) return false;
    if (!allowExcludedStatuses && isExcludedFromProjectLists(project.status)) return false;
    return matchStatus(project.status);
  };

  const scopeProjects = useMemo(() => projects.filter(scopeFilter), [projects]);

  const availableValues = useMemo(
    () => getAvailableFieldValues(projects, selectedField, scopeFilter),
    [projects, selectedField]
  );

  const filteredProjects = useMemo(
    () =>
      applyProjectListFilters(projects, {
        scopeFilter,
        stateFilter,
        selectedField,
        selectedValue,
        searchQuery,
        sortMode,
      }),
    [projects, stateFilter, selectedField, selectedValue, searchQuery, sortMode]
  );

  const headingCount = buildProjectListHeadingCount({
    totalCount: scopeProjects.length,
    filteredCount: filteredProjects.length,
    searchQuery,
    selectedField,
    selectedValue,
    stateFilter,
  });

  const hasScopedProjects = scopeProjects.length > 0;
  const pageTitle = `${title}${headingCount ? ` ${headingCount}` : ""}`;

  const listBody = (
    <>
      <ProjectListToolbar
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        selectedField={selectedField}
        setSelectedField={setSelectedField}
        selectedValue={selectedValue}
        setSelectedValue={setSelectedValue}
        stateFilter={stateFilter}
        setStateFilter={setStateFilter}
        sortMode={sortMode}
        setSortMode={setSortMode}
        availableValues={availableValues}
        onClearFilters={() => {
          setSelectedField("");
          setSelectedValue("");
          setSearchQuery("");
        }}
      />

      <div className="project-list-scroll">
        {loading && <p style={{ color: UI.textMuted }}>Loading projects...</p>}
        {error && <p style={{ color: "#cc3333" }}>Error: {error}</p>}
        {!loading && !error && filteredProjects.length === 0 && (
          <p style={{ color: UI.textMuted }}>
            {selectedField && selectedValue
              ? "No projects match the selected filter."
              : searchQuery.trim()
                ? "No projects match your search."
                : hasScopedProjects
                  ? "No projects match your filters."
                  : emptyLabel || `No ${title.toLowerCase()} projects found.`}
          </p>
        )}
        {!loading && !error && filteredProjects.length > 0 && (
          <div
            className="projects-grid"
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "20px",
              alignItems: "flex-start",
            }}
          >
            {filteredProjects.map((project, index) => {
              const prevProject = index > 0 ? filteredProjects[index - 1] : null;
              const groupKey = getProjectListGroupKey(project, sortMode);
              const prevGroupKey = getProjectListGroupKey(prevProject, sortMode);
              const showGroupHeader = groupKey && groupKey !== prevGroupKey;

              return (
                <Fragment key={project.id}>
                  {showGroupHeader && (
                    <ProjectListGroupHeader label={groupKey} isFirst={index === 0} />
                  )}
                  <ProjectRectangleCard project={project} note={getCardNote?.(project) || ""} />
                </Fragment>
              );
            })}
          </div>
        )}
      </div>
    </>
  );

  if (sidebarVariant === "sales") {
    return <SalesPageLayout title={pageTitle}>{listBody}</SalesPageLayout>;
  }

  return (
    <div
      className="page-container project-list-page"
      style={{
        position: "fixed",
        inset: 0,
        background: LIGHT_MONUMENT,
        minHeight: "100vh",
        width: "100vw",
      }}
    >
      <div
        style={{
          margin: "32px auto 14px auto",
          width: "calc(100vw - 64px)",
          maxWidth: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "0 32px",
          boxSizing: "border-box",
          position: "relative",
        }}
      >
        <Link
          to="/projects"
          style={{
            position: "absolute",
            left: "40px",
            top: "50%",
            transform: "translateY(calc(-50% + 12px))",
            cursor: "pointer",
            lineHeight: 0,
          }}
        >
          <img src={logo} alt="SGF Logo" style={{ width: "120px", height: "auto", display: "block" }} />
        </Link>
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            transform: "translateY(12px)",
            minHeight: "56px",
          }}
        >
          <h1
            style={{
              margin: "14px 0 0 0",
              fontSize: "2.4rem",
              fontWeight: 700,
              color: PAGE_TEXT,
              letterSpacing: "1px",
            }}
          >
            {pageTitle}
          </h1>
        </div>
      </div>

      <div
        className="sections-container"
        style={{
          display: "flex",
          width: "calc(100vw - 64px)",
          maxWidth: "100%",
          marginLeft: "auto",
          marginRight: "auto",
          gap: "32px",
        }}
      >
        <div
          className="sidebar-menu"
          style={{
            background: SECTION_GREY,
            borderRadius: "16px",
            width: "200px",
            minWidth: "200px",
            boxShadow: "0 4px 24px rgba(0,0,0,0.13)",
            padding: "32px 12px",
            boxSizing: "border-box",
            flexShrink: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "stretch",
            gap: "18px",
            color: MONUMENT,
          }}
        >
          <MainSidebarMenu activePath={location.pathname} stateFilter={stateFilter} />
        </div>

        <div
          className="content-section"
          style={{
            background: SECTION_GREY,
            borderRadius: "18px",
            flex: 1,
            minWidth: 0,
            minHeight: 0,
            boxShadow: "0 4px 24px rgba(0,0,0,0.10)",
            padding: "24px 32px",
            boxSizing: "border-box",
            color: MONUMENT,
            display: "flex",
            flexDirection: "column",
          }}
        >
          {listBody}
        </div>
      </div>
    </div>
  );
}
