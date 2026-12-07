import { Link } from "react-router-dom";
import SalesSidebarMenu from "./SalesSidebarMenu";
import useAppLogo from "../hooks/useAppLogo.js";
import hotlistFireGif from "../images/hotlist-fire.gif";
import { UI } from "../utils/uiThemeTokens.js";

const MONUMENT = UI.textPrimary;
const SECTION_GREY = UI.panelBg;
const LIGHT_MONUMENT = UI.pageBg;
const PAGE_TEXT = UI.pageText;

const HEADING_WRAP_STYLE = {
  display: "flex",
  alignItems: "flex-start",
  gap: "0px",
  transform: "translateY(12px)",
  minHeight: "56px",
};

const HEADING_TEXT_STYLE = {
  margin: "14px 0 0 0",
  fontSize: "2.4rem",
  fontWeight: 700,
  letterSpacing: "1px",
};

const LOGO_LINK_STYLE = {
  position: "absolute",
  left: "40px",
  top: "50%",
  transform: "translateY(calc(-50% + 12px))",
  cursor: "pointer",
  lineHeight: 0,
};

/**
 * Shared sales chrome: logo, heading, left menu, and display area
 * locked to the Hot List page geometry.
 */
export default function SalesPageLayout({
  title,
  titleMode = "plain",
  logoTo = "/projects",
  headerBesideTitle = null,
  headerRight = null,
  contentStyle = null,
  children,
}) {
  const logo = useAppLogo();
  const flameTitle = titleMode === "flames";

  return (
    <div
      className="page-container project-list-page"
      style={{
        position: "fixed",
        inset: 0,
        background: LIGHT_MONUMENT,
        minHeight: "100vh",
        width: "100vw",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        boxSizing: "border-box",
      }}
    >
      <div
        style={{
          margin: "20px auto 10px auto",
          width: "calc(100vw - 64px)",
          maxWidth: "100%",
          display: "flex",
          alignItems: "center",
          padding: "0 32px",
          boxSizing: "border-box",
          justifyContent: "center",
          position: "relative",
          flexShrink: 0,
        }}
      >
        <Link to={logoTo} style={LOGO_LINK_STYLE}>
          <img src={logo} alt="SGF Logo" style={{ width: "120px", height: "auto", display: "block" }} />
        </Link>

        <div style={HEADING_WRAP_STYLE}>
          {flameTitle ? (
            <>
              <svg width="0" height="0" aria-hidden="true" style={{ position: "absolute" }}>
                <defs>
                  <clipPath id="hotlist-flame-clip" clipPathUnits="objectBoundingBox">
                    <path d="M0.50 0.02 C0.50 0.02 0.62 0.18 0.62 0.36 C0.62 0.48 0.70 0.52 0.70 0.66 C0.70 0.84 0.60 0.96 0.50 0.96 C0.40 0.96 0.30 0.84 0.30 0.66 C0.30 0.52 0.38 0.48 0.38 0.36 C0.38 0.18 0.50 0.02 0.50 0.02 Z" />
                  </clipPath>
                </defs>
              </svg>
              <span
                aria-hidden="true"
                style={{
                  display: "inline-flex",
                  marginTop: 0,
                  position: "relative",
                  left: "6px",
                  pointerEvents: "none",
                  userSelect: "none",
                }}
              >
                <img
                  src={hotlistFireGif}
                  alt=""
                  draggable={false}
                  style={{
                    width: "56px",
                    height: "56px",
                    objectFit: "cover",
                    objectPosition: "center bottom",
                    mixBlendMode: "screen",
                    clipPath: "url(#hotlist-flame-clip)",
                    WebkitClipPath: "url(#hotlist-flame-clip)",
                  }}
                />
              </span>
              <h1
                style={{
                  ...HEADING_TEXT_STYLE,
                  color: "transparent",
                  backgroundImage: `url(${hotlistFireGif})`,
                  backgroundSize: "120% auto",
                  backgroundPosition: "center 70%",
                  backgroundRepeat: "no-repeat",
                  backgroundAttachment: "local",
                  WebkitBackgroundClip: "text",
                  backgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                  WebkitTextStroke: "0.4px #ffb347",
                  paintOrder: "stroke fill",
                }}
              >
                {title}
              </h1>
              <span
                aria-hidden="true"
                style={{
                  display: "inline-flex",
                  marginTop: 0,
                  position: "relative",
                  left: "-6px",
                  pointerEvents: "none",
                  userSelect: "none",
                }}
              >
                <img
                  src={hotlistFireGif}
                  alt=""
                  draggable={false}
                  style={{
                    width: "56px",
                    height: "56px",
                    objectFit: "cover",
                    objectPosition: "center bottom",
                    mixBlendMode: "screen",
                    clipPath: "url(#hotlist-flame-clip)",
                    WebkitClipPath: "url(#hotlist-flame-clip)",
                    transform: "scaleX(-1)",
                  }}
                />
              </span>
            </>
          ) : (
            <h1 style={{ ...HEADING_TEXT_STYLE, color: PAGE_TEXT }}>{title}</h1>
          )}
          {headerBesideTitle ? (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "12px",
                margin: "14px 0 0 12px",
                flexWrap: "wrap",
              }}
            >
              {headerBesideTitle}
            </div>
          ) : null}
        </div>

        {headerRight}
      </div>

      <div
        className="sections-container"
        style={{
          display: "flex",
          width: "calc(100vw - 64px)",
          maxWidth: "100%",
          marginLeft: "auto",
          marginRight: "auto",
          marginBottom: "24px",
          gap: "32px",
          boxSizing: "border-box",
          flex: 1,
          minHeight: 0,
          overflow: "hidden",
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
            minHeight: 0,
          }}
        >
          <SalesSidebarMenu />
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
            padding: "16px 32px 32px",
            boxSizing: "border-box",
            color: MONUMENT,
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
            ...contentStyle,
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
