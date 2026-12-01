import React from "react";
import { BANNER } from "../utils/uiThemeTokens.js";

const sashStyle = {
  position: "absolute",
  top: "18px",
  right: "-28px",
  width: "120px",
  height: "26px",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  transform: "rotate(45deg)",
  zIndex: 10,
  boxShadow: "0 2px 6px rgba(0,0,0,0.3)",
  pointerEvents: "none",
};

const labelStyle = {
  fontWeight: 700,
  fontSize: "0.72rem",
  letterSpacing: "1.5px",
  textShadow: "0 1px 2px rgba(0,0,0,0.3)",
};

export function OnHoldSash({ zIndex = 10 } = {}) {
  return (
    <div style={{ ...sashStyle, background: BANNER.onHold, zIndex }}>
      <span style={{ ...labelStyle, color: BANNER.onHoldText }}>ON HOLD</span>
    </div>
  );
}

export function CancelledSash({ zIndex = 10 } = {}) {
  return (
    <div style={{ ...sashStyle, background: BANNER.cancelled, zIndex }}>
      <span style={{ ...labelStyle, color: BANNER.cancelledText }}>CANCELLED</span>
    </div>
  );
}
