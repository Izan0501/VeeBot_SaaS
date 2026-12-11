import React, { useState, lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useHashScroll } from './hooks/useHashScroll';
import { Toaster, ToastBar, toast } from 'react-hot-toast';
import { MotionConfig, LazyMotion, domAnimation } from 'framer-motion';

// --- IMPORTS DE CONTEXTO ---
import { useAuth } from './context/AuthContext';

// --- DOMAIN UTILS ---
import { getTenantOrigin } from './utils/domain';

// --- IMPORTS DE UTILS & COMMON ---
import ScrollToTop from './components/common/ScrollToTop';
import PremiumLock from './components/common/PremiumLock';
import VeeSpinner from './components/common/VeeSpinner';

// --- LANDING (carga inicial: es la ruta pública principal) ---
import LandingLayout from './layouts/LandingLayout';
import LandingPage from './pages/LandingPage';

// --- RESTO DE RUTAS: un chunk por página, para que la landing no cargue el dashboard ---
const ProtectedLayout = lazy(() => import('./layouts/ProtectedLayout'));
const SimpleLayout = lazy(() => import('./layouts/SimpleLayout'));

const Dashboard = lazy(() => import('./pages/Dashboard'));
const Analytics = lazy(() => import('./pages/Analytics'));
const Settings = lazy(() => import('./pages/Settings'));
const DigitalTwin = lazy(() => import('./pages/DigitalTwin'));
const ImportData = lazy(() => import('./pages/ImportData'));
const EmailTemplates = lazy(() => import('./pages/EmailTemplates'));
const Comparator = lazy(() => import('./pages/Comparator'));
const DataExport = lazy(() => import('./pages/DataExport'));
const Upgrade = lazy(() => import('./pages/Upgrade'));

const Login = lazy(() => import('./pages/Login'));
const AuthHandoff = lazy(() => import('./pages/AuthHandoff'));
const Onboarding = lazy(() => import('./pages/Onboarding'));
const Contact = lazy(() => import('./pages/Contact'));
const Faq = lazy(() => import('./pages/Faq'));
const Terms = lazy(() => import('./pages/Terms'));
const Privacy = lazy(() => import('./pages/Privacy'));

// Banco de pruebas del motor 3D de la landing: solo existe en desarrollo (no entra al build).
const EngineLab = import.meta.env.DEV ? lazy(() => import('./landing/dev/EngineLab')) : null;

// Mientras llega el chunk de una ruta: el mismo spinner de pantalla completa que usa la app.
const RouteFallback = () => (
  <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
    <VeeSpinner size={40} />
  </div>
);

