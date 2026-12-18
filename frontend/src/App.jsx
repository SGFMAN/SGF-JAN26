import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import SplashPage from "./pages/SplashPage";
import MenuPage from "./pages/MenuPage";
import MenuPlaceholderPage from "./pages/MenuPlaceholderPage";
import ClientPortalApp from "./pages/ClientPortalApp";
import HomePage from "./pages/HomePage";
import ProjectPage from "./pages/ProjectPage";
import SettingsPage from "./pages/SettingsPage";
import MobilePreviewPage from "./pages/MobilePreviewPage";
import ApplyFields from "./pages/ApplyFields";
import Planner from "./pages/Planner";
import QuickConcept from "./pages/QuickConcept";
import ArchicadViewer from "./pages/ArchicadViewer";
import FinishedProjects from "./pages/FinishedProjects";
import PreEngagementPhase from "./pages/PreEngagementPhase";
import PermitPhase from "./pages/PermitPhase";
import ReadyToBuild from "./pages/ReadyToBuild";
import InConstruction from "./pages/InConstruction";
import SiteVisitManager from "./pages/SiteVisitManager";
import SiteVisitPlanner from "./pages/SiteVisitPlanner";
import Hotlist from "./pages/Hotlist";
import Enquiry from "./pages/Enquiry";
import NewPage from "./pages/NewPage";
import CallbackListsPage from "./pages/CallbackListsPage";
import AllProjects from "./pages/AllProjects";
import Cancelled from "./pages/Cancelled";
import OnHold from "./pages/OnHold";
import Archive from "./pages/Archive";
import Managers from "./pages/Managers";
import Tools from "./pages/Tools";
import ContractManager from "./pages/ContractManager";
import ColourManager from "./pages/ColourManager";
import WindowsManager from "./pages/WindowsManager";
import StatusManager from "./pages/StatusManager";
import PlanningManager from "./pages/PlanningManager";
import NextOuts from "./pages/NextOuts";
import DrawingManager from "./pages/DrawingManager";
import DrawingAccessRoute from "./components/DrawingAccessRoute";
import AdminAccessRoute from "./components/AdminAccessRoute";
import RequireAccessRoute from "./components/RequireAccessRoute";
import SalesAccessRoute from "./components/SalesAccessRoute";
import SandpitAccessRoute from "./components/SandpitAccessRoute";
import ManagersAccessRoute from "./components/ManagersAccessRoute";
import ManagersHubAccessRoute from "./components/ManagersHubAccessRoute";
import Sales from "./pages/Sales";
import Sandpit from "./pages/Sandpit";
import SalesTotals from "./pages/SalesTotals";
import Sales2 from "./pages/Sales2";
import SalesAnalytics from "./pages/SalesAnalytics";
import SalesPersonFigures from "./pages/SalesPersonFigures";
import ClaimUnaccountedSales from "./pages/ClaimUnaccountedSales";
import SalesProjectsOverview from "./pages/SalesProjectsOverview";
import SalesBreakdowns from "./pages/SalesBreakdowns";
import ApproveConcept from "./pages/ApproveConcept";
import ColoursPortal from "./pages/ColoursPortal";
import ThreeDVisPortal from "./pages/ThreeDVisPortal";
import EmailGenerator from "./pages/EmailGenerator";
import Maps from "./pages/Maps";
import LittleLadPage from "./pages/LittleLadPage";
import ConceptClientView from "./pages/ConceptClientView";
import MapsRecent from "./pages/MapsRecent";
import { EmailSendOverlayProvider } from "./components/EmailSendOverlay";
import PortalProjects from "./pages/PortalProjects";
import RequireAuth from "./components/RequireAuth";
import LoggedInUserButton from "./components/LoggedInUserButton";
import LittleLadGiftReceiver from "./components/LittleLadGiftReceiver";
import PresenceHeartbeat from "./components/PresenceHeartbeat";
import AppBootstrap from "./components/AppBootstrap";
import { UiThemeProvider } from "./context/UiThemeProvider";
import { isClientPortalEntry } from "./utils/entryPortal";

function Auth({ children }) {
  return <RequireAuth>{children}</RequireAuth>;
}

