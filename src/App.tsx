import { lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { ThemeProvider } from "next-themes";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { ProjectProvider } from "@/contexts/ProjectContext";
import { QueryPersistence } from "@/lib/query-persist";
import { LanguageProvider } from "@/lib/i18n";
import Index from "./pages/Index";
import ErrorBoundary from "@/components/ErrorBoundary";
import { BoatOnly } from "./components/layout/BoatOnly";

// The public landing page (Index) is the only eagerly-loaded route. Everything
// behind /app plus the standalone pages are split out, so a visitor to the
// marketing site never downloads the authenticated application.
const AppShell = lazy(() => import("@/components/layout/AppShell"));
const Ontology = lazy(() => import("./pages/Ontology"));
const Sardinia = lazy(() => import("./pages/Sardinia"));
const ServicePage = lazy(() => import("./pages/ServicePage"));
const NotFound = lazy(() => import("./pages/NotFound"));
const Login = lazy(() => import("./pages/auth/Login"));
const Demo = lazy(() => import("./pages/Demo"));
const AuthCallback = lazy(() => import("./pages/auth/AuthCallback"));
const Dashboard = lazy(() => import("./pages/dashboard/Dashboard"));
const ProjectOverview = lazy(() => import("./pages/project/ProjectOverview"));
const WorkPackageList = lazy(() => import("./pages/work-packages/WorkPackageList"));
const WorkPackageDetail = lazy(() => import("./pages/work-packages/WorkPackageDetail"));
const SchedulePage = lazy(() => import("./pages/schedule/SchedulePage"));
const PartsPage = lazy(() => import("./pages/parts/PartsPage"));
const ModelPage = lazy(() => import("./pages/model/ModelPage"));
const LogbookPage = lazy(() => import("./pages/logbook/LogbookPage"));
const CrewPage = lazy(() => import("./pages/logbook/CrewPage"));
const RestPage = lazy(() => import("./pages/logbook/RestPage"));
const MaintenancePage = lazy(() => import("./pages/logbook/MaintenancePage"));
const OilRecordPage = lazy(() => import("./pages/logbook/OilRecordPage"));
const FinancePage = lazy(() => import("./pages/finance/FinancePage"));
const RevolutCallbackPage = lazy(() => import("./pages/finance/RevolutCallbackPage"));
const PaymentsPage = lazy(() => import("./pages/payments/PaymentsPage"));
const TechLogPage = lazy(() => import("./pages/techlog/TechLogPage"));
const PartsImportPage = lazy(() => import("./pages/parts/PartsImportPage"));
const InspectionList = lazy(() => import("./pages/inspections/InspectionList"));
const DefectList = lazy(() => import("./pages/defects/DefectList"));
const DefectDetail = lazy(() => import("./pages/defects/DefectDetail"));
const ChangeOrderList = lazy(() => import("./pages/change-orders/ChangeOrderList"));
const ChangeOrderDetail = lazy(() => import("./pages/change-orders/ChangeOrderDetail"));
const ApprovalQueue = lazy(() => import("./pages/approvals/ApprovalQueue"));
const DocumentLibrary = lazy(() => import("./pages/documents/DocumentLibrary"));
const TeamView = lazy(() => import("./pages/team/TeamView"));
const MessagesPage = lazy(() => import("./pages/messages/MessagesPage"));
const MyActionItems = lazy(() => import("./pages/actions/MyActionItems"));
const AgentConsole = lazy(() => import("./pages/agent/AgentConsole"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Project data changes on human timescales and realtime sync pushes its
      // own invalidations, so don't refetch on every window focus.
      staleTime: 60_000,
      refetchOnWindowFocus: false,
      retry: 1,
      // Keep what was read for as long as the device keeps its saved copy
      // (14 days, query-cache-store.ts). React Query's default drops a query
      // no screen has used for five minutes, and the next save then
      // overwrote the kept copy without it: offline, the device held only
      // the last few minutes of reading, not the boat's record.
      gcTime: 14 * 86_400_000,
    },
    mutations: {
      // A write runs even when the browser says it is offline. React Query's
      // default parks it in memory until the signal returns: the button
      // spins, and closing the app loses it. Now it either goes to the
      // outbox (refit and logbook writes) or fails at once with "No signal",
      // so nothing looks saved that is not.
      networkMode: 'always',
    },
  },
});

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  if (isLoading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <AppShell>{children}</AppShell>;
}

