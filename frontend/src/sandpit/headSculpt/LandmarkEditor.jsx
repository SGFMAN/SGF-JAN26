import React, { useRef } from "react";
import { UI } from "../../utils/uiThemeTokens.js";

const TEXT = UI.pageText;
const NOSE_TIP_ID = "noseTip";

/**
 * 2D face overlay — single nose-tip marker.
 */
export default function LandmarkEditor({ textureUrl, landmarks, onChange, onCommit }) {
  const boxRef = useRef(null);
  const pt = landmarks?.[NOSE_TIP_ID];

  function toUv(e) {
    const el = boxRef.current;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const u = (e.clientX - r.left) / r.width;
    const v = (e.clientY - r.top) / r.height;
    return {
      u: Math.min(1, Math.max(0, u)),
      v: Math.min(1, Math.max(0, v)),
    };
  }

  function startDrag(e) {
    e.preventDefault();
    e.stopPropagation();
    const move = (ev) => {
      const uv = toUv(ev);
      if (!uv) return;
      onChange({ ...landmarks, [NOSE_TIP_ID]: uv });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      onCommit?.();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  return (
    <div
      style={{
        position: "absolute",
        left: 12,
        top: 48,
        zIndex: 10060,
        width: 280,
        background: "rgba(10,14,20,0.95)",
        border: "1px solid rgba(255,255,255,0.2)",
        borderRadius: 10,
        padding: 8,
        color: TEXT,
      }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div style={{ fontWeight: 700, marginBottom: 6 }}>Nose tip</div>
      <div
        ref={boxRef}
        style={{
          position: "relative",
          width: "100%",
          aspectRatio: "1 / 1",
          background: "#111",
          borderRadius: 6,
          overflow: "hidden",
          touchAction: "none",
        }}
      >
        {textureUrl ? (
          <img
            src={textureUrl}
            alt="Head"
            draggable={false}
            style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }}
          />
        ) : null}
        {pt ? (
          <button
            type="button"
            title="Nose tip"
            onPointerDown={startDrag}
            style={{
              position: "absolute",
              left: `${pt.u * 100}%`,
              top: `${pt.v * 100}%`,
              transform: "translate(-50%, -50%)",
              width: 14,
              height: 14,
              borderRadius: "50%",
              border: "1px solid #fff",
              background: "#e2b23a",
              padding: 0,
              cursor: "grab",
            }}
          />
        ) : null}
      </div>
      <div style={{ marginTop: 6, opacity: 0.75, fontSize: "0.75rem" }}>
        Drag the yellow dot to the tip of the nose.
      </div>
    </div>
  );
}
