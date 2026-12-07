import React from "react";
import ProjectStatusListPage from "./ProjectStatusListPage";
import { isSoldStatus, SOLD_STATUS } from "../utils/projectStatus";

/** Sold stage list (route kept as /pre-engagement-phase for existing links). */
export default function PreEngagementPhase() {
  return (
    <ProjectStatusListPage
      title={SOLD_STATUS}
      pathname="/pre-engagement-phase"
      matchStatus={isSoldStatus}
      emptyLabel="No sold projects found."
    />
  );
}
