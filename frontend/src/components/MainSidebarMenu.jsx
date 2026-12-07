import ProjectStatusSidebarSection from "./ProjectStatusSidebarSection";
import ManagersSalesMenuGroup from "./ManagersSalesMenuGroup";
import BackToMenuLink from "./BackToMenuLink";
import { useManagersAccess } from "../hooks/useManagersAccess";
import { useDrawingAccess } from "../hooks/useDrawingAccess";

/**
 * Renders the Design sidebar menu only when every access check is ready,
 * so green / red groups appear together (never partially).
 * Sales (blue) lives on /menu/sales. Settings is on the user flyout.
 */
export default function MainSidebarMenu({ activePath = "", stateFilter }) {
  const { ready: managersReady } = useManagersAccess();
  const { ready: drawingReady } = useDrawingAccess();

  if (!managersReady || !drawingReady) {
    return null;
  }

  return (
    <>
      <ProjectStatusSidebarSection activePath={activePath} stateFilter={stateFilter} />
      <ManagersSalesMenuGroup />
      <BackToMenuLink />
    </>
  );
}
