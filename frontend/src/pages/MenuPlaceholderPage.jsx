import { Link } from "react-router-dom";

export default function MenuPlaceholderPage({ title }) {
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "#000",
        color: "#fff",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: "28px",
        padding: "24px",
        boxSizing: "border-box",
      }}
    >
      <h1
        style={{
          margin: 0,
          fontSize: "clamp(1.75rem, 4vw, 2.5rem)",
          fontWeight: 600,
          letterSpacing: "0.02em",
        }}
      >
        {title}
      </h1>
      <p style={{ margin: 0, opacity: 0.7, fontSize: "1rem" }}>Coming soon</p>
      <Link
        to="/menu"
        style={{
          marginTop: "8px",
          padding: "12px 28px",
          borderRadius: "8px",
          background: "#fff",
          color: "#000",
          textDecoration: "none",
          fontWeight: 600,
          fontSize: "1rem",
        }}
      >
        Menu
      </Link>
    </div>
  );
}
