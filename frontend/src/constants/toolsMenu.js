export const TOOLS_PAGE_PATH = "/tools";

export const TOOLS_MENU_LINKS = [
  { to: "/email-generator", label: "Email Generator", access: "admin" },
  { to: "/maps", label: "Maps", access: "admin" },
  { to: "/apply-fields", label: "Apply Fields", access: "admin" },
  { to: "/planner", label: "Planner", access: "admin" },
  { to: "/archicad-viewer", label: "Archicad 3D Viewer", access: "admin" },
  { to: "/little-lad", label: "Little Lad", access: "admin" },
];

/** Admin tools only — Quick Concept lives on the Sales menu. */
export function visibleToolsLinks({ isAdmin = false } = {}) {
  if (!isAdmin) return [];
  return TOOLS_MENU_LINKS;
}

export function isToolsPath(path) {
  const p = String(path || "");
  if (p === TOOLS_PAGE_PATH || p.startsWith(`${TOOLS_PAGE_PATH}/`)) return true;
  return TOOLS_MENU_LINKS.some(({ to }) => p === to || p.startsWith(`${to}/`));
}

export function isToolsLinkActive(path, to) {
  const p = String(path || "");
  return p === to || p.startsWith(`${to}/`);
}
