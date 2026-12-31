import React from 'react';
import { CaseAccess } from './components/CaseAccess';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { I18nProvider } from './context/I18nContext';
import { AppLayout, PublicLayout } from './components/Layout';
import { HomePage } from './pages/HomePage';
import {
  AboutPage,
  ContactPage,
  FeaturesPage,
  HelpPage,
  HowItWorksPage,
  PrivacyPage,
  TermsPage,
} from './pages/InfoPages';
import { ReferenceDetailPage, ReferencesPage } from './pages/ReferencesPage';
import {
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
  ResetPasswordPage,
  VerifyOtpPage,
} from './pages/AuthPages';
import { DashboardPage } from './pages/DashboardPage';
import {
  CaseOverviewPage,
  CaseQuickPickerPage,
  CasesListPage,
  CreateCasePage,
  MyDocumentsPage,
} from './pages/CasesPages';
import { CaseDocumentsPage } from './pages/CaseDocumentsPage';
import { CaseExtractionPage } from './pages/CaseExtractionPage';
import { CaseComparisonPage } from './pages/CaseComparisonPage';
import { CaseFindingsPage, FindingDetailPage } from './pages/CaseFindingsPage';
import { CasePaymentsPage } from './pages/CasePaymentsPage';
import { CaseReferencesPage } from './pages/CaseReferencesPage';
import { CaseChecklistPage } from './pages/CaseChecklistPage';
import { CaseReportPage } from './pages/CaseReportPage';
import { AskDravyaPage } from './pages/AskDravyaPage';
import { SettingsPage } from './pages/SettingsPage';
import {
  AdminAuditLogsPage,
  AdminDofeMonitoringPage,
  AdminFeedbackPage,
  AdminOverviewPage,
  AdminSourcesPage,
  AdminUsersPage,
} from './pages/AdminPages';

function DofeSearchRedirect() {
  const { search } = useLocation();
  return <Navigate to={`/references${search || ''}`} replace />;
}

function ReferenceLayout() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) return <RequireAuth><AppLayout /></RequireAuth>;
  return <PublicLayout />;
}

function RequireAuth({ children, adminOnly = false }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="p-8 text-center text-[#64748B]">Loading...</div>;
  if (!user) {
    const next = `${location.pathname}${location.search}`;
    return <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />;
  }
  if (user.auth_provider === 'email' && !user.email_verified_at && user.role !== 'admin') {
    return <Navigate to="/verify-otp" state={{ email: user.email }} replace />;
  }
  if (adminOnly && user.role !== 'admin') return <Navigate to="/dashboard" replace />;
  return <React.Fragment key={user.id}>{children}</React.Fragment>;
}

export default function App() {
  return (
    <I18nProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Website */}
            <Route element={<PublicLayout />}>
              <Route path="/" element={<HomePage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/how-it-works" element={<HowItWorksPage />} />
              <Route path="/features" element={<FeaturesPage />} />
              <Route path="/dofe-search" element={<DofeSearchRedirect />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route path="/terms" element={<TermsPage />} />
              <Route path="/help" element={<HelpPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/verify-otp" element={<VerifyOtpPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
            </Route>

            <Route element={<ReferenceLayout />}>
              <Route path="/references" element={<ReferencesPage />} />
              <Route path="/references/:lot" element={<ReferenceDetailPage />} />
            </Route>

            {/* Authenticated Worker Workspace */}
            <Route
              element={
                <RequireAuth>
                  <AppLayout />
                </RequireAuth>
              }
            >
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/cases" element={<CasesListPage />} />
              <Route path="/cases/create" element={<CreateCasePage />} />
              <Route element={<CaseAccess />}>
                <Route path="/cases/:caseId" element={<CaseOverviewPage />} />
                <Route path="/cases/:caseId/documents" element={<CaseDocumentsPage />} />
                <Route path="/cases/:caseId/extraction" element={<CaseExtractionPage />} />
                <Route path="/cases/:caseId/comparison" element={<CaseComparisonPage />} />
                <Route path="/cases/:caseId/findings" element={<CaseFindingsPage />} />
                <Route path="/cases/:caseId/findings/:findingId" element={<FindingDetailPage />} />
                <Route path="/cases/:caseId/references" element={<CaseReferencesPage />} />
                <Route path="/cases/:caseId/payments" element={<CasePaymentsPage />} />
                <Route path="/cases/:caseId/checklist" element={<CaseChecklistPage />} />
                <Route path="/cases/:caseId/report" element={<CaseReportPage />} />
              </Route>
              <Route path="/documents" element={<MyDocumentsPage />} />
              <Route path="/payments" element={<CaseQuickPickerPage title="Recruitment Payments" section="payments" />} />
              <Route path="/checklists" element={<CaseQuickPickerPage title="My Checklists" section="checklist" />} />
              <Route path="/reports" element={<CaseQuickPickerPage title="Reports" section="report" />} />
              <Route path="/ai" element={<AskDravyaPage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>

            {/* Administrator Console */}
            <Route
              element={
                <RequireAuth adminOnly>
                  <AppLayout adminMode />
                </RequireAuth>
              }
            >
              <Route path="/admin" element={<AdminOverviewPage />} />
              <Route path="/admin/dofe-collection" element={<AdminDofeMonitoringPage />} />
              <Route path="/admin/sources" element={<AdminSourcesPage />} />
              <Route path="/admin/users" element={<AdminUsersPage />} />
              <Route path="/admin/feedback" element={<AdminFeedbackPage />} />
              <Route path="/admin/audit-logs" element={<AdminAuditLogsPage />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </I18nProvider>
  );
}