// Providers and routes are split from the router so the build-time prerender
// (src/entry-server.tsx) renders the same tree inside a StaticRouter, and the
// browser hydrates it inside a BrowserRouter. The markup must match.
export const AppProviders = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem>
      <LanguageProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <AuthProvider>
          {/* Project selection depends on who is signed in, so it nests inside
              auth. Language does not depend on either, and wraps both so the
              public pages can translate too. */}
          {/* The last-read data, restored from this device before the pages
              render, so the logbook opens without signal. */}
          <QueryPersistence>
          <ProjectProvider>
            {children}
          </ProjectProvider>
          </QueryPersistence>
        </AuthProvider>
      </TooltipProvider>
      </LanguageProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export const AppRoutes = () => (
            <>
            {/* Last resort for anything outside the app shell (public pages,
                sign-in). Pages inside the shell have their own boundary. */}
            <ErrorBoundary fullScreen>
            <Suspense fallback={null}>
              <Routes>
                <Route path="/" element={<Index />} />
                <Route path="/ontology" element={<Ontology />} />
                <Route path="/sardinia" element={<Sardinia />} />
                {/* Service and case-study pages: copy in src/content/servicePages.ts,
                    head tags and draft status in src/seo/pages.json. */}
                <Route path="/refit-management" element={<ServicePage path="/refit-management" />} />
                <Route path="/engineering" element={<ServicePage path="/engineering" />} />
                <Route path="/cfd" element={<ServicePage path="/cfd" />} />
                <Route path="/work/j-class-rigging-refit" element={<ServicePage path="/work/j-class-rigging-refit" />} />
                <Route path="/login" element={<Login />} />
                <Route path="/demo" element={<Demo />} />
                <Route path="/auth/callback" element={<AuthCallback />} />
                <Route path="/app" element={<Navigate to="/app/dashboard" replace />} />
                <Route path="/app/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
                <Route path="/app/project" element={<ProtectedRoute><ProjectOverview /></ProtectedRoute>} />
                <Route path="/app/work-packages" element={<ProtectedRoute><WorkPackageList /></ProtectedRoute>} />
                <Route path="/app/work-packages/:id" element={<ProtectedRoute><WorkPackageDetail /></ProtectedRoute>} />
                <Route path="/app/schedule" element={<ProtectedRoute><SchedulePage /></ProtectedRoute>} />
                <Route path="/app/model" element={<ProtectedRoute><ModelPage /></ProtectedRoute>} />
                <Route path="/app/logbook" element={<ProtectedRoute><BoatOnly><LogbookPage /></BoatOnly></ProtectedRoute>} />
                <Route path="/app/crew" element={<ProtectedRoute><BoatOnly><CrewPage /></BoatOnly></ProtectedRoute>} />
                <Route path="/app/rest" element={<ProtectedRoute><BoatOnly><RestPage /></BoatOnly></ProtectedRoute>} />
                <Route path="/app/maintenance" element={<ProtectedRoute><MaintenancePage /></ProtectedRoute>} />
                <Route path="/app/oil-record" element={<ProtectedRoute><BoatOnly><OilRecordPage /></BoatOnly></ProtectedRoute>} />
                <Route path="/app/finance" element={<ProtectedRoute><FinancePage /></ProtectedRoute>} />
                <Route path="/app/finance/revolut" element={<ProtectedRoute><RevolutCallbackPage /></ProtectedRoute>} />
                <Route path="/app/payments" element={<ProtectedRoute><PaymentsPage /></ProtectedRoute>} />
                <Route path="/app/tech-log" element={<ProtectedRoute><TechLogPage /></ProtectedRoute>} />
                <Route path="/app/parts" element={<ProtectedRoute><PartsPage /></ProtectedRoute>} />
                <Route path="/app/parts/import" element={<ProtectedRoute><PartsImportPage /></ProtectedRoute>} />
                <Route path="/app/parts/import/:importId" element={<ProtectedRoute><PartsImportPage /></ProtectedRoute>} />
                <Route path="/app/inspections" element={<ProtectedRoute><InspectionList /></ProtectedRoute>} />
                <Route path="/app/defects" element={<ProtectedRoute><DefectList /></ProtectedRoute>} />
                <Route path="/app/defects/:id" element={<ProtectedRoute><DefectDetail /></ProtectedRoute>} />
                <Route path="/app/change-orders" element={<ProtectedRoute><ChangeOrderList /></ProtectedRoute>} />
                <Route path="/app/change-orders/:id" element={<ProtectedRoute><ChangeOrderDetail /></ProtectedRoute>} />
                <Route path="/app/approvals" element={<ProtectedRoute><ApprovalQueue /></ProtectedRoute>} />
                <Route path="/app/documents" element={<ProtectedRoute><DocumentLibrary /></ProtectedRoute>} />
                <Route path="/app/team" element={<ProtectedRoute><TeamView /></ProtectedRoute>} />
                <Route path="/app/messages" element={<ProtectedRoute><MessagesPage /></ProtectedRoute>} />
                <Route path="/app/action-items" element={<ProtectedRoute><MyActionItems /></ProtectedRoute>} />
                <Route path="/app/agent" element={<ProtectedRoute><AgentConsole /></ProtectedRoute>} />
                {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
            </ErrorBoundary>
            </>
);

const App = () => (
  <AppProviders>
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  </AppProviders>
);

export default App;