function App() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const { user } = useAuth();

  // Scroll to hash-targeted section after cross-page navigation
  // (e.g. clicking a Navbar anchor from /login → /#pricing)
  useHashScroll();

  // Verificación segura de rol (Fallback a false si no hay user)
  const isPremium = ['Premium', 'Agency', 'Agency Pro'].includes(user?.role);

  return (
    <>
      <ScrollToTop />

      <Toaster
        position="top-center"
        gutter={10}
        containerStyle={{ top: 20 }}
        toastOptions={{
          duration: 2000,
          success: { duration: 2000 },
          error: { duration: 2000 },
          loading: { duration: Infinity },
        }}
      />

      <MotionConfig reducedMotion="user">
        <LazyMotion features={domAnimation}>
          <Suspense fallback={<RouteFallback />}>
          <Routes>

          {/* =================================================================
              1. ZONA PÚBLICA (LandingLayout -> Navbar + Footer)
             ================================================================= */}
          <Route path="/" element={
            <LandingLayout>
              <LandingPage />
            </LandingLayout>
          } />

          {/* =================================================================
              2. ZONA STANDALONE (SimpleLayout -> Lienzo Limpio)
             ================================================================= */}
          {/* /login: if user is already authenticated, send them to the right place.
              IMPORTANT: must redirect tenant users to their SUBDOMAIN, not root /dashboard.
              Sending a tenant user to root /dashboard causes the ghost-session loop:
                1. AuthContext reads cookie at root
                2. App.jsx sends to /dashboard (root)
                3. ProtectedLayout has no subdomain → shows default branding or re-redirects */}
          <Route path="/login" element={
            <LoginGate>
              <SimpleLayout><Login /></SimpleLayout>
            </LoginGate>
          } />

          {/* /register is deprecated — redirects to the OOBE Wizard */}
          <Route path="/register" element={<Navigate to="/onboarding" replace />} />

          {/* /auth/handoff — Token Handoff endpoint (cross-origin SSO).
              Receives the JWT as a URL param from root login/onboarding,
              writes it to subdomain localStorage, then redirects to /dashboard.
              Must be PUBLIC (no auth guard) since the user has no token yet
              at the moment this route is hit. */}
          <Route path="/auth/handoff" element={<AuthHandoff />} />

          <Route path="/onboarding" element={
            user ? <Navigate to="/dashboard" replace /> : (
              <Onboarding />
            )
          } />

          {/* Páginas Legales/Soporte (Versión Pública) */}
          <Route path="/contact" element={<SimpleLayout><Contact isPublic={true} /></SimpleLayout>} />
          <Route path="/faq" element={<SimpleLayout><Faq isPublic={true} /></SimpleLayout>} />
          <Route path="/terms" element={<SimpleLayout><Terms isPublic={true} /></SimpleLayout>} />
          <Route path="/privacy" element={<SimpleLayout><Privacy isPublic={true} /></SimpleLayout>} />

          {/* =================================================================
              3. ZONA PRIVADA (ProtectedLayout -> Auth Guard + Sidebar)
             ================================================================= */}

          {/* Core */}
          <Route path="/dashboard" element={
            <ProtectedLayout isModalOpen={isModalOpen} setIsModalOpen={setIsModalOpen}>
              <Dashboard setIsModalOpen={setIsModalOpen} />
            </ProtectedLayout>
          } />

          {/* Features Gratuitas / Core */}
          <Route path="/digital-twin" element={
            <ProtectedLayout isModalOpen={isModalOpen} setIsModalOpen={setIsModalOpen}>
              <DigitalTwin />
            </ProtectedLayout>
          } />

          <Route path="/import" element={
            <ProtectedLayout isModalOpen={isModalOpen} setIsModalOpen={setIsModalOpen}>
              <ImportData />
            </ProtectedLayout>
          } />

          {/* ✅ AHORA ES GRATIS (Movido aquí y sin el check isPremium) */}
          <Route path="/export" element={
            <ProtectedLayout isModalOpen={isModalOpen} setIsModalOpen={setIsModalOpen}>
              <DataExport />
            </ProtectedLayout>
          } />

          <Route path="/settings" element={
            <ProtectedLayout isModalOpen={isModalOpen} setIsModalOpen={setIsModalOpen}>
              <Settings />
            </ProtectedLayout>
          } />

          <Route path="/upgrade" element={
            <ProtectedLayout isModalOpen={isModalOpen} setIsModalOpen={setIsModalOpen}>
              <Upgrade />
            </ProtectedLayout>
          } />

          {/* Features Premium (Con Lock) */}
          <Route path="/analytics" element={
            <ProtectedLayout isModalOpen={isModalOpen} setIsModalOpen={setIsModalOpen}>
              {isPremium ? <Analytics /> : <PremiumLock icon="📊" title="Analíticas Avanzadas" description="Visualiza métricas clave de tu proceso de selección." />}
            </ProtectedLayout>
          } />

          <Route path="/emails" element={
            <ProtectedLayout isModalOpen={isModalOpen} setIsModalOpen={setIsModalOpen}>
              {isPremium ? <EmailTemplates /> : <PremiumLock icon="✉️" title="Email Automation" description="Contacta candidatos masivamente con un clic." />}
            </ProtectedLayout>
          } />

          <Route path="/comparator" element={
            <ProtectedLayout isModalOpen={isModalOpen} setIsModalOpen={setIsModalOpen}>
              {isPremium ? <Comparator /> : <PremiumLock icon="⚔️" title="Versus AI" description="Comparación técnica 1vs1 detallada." />}
            </ProtectedLayout>
          } />

          {/* Páginas Legales/Soporte (Versión Interna Dashboard - Sidebar visible) */}
          <Route path="/dashboard/faq" element={<ProtectedLayout isModalOpen={isModalOpen} setIsModalOpen={setIsModalOpen}><Faq isPublic={false} /></ProtectedLayout>} />
          <Route path="/dashboard/contact" element={<ProtectedLayout isModalOpen={isModalOpen} setIsModalOpen={setIsModalOpen}><Contact isPublic={false} /></ProtectedLayout>} />
          <Route path="/dashboard/terms" element={<ProtectedLayout isModalOpen={isModalOpen} setIsModalOpen={setIsModalOpen}><Terms isPublic={false} /></ProtectedLayout>} />
          <Route path="/dashboard/privacy" element={<ProtectedLayout isModalOpen={isModalOpen} setIsModalOpen={setIsModalOpen}><Privacy isPublic={false} /></ProtectedLayout>} />

          {EngineLab && <Route path="/__engine" element={<EngineLab />} />}

          {/* Fallback 404 */}
          <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </Suspense>
        </LazyMotion>
      </MotionConfig>
    </>
  );
}

export default App;

// ─── LoginGate ────────────────────────────────────────────────────────────────
// Handles the authenticated redirect from /login correctly:
//   - User has tenant  → hard redirect to subdomain dashboard (cross-origin)
//   - User has no tenant → soft navigate to /dashboard (same-origin)
//   - No user          → render children (show the login form)
//
// This component is defined OUTSIDE App to satisfy `rerender-no-inline-components`
// and to prevent it from re-creating on every App render.
function LoginGate({ children }) {
  const { user, loading } = useAuth();

  // While AuthContext is resolving the token, render nothing to prevent flash
  if (loading) return null;

  if (user) {
    const subdomain = user?.tenant_config?.subdomain;
    if (subdomain) {
      // Cross-origin redirect — must be a hard navigation, not React Router
      // Use useEffect to avoid render-phase side effects (React strict mode safe)
      // Per `rendering-hydration-no-flicker`: immediate imperative redirect
      window.location.replace(`${getTenantOrigin(subdomain)}/dashboard`);
      // Return null while browser processes the redirect
      return null;
    }
    // No tenant (platform super-admin) — safe to stay at root
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}