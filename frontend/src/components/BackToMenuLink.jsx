import { Link } from "react-router-dom";
import { UI, STREAM } from "../utils/uiThemeTokens";

const LINK_STYLE = {
  background: "transparent",
  color: UI.textSecondary,
  border: "none",
  borderRadius: "10px",
  padding: "8px 8px",
  fontSize: "0.95rem",
  fontWeight: 500,
  textAlign: "center",
  textDecoration: "none",
  letterSpacing: "0.5px",
  cursor: "pointer",
  transition: "background 0.18s, color 0.15s",
  lineHeight: "1.4",
  display: "block",
};

export default function BackToMenuLink({ to = "/menu", label = "Menu", style }) {
  return (
    <div
      style={{
        background: STREAM.qldRedLight,
        borderRadius: "10px",
        padding: "4px",
        border: `1px solid ${UI.outline}`,
        marginTop: "auto",
        ...(style || {}),
      }}
    >
      <Link to={to} style={LINK_STYLE}>
        {label}
      </Link>
    </div>
  );
}
