import HotlistSidebarSection from "./HotlistSidebarSection";
import QuickConceptSidebarSection from "./QuickConceptSidebarSection";
import BackToMenuLink from "./BackToMenuLink";
import { useSalesAccess } from "../hooks/useSalesAccess";

/**
 * Sales sidebar: blue sales group + QLD-red Quick Concept + Menu.
 */
export default function SalesSidebarMenu() {
  const { ready, hasSales } = useSalesAccess();

  if (!ready) {
    return null;
  }

  return (
    <>
      {hasSales ? <HotlistSidebarSection /> : null}
      <QuickConceptSidebarSection />
      <BackToMenuLink />
    </>
  );
}
