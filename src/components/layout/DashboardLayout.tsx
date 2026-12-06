import { LEGAL_URLS } from '../../lib/legalUrls';
import { useState, useEffect } from 'react';
import { SupportSessionBanner } from '../support/SupportSessionBanner';
import { Outlet, Navigate, useLocation } from 'react-router-dom';
import { Menu } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Sidebar } from './Sidebar';
import { GlobalSearchBar } from './GlobalSearchBar';
import { PermissionNotice } from '../shared/PermissionNotice';
import { TermsAcceptancePage } from '../../pages/TermsAcceptancePage';
import { tcheckOn, visitorsOnlyPath, visitorsHomeFor } from '../../lib/products';

/** Pages a Super Admin may open (P10). */
const PLATFORM_PATHS = /^\/(platform|profile|legal|settings\/compliance)(\/|$)/;

export function DashboardLayout() {
  const location = useLocation();
  const { user, loading } = useAuth();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('sidebarCollapsed') === 'true');

  // The admin type scale (index.css `html.admin-ui`) applies while the dashboard is mounted —
  // on <html> so modals and tooltips portalled to <body> pick it up too; login keeps its own.
  useEffect(() => {
    document.documentElement.classList.add('admin-ui');
    return () => document.documentElement.classList.remove('admin-ui');
  }, []);

  // Backs the "/" hint shown next to Search in the sidebar — ignored while typing in any field
  // so it doesn't hijack a literal "/" character in, say, a school code or a message draft.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || target?.isContentEditable) return;
      e.preventDefault();
      setSearchOpen(true);
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem('sidebarCollapsed', String(next));
      return next;
    });
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center app-shell">
        <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'STUDENT') return <Navigate to="/login" replace />;
  // P10 (A7.1): the platform operator lives in /platform and cannot open tenant pages (the API
  // refuses them too — server/src/middleware/platformGate.ts).
  if (user.role === 'SUPER_ADMIN' && !PLATFORM_PATHS.test(location.pathname)) return <Navigate to="/platform" replace />;
  // First login of an admin-created account, or the terms changed since it last accepted (QA plan Phase 21):
  // nothing else in the dashboard is reachable until the current terms are accepted.
  if (user.termsRequired) return <TermsAcceptancePage />;
  // Products: a visitors-only organisation (Tcheck off) has only the Visitors and shared pages;
  // the post-login home and any Tcheck link land on its Visitors home instead.
  if (!tcheckOn(user) && !visitorsOnlyPath(location.pathname)) return <Navigate to={visitorsHomeFor(user.role)} replace />;

  // The content's left margin clears the floating sidebar (12px offset + its width + 12px gap).
  // The width depends on the sidebar's state (rail / few pages / full), which it publishes as
  // data attributes — index.css `.app-sidebar ~ .app-main` picks the margin from them.

  return (
    <div className="min-h-screen app-shell transition-[background-color,color] duration-200">
      <Sidebar
        open={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
        collapsed={collapsed}
        onToggleCollapse={toggleCollapsed}
        onOpenSearch={() => setSearchOpen(true)}
      />
      {/* Mobile-only menu trigger — floats over page content instead of living in a persistent
          topbar, since removing that bar (search moved into the sidebar as a modal, see below)
          was the fix for pages' own headers crowding right up against it. */}
      <button
        type="button"
        onClick={() => setMobileNavOpen(true)}
        className="sb-surface sb-focus lg:hidden fixed top-3 left-3 z-20 flex items-center justify-center w-9 h-9 rounded-lg text-[color:var(--sb-text-strong)] cursor-pointer"
        aria-label="Open navigation menu"
      >
        <Menu size={18} />
      </button>
      <GlobalSearchBar open={searchOpen} onClose={() => setSearchOpen(false)} />
      <PermissionNotice />
      <main className={`app-main flex flex-col p-4 pt-16 sm:p-5 sm:pt-16 lg:pt-6 min-h-screen antialiased text-[color:var(--app-text)] dark:text-slate-100 transition-[margin] duration-200`}>
        <div className="flex-1">
          {user.role === 'SUPER_ADMIN' && <SupportSessionBanner />}
          <Outlet />
        </div>
        <DashboardFooter />
      </main>
    </div>
  );
}

function DashboardFooter() {
  const year = new Date().getFullYear();
  return (
    <footer className="mt-auto pt-6 pb-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[0.75rem] text-slate-500 dark:text-slate-500">
      <span>&copy; {year} Tallycheck Ltd. All rights reserved.</span>
      <span className="text-slate-300 dark:text-slate-700">|</span>
      <a href={LEGAL_URLS.privacy} target="_blank" rel="noopener noreferrer" className="hover:text-slate-700 dark:hover:text-slate-300 transition-colors">
        Privacy Policy &#8599;
      </a>
      <span className="text-slate-300 dark:text-slate-700">|</span>
      <a href={LEGAL_URLS.terms} target="_blank" rel="noopener noreferrer" className="hover:text-slate-700 dark:hover:text-slate-300 transition-colors">
        Legal agreement &#8599;
      </a>
    </footer>
  );
}
