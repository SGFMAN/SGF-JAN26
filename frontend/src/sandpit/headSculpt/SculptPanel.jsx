import React from "react";
import { UI } from "../../utils/uiThemeTokens.js";
import { resolveNoseSlider } from "./sculptParams.js";

const TEXT = UI.pageText;

const panel = {
  position: "absolute",
  top: 48,
  right: 12,
  bottom: 12,
  width: 300,
  zIndex: 10050,
  overflow: "auto",
  background: "rgba(10,14,20,0.94)",
  border: "1px solid rgba(255,255,255,0.18)",
  borderRadius: 10,
  color: TEXT,
  fontSize: "0.78rem",
  padding: 12,
  boxSizing: "border-box",
};

const sectionTitle = {
  fontWeight: 700,
  marginTop: 12,
  marginBottom: 6,
  paddingBottom: 4,
  borderBottom: "1px solid rgba(255,255,255,0.12)",
};

function SliderRow({ label, value, min, max, step, onChange, onCommit }) {
  return (
    <label style={{ display: "grid", gridTemplateColumns: "1fr 56px", gap: 6, alignItems: "center", margin: "6px 0" }}>
      <span style={{ opacity: 0.9 }}>{label}</span>
      <input
        type="number"
        value={Number(value).toFixed(step >= 1 ? 0 : step < 0.01 ? 3 : 2)}
        step={step}
        min={min}
        max={max}
        onChange={(e) => onChange(Number(e.target.value))}
        onBlur={() => onCommit?.()}
        style={{
          width: "100%",
          background: "rgba(255,255,255,0.06)",
          border: "1px solid rgba(255,255,255,0.2)",
          borderRadius: 4,
          color: TEXT,
          padding: "2px 4px",
        }}
      />
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerUp={() => onCommit?.()}
        onKeyUp={() => onCommit?.()}
        style={{ gridColumn: "1 / -1", width: "100%" }}
      />
    </label>
  );
}

function setPath(params, path, value) {
  const next = JSON.parse(JSON.stringify(params));
  const keys = path.split(".");
  let cur = next;
  for (let i = 0; i < keys.length - 1; i += 1) cur = cur[keys[i]];
  cur[keys[keys.length - 1]] = value;
  return next;
}

export default function SculptPanel({
  params,
  onChange,
  onCommit,
  preview,
  onPreviewChange,
  onResetGroup,
  onUndo,
  onRedo,
  onSave,
  onLoad,
}) {
  const p = { ...params, nose: resolveNoseSlider(params.nose) };
  const row = (label, path, min, max, step = 0.01) => {
    const keys = path.split(".");
    let v = p;
    for (const k of keys) v = v[k];
    return (
      <SliderRow
        key={path}
        label={label}
        value={v}
        min={min}
        max={max}
        step={step}
        onChange={(n) => onChange(setPath(p, path, n))}
        onCommit={onCommit}
      />
    );
  };

  return (
    <aside style={panel} onPointerDown={(e) => e.stopPropagation()}>
      <div style={{ fontWeight: 800, fontSize: "0.95rem", marginBottom: 8 }}>Head sculpt</div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 8 }}>
        {[
          ["front", "Front"],
          ["left", "Left"],
          ["right", "Right"],
          ["threeQuarter", "3/4"],
          ["free", "Free"],
        ].map(([id, label]) => (
          <button key={id} type="button" onClick={() => onPreviewChange({ ...preview, view: id })}>
            {label}
          </button>
        ))}
      </div>
      <label style={{ display: "flex", gap: 6, marginBottom: 4 }}>
        <input
          type="checkbox"
          checked={preview.showTexture}
          onChange={(e) => onPreviewChange({ ...preview, showTexture: e.target.checked, grey: false })}
        />
        Texture
      </label>
      <label style={{ display: "flex", gap: 6, marginBottom: 8 }}>
        <input
          type="checkbox"
          checked={preview.grey || !preview.showTexture}
          onChange={(e) =>
            onPreviewChange({
              ...preview,
              grey: e.target.checked,
              showTexture: !e.target.checked,
            })
          }
        />
        Grey (shape only)
      </label>

      <div style={sectionTitle}>Head</div>
      {row("Width", "head.width", 0.75, 1.35, 0.01)}
      {row("Height", "head.height", 0.8, 1.4, 0.01)}
      {row("Depth", "head.depth", 0.8, 1.35, 0.01)}
      {row("Roundness", "head.skullRoundness", 0, 1, 0.01)}
      <button type="button" onClick={() => onResetGroup("head")}>
        Reset head
      </button>

      <div style={sectionTitle}>Nose</div>
      {row("Height", "nose.height", 0, 100, 1)}
      {row("Width", "nose.width", 0, 100, 1)}
      {row("Base", "nose.base", 0, 100, 1)}
      <button type="button" onClick={() => onResetGroup("nose")}>
        Reset nose
      </button>

      <div style={{ ...sectionTitle, marginTop: 16 }}>Save</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
        <button type="button" onClick={onUndo}>
          Undo
        </button>
        <button type="button" onClick={onRedo}>
          Redo
        </button>
        <button type="button" onClick={onSave}>
          Save
        </button>
        <button type="button" onClick={onLoad}>
          Load
        </button>
      </div>
    </aside>
  );
}
