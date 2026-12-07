/** Marker embedded in user messages so clients can detect a Little Lad gift. */
export const LITTLE_LAD_GIFT_TOKEN = "[[SGF_GIFT:LITTLE_LAD]]";

export const LITTLE_LAD_GIFT_EVENT = "sgf-little-lad-gift-open";

const OPENED_GIFTS_KEY = "sgf-little-lad-gifts-opened";

export function buildLittleLadGiftBody(fromName) {
  const who = fromName?.trim() || "someone";
  return `${LITTLE_LAD_GIFT_TOKEN}\nYou've been sent a Christmas gift from ${who}!`;
}

export function isLittleLadGiftMessage(message) {
  return String(message?.body || "").includes(LITTLE_LAD_GIFT_TOKEN);
}

/** Visible body without the internal gift marker. */
export function displayLittleLadGiftBody(messageOrBody) {
  const raw =
    typeof messageOrBody === "string"
      ? messageOrBody
      : String(messageOrBody?.body || "");
  return raw
    .split(LITTLE_LAD_GIFT_TOKEN)
    .join("")
    .replace(/^\s*\n/, "")
    .trim();
}

function readOpenedGiftIds() {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(OPENED_GIFTS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function isLittleLadGiftOpened(messageId) {
  if (messageId == null) return false;
  return readOpenedGiftIds().includes(String(messageId));
}

export function markLittleLadGiftOpened(messageId) {
  if (messageId == null || typeof window === "undefined") return;
  const id = String(messageId);
  const next = Array.from(new Set([...readOpenedGiftIds(), id]));
  try {
    window.localStorage.setItem(OPENED_GIFTS_KEY, JSON.stringify(next));
  } catch {
    /* ignore quota */
  }
}

export function openLittleLadGiftExperience(message = null) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(LITTLE_LAD_GIFT_EVENT, {
      detail: message ? { message } : {},
    })
  );
}
