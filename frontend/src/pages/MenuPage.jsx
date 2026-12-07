import { Link } from "react-router-dom";
import salesImage from "../images/Sales.png";
import designImage from "../images/Design.png";
import constructionImage from "../images/construciton.png";

const TILES = [
  { key: "sales", label: "Sales", src: salesImage, to: "/menu/sales" },
  { key: "design", label: "Design", src: designImage, to: "/projects" },
  { key: "construction", label: "Construction", src: constructionImage, to: "/menu/construction" },
];

export default function MenuPage() {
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
