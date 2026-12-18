import React from "react";
import { Link } from "react-router-dom";
import HeadSculptStudio from "../sandpit/headSculpt/HeadSculptStudio.jsx";
import { UI } from "../utils/uiThemeTokens.js";

const PAGE_TEXT = UI.pageText;

const exitStyle = {
  position: "absolute",
  top: 12,
  left: 12,
  zIndex: 10070,
  color: PAGE_TEXT,
  fontSize: "0.8rem",
  textDecoration: "none",
  border: "1px solid rgba(255,255,255,0.4)",
  borderRadius: 8,
  padding: "6px 12px",
  background: "rgba(6, 17, 39, 0.7)",
  cursor: "pointer",
  fontFamily: "inherit",
};

/** Tools → Little Lad: procedural head sculpt studio. */
export default function LittleLadPage() {
  return (
    <div style={{ position: "fixed", inset: 0, background: "#0b1018" }}>
      <HeadSculptStudio />
      <Link to="/tools" style={exitStyle}>
        EXIT
      </Link>
    </div>
  );
}
