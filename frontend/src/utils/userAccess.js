import { getApiHeaders, getLoggedInUserId } from "./auth";

const API_URL = "";

let cachedGrants = null;
let cachedUserId = null;

export function clearUserAccessCache() {
  cachedGrants = null;
  cachedUserId = null;
}

/** Sync peek of cached grants; null when cache is cold or for another user. */
export function peekUserAccess(accessArea) {
  const userId = getLoggedInUserId();
  if (!userId || !cachedGrants || cachedUserId !== userId) {
    return null;
  }
  return cachedGrants[accessArea] === true;
}

export async function getUserAccessGrants() {
  const userId = getLoggedInUserId();
  if (!userId) {
    return {};
  }

  if (cachedGrants && cachedUserId === userId) {
    return cachedGrants;
  }

  try {
    const response = await fetch(`${API_URL}/api/access-permissions/me`, {
      headers: getApiHeaders(),
      credentials: "same-origin",
    });
    if (!response.ok) {
      return {};
    }
    const data = await response.json();
    const grants = data.grants && typeof data.grants === "object" ? data.grants : {};
    // Don't cache an empty payload from an unresolved identity — that would
    // permanently hide Admin UI (e.g. flyout Settings) for this session.
    const hasAnyKnownArea = Object.keys(grants).length > 0;
    if (hasAnyKnownArea) {
      cachedGrants = grants;
      cachedUserId = userId;
    }
    return grants;
  } catch (error) {
    console.error("Error fetching user access grants:", error);
    return {};
  }
}

export async function hasUserAccess(accessArea) {
  const grants = await getUserAccessGrants();
  return grants[accessArea] === true;
}
