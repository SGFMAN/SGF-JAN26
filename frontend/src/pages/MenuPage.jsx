import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import salesImage from "../images/Sales.png";
import designImage from "../images/Design.png";
import constructionImage from "../images/construciton.png";
import useIsMobile from "../hooks/useIsMobile";
import useAppLogo from "../hooks/useAppLogo";
import TimeSheetModal from "../components/TimeSheetModal";
import { prefetchConstructionProjectsForTimeSheet } from "../utils/timeSheetProjects";
import { getLoggedInUserId, getLoggedInUserName } from "../utils/auth";
import { MENU, UI } from "../utils/uiThemeTokens";

const API_URL = "";

const TILES = [
  { key: "sales", label: "Sales", src: salesImage, to: "/menu/sales" },
  { key: "design", label: "Design", src: designImage, to: "/projects" },
  { key: "construction", label: "Construction", src: constructionImage, to: "/menu/construction" },
];

export default function MenuPage() {
  const isMobile = useIsMobile();
  const logo = useAppLogo();
  const [timeSheetOpen, setTimeSheetOpen] = useState(false);
  const [userName, setUserName] = useState(() => getLoggedInUserName());

  useEffect(() => {
    if (!isMobile) return undefined;

    const storedName = getLoggedInUserName();
    if (storedName) {
      setUserName(storedName);
      return undefined;
    }

    const userId = getLoggedInUserId();
    if (!userId) return undefined;

    let cancelled = false;
    (async () => {
      try {
        const response = await fetch(`${API_URL}/api/users`);
        if (!response.ok) return;
        const users = await response.json();
        const user = users.find((u) => u.id === parseInt(userId, 10));
        if (!cancelled && user?.name) setUserName(user.name);
      } catch {
        // ignore
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isMobile]);

  if (isMobile) {
    return (
      <>
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: UI.pageBg,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            padding: "20px 24px 24px",
            boxSizing: "border-box",
          }}
        >
          <img
            src={logo}
            alt="SGF Central"
            draggable={false}
            style={{
              width: "min(220px, 70vw)",
              height: "auto",
              display: "block",
              objectFit: "contain",
              userSelect: "none",
              flexShrink: 0,
            }}
          />
          <div
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: "20px",
              width: "100%",
              minHeight: 0,
            }}
          >
            <p
              style={{
                margin: 0,
                color: UI.pageText,
                fontSize: "1.05rem",
                fontWeight: 600,
                textAlign: "center",
              }}
            >
              Logged in as: {userName || "User"}
            </p>
            <button
              type="button"
              onClick={() => {
                prefetchConstructionProjectsForTimeSheet().then(() => {
                  setTimeSheetOpen(true);
                });
              }}
              style={{
                width: "min(320px, 100%)",
                minHeight: "56px",
                padding: "16px 24px",
                border: "none",
                borderRadius: "12px",
                background: MENU.purpleLight,
                color: MENU.activeText,
                fontSize: "1.25rem",
                fontWeight: 600,
                letterSpacing: "0.4px",
                cursor: "pointer",
              }}
            >
              Time Sheet
            </button>
          </div>
        </div>
        <TimeSheetModal open={timeSheetOpen} onClose={() => setTimeSheetOpen(false)} />
      </>
    );
  }

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "#000",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "40px 24px",
        boxSizing: "border-box",
      }}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "center",
          gap: "clamp(24px, 4vw, 56px)",
          width: "100%",
          maxWidth: "1200px",
        }}
      >
        {TILES.map((tile) => (
          <Link
            key={tile.key}
            to={tile.to}
            aria-label={tile.label}
            style={{
              display: "block",
              lineHeight: 0,
              textDecoration: "none",
              transition: "transform 0.18s ease, opacity 0.18s ease",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.transform = "scale(1.04)";
              e.currentTarget.style.opacity = "0.92";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = "scale(1)";
              e.currentTarget.style.opacity = "1";
            }}
          >
            <img
              src={tile.src}
              alt={tile.label}
              draggable={false}
              style={{
                width: "min(280px, 28vw)",
                minWidth: "160px",
                height: "auto",
                display: "block",
                userSelect: "none",
              }}
            />
          </Link>
        ))}
      </div>
    </div>
  );
}
