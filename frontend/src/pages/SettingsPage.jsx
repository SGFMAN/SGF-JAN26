import React, { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import Users from "./Users";
import Permissions from "./Permissions";
import FileSettings from "./FileSettings";
import EmailTemplate from "./EmailTemplate";
import EmailSettings from "./EmailSettings";
import ColourSettings from "./ColourSettings";
import StreamSettings from "./StreamSettings";
import StreamsSettings from "./StreamsSettings";
import MapsSettings from "./MapsSettings";
import UISettings from "./UISettings";
import PaymentsSettings from "./PaymentsSettings";
import PlanningSettings from "./PlanningSettings";
import RemindersSettings from "./RemindersSettings";
import ManagerSettings from "./ManagerSettings";
import TimesheetSettings from "./TimesheetSettings";
import SiteVisitSettings from "./SiteVisitSettings";
import useAppLogo from "../hooks/useAppLogo.js";
import { useToolsAccess } from "../hooks/useToolsAccess.js";
import { TOOLS_PAGE_PATH } from "../constants/toolsMenu.js";

import { UI } from "../utils/uiThemeTokens.js";
const MONUMENT = UI.textPrimary;
const SECTION_GREY = UI.panelBg;
const LIGHT_MONUMENT = UI.pageBg;
const WHITE = UI.cardBg;
const PAGE_TEXT = UI.pageText;

// Sidebar menu entries (alphabetical by label)
const menuOptions = [
  { key: "colourSettings", label: "Colour Settings" },
  { key: "streamSettings", label: "Email Settings" },
  { key: "emailTemplates", label: "Email Templates" },
  { key: "file", label: "File Settings" },
  { key: "maps", label: "Maps" },
  { key: "managers", label: "Managers" },
  { key: "payments", label: "Payments" },
  { key: "planning", label: "Planning" },
  { key: "reminders", label: "Reminders" },
  { key: "siteVisits", label: "Site Visits" },
  { key: "emailSettings", label: "SMTP Settings" },
  { key: "streams", label: "Streams" },
  { key: "timesheet", label: "Timesheet" },
  { key: "tools", label: "Tools", to: TOOLS_PAGE_PATH },
  { key: "ui", label: "UI" },
  { key: "users", label: "Users" },
  { key: "permissions", label: "Permissions" },
];

export default function SettingsPage() {
  const logo = useAppLogo();
  const location = useLocation();
  const { showToolsMenu } = useToolsAccess();
  const [selected, setSelected] = useState(menuOptions[0].key);
  const visibleOptions = menuOptions.filter((option) => option.key !== "tools" || showToolsMenu);

  useEffect(() => {
    const section = location.state?.section;
    if (!section) return;
    const options = menuOptions.filter((option) => option.key !== "tools" || showToolsMenu);
    if (options.some((option) => option.key === section)) {
      setSelected(section);
    }
  }, [location.state?.section, showToolsMenu]);

  function renderContent() {
    switch (selected) {
      case "file":
        return <FileSettings />;
      case "emailTemplates":
        return (
          <div
            style={{
              width: "100%",
              height: "100%",
              minWidth: 0,
              minHeight: 0,
              alignSelf: "stretch",
              display: "flex",
              flexDirection: "column",
            }}
          >
            <EmailTemplate />
          </div>
        );
      case "emailSettings":
        return <EmailSettings />;
      case "users":
        return <Users />;
      case "permissions":
        return <Permissions />;
      case "colourSettings":
        return <ColourSettings />;
      case "maps":
        return <MapsSettings />;
      case "managers":
        return <ManagerSettings />;
      case "payments":
        return <PaymentsSettings />;
      case "planning":
        return <PlanningSettings />;
      case "reminders":
        return <RemindersSettings />;
      case "siteVisits":
        return <SiteVisitSettings />;
      case "timesheet":
        return <TimesheetSettings />;
      case "streams":
        return <StreamsSettings />;
      case "streamSettings":
        return (
          <div
            style={{
              width: "100%",
              height: "100%",
              minWidth: 0,
              minHeight: 0,
              alignSelf: "stretch",
              display: "flex",
              flexDirection: "column",
            }}
          >
            <StreamSettings />
          </div>
        );
      case "ui":
        return <UISettings />;
      default:
        return (
          <div>
            <div style={{ fontWeight: 600, fontSize: "1.28rem", textAlign: "center" }}>Settings</div>
            <div>(Select a menu option)</div>
          </div>
        );
    }
  }

  const stretchMainContent =
    selected === "streamSettings" ||
    selected === "maps" ||
    selected === "managers" ||
    selected === "permissions" ||
    selected === "streams" ||
    selected === "emailTemplates" ||
    selected === "emailSettings" ||
    selected === "file" ||
    selected === "users" ||
    selected === "colourSettings" ||
    selected === "payments" ||
    selected === "planning" ||
    selected === "reminders" ||
    selected === "siteVisits" ||
    selected === "timesheet" ||
    selected === "ui";

  return (
    <div
      className="page-container"
      style={{
        position: "fixed",
        inset: 0,
        background: LIGHT_MONUMENT,
        minHeight: "100vh",
        width: "100vw",
        overflowY: "auto",
      }}
    >
      {/* Section 1: Heading */}
      <div
        style={{
          margin: "32px auto 24px auto",
          width: "calc(100vw - 64px)",
          maxWidth: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          position: "relative",
          padding: "0 32px",
          boxSizing: "border-box",
        }}
      >
        <Link to="/menu" style={{ position: "absolute", left: "40px", cursor: "pointer" }}>
          <img
            src={logo}
            alt="SGF Logo"
            style={{
              width: "120px",
              height: "auto",
            }}
          />
        </Link>
        <div style={{ display: "flex", alignItems: "center" }}>
          <h1
            style={{
              margin: 0,
              fontSize: "2.4rem",
              fontWeight: 700,
              color: PAGE_TEXT,
              letterSpacing: "1px",
            }}
          >
            Settings
          </h1>
        </div>
      </div>

      {/* Sidebar and Main Content */}
      <div
        className="sections-container"
        style={{
          display: "flex",
          width: "calc(100vw - 64px)",
          maxWidth: "100%",
          margin: "50px auto 0 auto",
          gap: "32px",
        }}
      >
        {/* Sidebar Menu */}
        <div
          className="sidebar-menu"
          style={{
            background: SECTION_GREY,
            borderRadius: "16px",
            width: "200px",
            minWidth: "200px",
            maxWidth: "200px",
            height: "758px",
            boxShadow: "0 4px 24px rgba(0,0,0,0.13)",
            padding: "16px 12px",
            display: "flex",
            flexDirection: "column",
            alignItems: "stretch",
            gap: "0",
            boxSizing: "border-box",
            overflow: "hidden",
          }}
        >
          {/* Menu Buttons */}
          <div style={{ display: "flex", flexDirection: "column", gap: 0, flexShrink: 0 }}>
            {visibleOptions.map((option) => {
              const itemStyle = {
                background: selected === option.key ? WHITE : "transparent",
                color: selected === option.key ? MONUMENT : UI.textSecondary,
                border: "none",
                borderRadius: "10px",
                padding: "7px 8px",
                fontSize: "1rem",
                fontWeight: 500,
                textAlign: "center",
                textDecoration: "none",
                letterSpacing: "0.5px",
                cursor: "pointer",
                transition: "background 0.18s, color 0.15s",
                margin: 0,
                outline: selected === option.key ? `1px solid ${UI.outline}` : "none",
                boxShadow: selected === option.key ? "0 2px 4px rgba(50,50,51,.04)" : "none",
                display: "block",
                width: "100%",
                boxSizing: "border-box",
              };
              if (option.to) {
                return (
                  <Link key={option.key} to={option.to} style={itemStyle}>
                    {option.label}
                  </Link>
                );
              }
              return (
                <button key={option.key} type="button" onClick={() => setSelected(option.key)} style={itemStyle}>
                  {option.label}
                </button>
              );
            })}
          </div>

          <div style={{ flex: 1, minHeight: 8 }} />

          {/* Back to main menu */}
          <Link
            to="/menu"
            style={{
              background: WHITE,
              color: MONUMENT,
              border: "none",
              borderRadius: "10px",
              padding: "10px 8px",
              fontSize: "1rem",
              fontWeight: 500,
              textAlign: "center",
              textDecoration: "none",
              letterSpacing: "0.5px",
              cursor: "pointer",
              transition: "background 0.17s",
              marginBottom: 0,
              display: "block",
              flexShrink: 0,
            }}
          >
            ← Back to Main
          </Link>
        </div>

        {/* Main Content */}
        <div
          className="content-section"
          style={{
            background: SECTION_GREY,
            borderRadius: "16px",
            flex: 1,
            height: "758px",
            boxShadow: "0 4px 24px rgba(0,0,0,0.13)",
            display: "flex",
            alignItems: stretchMainContent ? "stretch" : "center",
            justifyContent: stretchMainContent ? "flex-start" : "center",
            overflow: stretchMainContent ? "hidden" : "visible",
            minWidth: 0,
            color: MONUMENT,
            fontSize: "1.22rem",
            fontWeight: 500,
            letterSpacing: "0.5px",
          }}
        >
          {renderContent()}
        </div>
      </div>
    </div>
  );
}