export default function App() {
  const isClientEntry = isClientPortalEntry();

  const isCloudflarePublicHost =
    typeof window !== "undefined" &&
    typeof window.location?.hostname === "string" &&
    window.location.hostname.toLowerCase().endsWith("trycloudflare.com");

  if (isClientEntry) {
    return (
      <BrowserRouter>
        <UiThemeProvider>
          <AppBootstrap>
            <Routes>
              <Route path="*" element={<ClientPortalApp />} />
            </Routes>
          </AppBootstrap>
        </UiThemeProvider>
      </BrowserRouter>
    );
  }

  return (
    <BrowserRouter>
      <UiThemeProvider>
      <AppBootstrap>
      <EmailSendOverlayProvider>
      <PresenceHeartbeat />
      <LoggedInUserButton />
      <LittleLadGiftReceiver />
      <Routes>
        {isCloudflarePublicHost ? (
          <>
            <Route path="/" element={<SplashPage />} />
            <Route path="/portal" element={<Auth><PortalProjects /></Auth>} />
            <Route path="/portal/projects/:token" element={<Auth><ProjectPage /></Auth>} />
            <Route path="/approve-concept/:projectId" element={<ApproveConcept />} />
            <Route path="/colours-portal/:projectId" element={<ColoursPortal />} />
            <Route path="/3d-vis-portal/:projectId" element={<ThreeDVisPortal />} />
            <Route path="/concept-client" element={<ConceptClientView />} />
            <Route path="/secret-area" element={<Auth><SecretArea /></Auth>} />
            <Route path="/secret-area/level-editor" element={<Auth><SecretLevelEditor /></Auth>} />
            <Route path="/secret-area/level" element={<Auth><SecretLevel /></Auth>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        ) : (
          <>
            <Route path="/" element={<SplashPage />} />
            <Route path="/menu" element={<Auth><MenuPage /></Auth>} />
            <Route path="/menu/sales" element={<Auth><Navigate to="/sales-totals" replace /></Auth>} />
            <Route path="/menu/construction" element={<Auth><MenuPlaceholderPage title="Construction" /></Auth>} />
            <Route path="/projects" element={<Auth><HomePage /></Auth>} />
            <Route path="/variations" element={<Navigate to="/projects" replace />} />
            <Route path="/project/:token" element={<Auth><ProjectPage /></Auth>} />
            <Route path="/settings" element={<Auth><AdminAccessRoute><SettingsPage /></AdminAccessRoute></Auth>} />
            <Route path="/settings/mobile" element={<Auth><AdminAccessRoute><MobilePreviewPage /></AdminAccessRoute></Auth>} />
            <Route path="/tools" element={<Auth><RequireAccessRoute anyOf={["admin"]}><Tools /></RequireAccessRoute></Auth>} />
            <Route path="/apply-fields" element={<Auth><AdminAccessRoute><ApplyFields /></AdminAccessRoute></Auth>} />
            <Route path="/planner" element={<Auth><AdminAccessRoute><Planner /></AdminAccessRoute></Auth>} />
            <Route path="/quick-concept" element={<Auth><RequireAccessRoute anyOf={["admin", "quickconcept"]}><QuickConcept /></RequireAccessRoute></Auth>} />
            <Route path="/archicad-viewer" element={<Auth><AdminAccessRoute><ArchicadViewer /></AdminAccessRoute></Auth>} />
            <Route path="/finished-projects" element={<Auth><FinishedProjects /></Auth>} />
            <Route path="/pre-engagement-phase" element={<Auth><PreEngagementPhase /></Auth>} />
            <Route path="/permit-phase" element={<Auth><PermitPhase /></Auth>} />
            <Route path="/ready-to-build" element={<Auth><ReadyToBuild /></Auth>} />
            <Route path="/construction-phase" element={<Auth><InConstruction /></Auth>} />
            <Route path="/in-construction" element={<Navigate to="/construction-phase" replace />} />
            <Route path="/site-visit-manager" element={<Auth><SiteVisitManager /></Auth>} />
            <Route path="/site-visit-planner" element={<Auth><SiteVisitPlanner /></Auth>} />
            <Route path="/hotlist" element={<Auth><SalesAccessRoute><Hotlist /></SalesAccessRoute></Auth>} />
            <Route path="/enquiry" element={<Auth><SalesAccessRoute><Enquiry /></SalesAccessRoute></Auth>} />
            <Route path="/new" element={<Auth><SalesAccessRoute><NewPage /></SalesAccessRoute></Auth>} />
            <Route path="/callback-lists" element={<Auth><SalesAccessRoute><CallbackListsPage /></SalesAccessRoute></Auth>} />
            <Route path="/all-projects" element={<Auth><AllProjects /></Auth>} />
            <Route path="/cancelled" element={<Auth><Cancelled /></Auth>} />
            <Route path="/on-hold" element={<Auth><OnHold /></Auth>} />
            <Route path="/archive" element={<Auth><Archive /></Auth>} />
            <Route path="/managers" element={<Auth><ManagersHubAccessRoute><Managers /></ManagersHubAccessRoute></Auth>} />
            <Route path="/managers/site-visit-manager" element={<Auth><ManagersAccessRoute><SiteVisitManager /></ManagersAccessRoute></Auth>} />
            <Route path="/managers/contract-manager" element={<Auth><ManagersAccessRoute><ContractManager /></ManagersAccessRoute></Auth>} />
            <Route path="/managers/colour-manager" element={<Auth><ManagersAccessRoute><ColourManager /></ManagersAccessRoute></Auth>} />
            <Route path="/managers/windows-manager" element={<Auth><ManagersAccessRoute><WindowsManager /></ManagersAccessRoute></Auth>} />
            <Route path="/managers/status-manager" element={<Auth><ManagersAccessRoute><StatusManager /></ManagersAccessRoute></Auth>} />
            <Route path="/managers/next-outs" element={<Auth><ManagersAccessRoute><AdminAccessRoute><NextOuts /></AdminAccessRoute></ManagersAccessRoute></Auth>} />
            <Route path="/managers/planning-manager" element={<Auth><ManagersAccessRoute><AdminAccessRoute><PlanningManager /></AdminAccessRoute></ManagersAccessRoute></Auth>} />
            <Route path="/managers/drawing-manager" element={<Auth><DrawingAccessRoute><DrawingManager /></DrawingAccessRoute></Auth>} />
            <Route path="/sales" element={<Auth><SalesAccessRoute><Sales /></SalesAccessRoute></Auth>} />
            <Route path="/sales-totals" element={<Auth><SalesAccessRoute><SalesTotals /></SalesAccessRoute></Auth>} />
            <Route path="/sales-2" element={<Auth><SalesAccessRoute><Sales2 /></SalesAccessRoute></Auth>} />
            <Route path="/sales-analytics" element={<Auth><SalesAccessRoute><SalesAnalytics /></SalesAccessRoute></Auth>} />
            <Route path="/sales-person-figures" element={<Auth><SalesAccessRoute><SalesPersonFigures /></SalesAccessRoute></Auth>} />
            <Route path="/sales-person-figures/claim" element={<Auth><SalesAccessRoute><ClaimUnaccountedSales /></SalesAccessRoute></Auth>} />
            <Route path="/sales-projects-overview" element={<Auth><SalesAccessRoute><SalesProjectsOverview /></SalesAccessRoute></Auth>} />
            <Route path="/sales-breakdowns" element={<Auth><SalesAccessRoute><SalesBreakdowns /></SalesAccessRoute></Auth>} />
            <Route path="/email-generator" element={<Auth><AdminAccessRoute><EmailGenerator /></AdminAccessRoute></Auth>} />
            <Route path="/little-lad" element={<Auth><AdminAccessRoute><LittleLadPage /></AdminAccessRoute></Auth>} />
            <Route path="/maps" element={<Auth><AdminAccessRoute><Maps /></AdminAccessRoute></Auth>} />
            <Route path="/maps/recent" element={<Auth><AdminAccessRoute><MapsRecent /></AdminAccessRoute></Auth>} />
            <Route path="/maps/sold-projects" element={<Auth><AdminAccessRoute><Maps /></AdminAccessRoute></Auth>} />
            <Route path="/benbox" element={<Navigate to="/maps" replace />} />
            <Route path="/faq" element={<Navigate to="/maps" replace />} />
            <Route path="/sandpit" element={<Auth><SandpitAccessRoute><Sandpit /></SandpitAccessRoute></Auth>} />
            <Route path="/approve-concept/:projectId" element={<ApproveConcept />} />
            <Route path="/colours-portal/:projectId" element={<ColoursPortal />} />
            <Route path="/3d-vis-portal/:projectId" element={<ThreeDVisPortal />} />
            <Route path="/concept-client" element={<ConceptClientView />} />
            <Route path="/portal" element={<Auth><PortalProjects /></Auth>} />
            <Route path="/portal/projects/:token" element={<Auth><ProjectPage /></Auth>} />
          </>
        )}
      </Routes>
      </EmailSendOverlayProvider>
      </AppBootstrap>
      </UiThemeProvider>
    </BrowserRouter>
  );
}
