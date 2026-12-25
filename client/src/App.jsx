import { useEffect, lazy, Suspense } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { useAppStore } from "./store/useAppStore.js";
import { AppShell } from "./components/layout/AppShell.jsx";
import LandingPage from "./pages/LandingPage.jsx";

const AuthPage = lazy(() => import("./pages/AuthPage.jsx"));
const DashboardPage = lazy(() => import("./pages/DashboardPage.jsx"));
const ChallengesPage = lazy(() => import("./pages/ChallengesPage.jsx"));
const ChallengeBuilderPage = lazy(() => import("./pages/ChallengeBuilderPage.jsx"));
const ChallengeForgePage = lazy(() => import("./pages/ChallengeForgePage.jsx"));
const ChallengeDetailPage = lazy(() => import("./pages/ChallengeDetailPage.jsx"));
const SubmissionsPage = lazy(() => import("./pages/SubmissionsPage.jsx"));
const CompareSubmissionsPage = lazy(() => import("./pages/CompareSubmissionsPage.jsx"));
const SubmissionReviewPage = lazy(() => import("./pages/SubmissionReviewPage.jsx"));
const AnalyticsPage = lazy(() => import("./pages/AnalyticsPage.jsx"));
const BiasShieldPage = lazy(() => import("./pages/BiasShieldPage.jsx"));
const TeamPage = lazy(() => import("./pages/TeamPage.jsx"));
const SettingsPage = lazy(() => import("./pages/SettingsPage.jsx"));
const IntegrationsPage = lazy(() => import("./pages/IntegrationsPage.jsx"));
const CandidatePortalPage = lazy(() => import("./pages/CandidatePortalPage.jsx"));

function Protected({ children }) {
  const { user, authLoading } = useAppStore();
  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#131620] flex items-center justify-center text-sm text-slate-400">
        Initializing CodeHire Intelligence...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <AppShell>{children}</AppShell>;
}

export default function App() {
  const hydrateSession = useAppStore((s) => s.hydrateSession);

  useEffect(() => {
    hydrateSession();
  }, [hydrateSession]);

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#131620] flex items-center justify-center text-sm text-slate-400">
          Loading studio...
        </div>
      }
    >
      <Routes>
        {/* Marketing & Auth */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<AuthPage />} />
        <Route path="/signup" element={<AuthPage />} />
        <Route path="/forgot-password" element={<AuthPage />} />
        <Route path="/reset-password/:token" element={<AuthPage />} />

        {/* Zero-Registration Candidate Challenge Portal */}
        <Route path="/c/:code" element={<CandidatePortalPage />} />

        {/* Authenticated Department-Aware Workspace */}
        <Route path="/dashboard" element={<Protected><DashboardPage /></Protected>} />
        <Route path="/challenges" element={<Protected><ChallengesPage /></Protected>} />
        <Route path="/challenges/new" element={<Protected><ChallengeBuilderPage /></Protected>} />
        <Route path="/challenges/forge" element={<Protected><ChallengeForgePage /></Protected>} />
        <Route path="/challenges/:id/edit" element={<Protected><ChallengeBuilderPage /></Protected>} />
        <Route path="/challenges/:id" element={<Protected><ChallengeDetailPage /></Protected>} />
        <Route path="/submissions" element={<Protected><SubmissionsPage /></Protected>} />
        <Route path="/submissions/compare" element={<Protected><CompareSubmissionsPage /></Protected>} />
        <Route path="/submissions/:id" element={<Protected><SubmissionReviewPage /></Protected>} />
        <Route path="/submissions/:id/ai" element={<Protected><SubmissionReviewPage /></Protected>} />
        <Route path="/submissions/:id/dna" element={<Protected><SubmissionReviewPage /></Protected>} />
        <Route path="/analytics" element={<Protected><AnalyticsPage /></Protected>} />
        <Route path="/analytics/talent" element={<Protected><AnalyticsPage /></Protected>} />
        <Route path="/analytics/bias" element={<Protected><BiasShieldPage /></Protected>} />
        <Route path="/team" element={<Protected><TeamPage /></Protected>} />
        <Route path="/settings" element={<Protected><SettingsPage /></Protected>} />
        <Route path="/settings/integrations" element={<Protected><IntegrationsPage /></Protected>} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
