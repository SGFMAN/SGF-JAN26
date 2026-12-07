import React, { useState } from "react";
import { Link } from "react-router-dom";
import LittleLad from "../sandpit/LittleLad.jsx";
import { UI } from "../utils/uiThemeTokens.js";

const PAGE_TEXT = UI.pageText;

const hudButtonStyle = {
  color: PAGE_TEXT,
  fontSize: "0.8rem",
  textDecoration: "none",
  border: "1px solid rgba(255,255,255,0.4)",
  borderRadius: 8,
  padding: "6px 12px",
  background: "rgba(6, 17, 39, 0.55)",
  cursor: "pointer",
  fontFamily: "inherit",
};

const optionStyle = {
  width: 280,
  padding: "22px 20px",
  borderRadius: 14,
  border: "1px solid rgba(255,255,255,0.38)",
  background: "rgba(6, 17, 39, 0.72)",
  color: PAGE_TEXT,
  cursor: "pointer",
  fontFamily: "inherit",
  textAlign: "left",
};

function SandpitMenu({ onPick }) {
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 14,
        overflowY: "auto",
        padding: "28px 16px",
        background:
          "radial-gradient(ellipse at 50% 115%, rgba(14, 92, 112, 0.85) 0%, rgba(7, 18, 28, 0.96) 52%, #05080c 100%)",
      }}
    >
      <div
        style={{
          color: PAGE_TEXT,
          fontSize: "0.78rem",
          letterSpacing: "0.22em",
          textTransform: "uppercase",
          opacity: 0.7,
        }}
      >
        Sandpit
      </div>
      <button
        type="button"
        style={{ ...optionStyle, borderColor: "rgba(212, 168, 90, 0.85)" }}
        onClick={() => onPick("littleLad")}
      >
        <div style={{ fontSize: "1.2rem", fontWeight: 750, letterSpacing: "0.02em", lineHeight: 1.25 }}>
          The Little Lad
        </div>
        <div style={{ marginTop: 6, fontSize: "0.82rem", opacity: 0.72 }}>
          Preview &amp; send as a Christmas gift
        </div>
      </button>
    </div>
  );
}

export default function Sandpit() {
  const [mode, setMode] = useState(null);

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "#07141c",
      }}
    >
      {mode === null ? <SandpitMenu onPick={setMode} /> : null}
      {mode === "littleLad" ? <LittleLad /> : null}
      <div style={{ position: "absolute", top: 16, left: 16, zIndex: 5, display: "flex", gap: 8 }}>
        <Link to="/projects" style={hudButtonStyle}>
          EXIT
        </Link>
      </div>
    </div>
  );
}
