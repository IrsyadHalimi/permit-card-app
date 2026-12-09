import { useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  CreditCard,
  Database,
  LayoutDashboard,
  LogOut,
  Palette,
  Settings,
} from 'lucide-react';
import { Heading, Skeleton, Text } from './components/atoms';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GlobalSearch } from './components/molecules';
import { AdminSidebar, AdminTopbar } from './components/organisms';
import { AdminTemplate } from './components/templates';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ConfirmProvider, useConfirm } from './context/ConfirmContext';
import { ToastProvider } from './context/ToastContext';
import { usePersistedState } from './hooks/usePersistedState';
import { AdminSettingsPage } from './pages/AdminSettingsPage';
import { CardsPage } from './pages/CardsPage';
import { DashboardPage } from './pages/DashboardPage';
import { LoginPage } from './pages/LoginPage';
import { MastersPage } from './pages/MastersPage';
import { TemplatesPage } from './pages/TemplatesPage';
import { getInitials } from './utils/format';

const PAGE_TITLES = {
  dashboard: {
    title: 'Permit, SIMPER & KIMPER Operations Dashboard',
    subtitle: 'Monitor active issued cards, pending approvals, and expiring permits across operational sites',
  },
  cards: {
    title: 'Permit Cards, SIMPER & KIMPER Issuance',
    subtitle: 'Create Mine Permits, SIMPER, KIMPER & Contractor Cards with employee photo, live preview, and CR80 print',
  },
  templates: {
    title: 'Card Templates & Authorized Units Studio',
    subtitle: 'Customize Front/Back card templates (Portrait/Landscape, colors, safety terms) and authorized vehicle/equipment lists',
  },
  masters: {
    title: 'Operational Sites & Departments',
    subtitle: 'Manage site locations and company departments',
  },
  settings: {
    title: 'Users, Passwords & Dynamic Roles',
    subtitle: 'Manage accounts, reset passwords, and configure dynamic RBAC permissions',
  },
};

function AuthenticatedShell() {
  const { user, logout, hasPermission } = useAuth();
  const confirm = useConfirm();

  const canDashboard =
    hasPermission('dashboard:view') ||
    hasPermission('card:view_all') ||
    hasPermission('card:approve') ||
    hasPermission('card:issue');
  const canCards =
    hasPermission('card:create') ||
    hasPermission('card:view_all') ||
    hasPermission('card:issue') ||
    hasPermission('card:approve');
  const canTemplates = hasPermission('template:manage') || hasPermission('card:view_all');
  const canMasters = hasPermission('master:manage');
  const canSettings = hasPermission('rbac:manage');

  const defaultTab = canDashboard ? 'dashboard' : 'cards';

  const [activeTab, setActiveTab] = usePersistedState('active_tab', defaultTab, 'tab');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [jumpSearch, setJumpSearch] = useState({ tab: '', term: '', nonce: 0 });

  useEffect(() => {
    const allowed = new Set();
    if (canDashboard) allowed.add('dashboard');
    if (canCards) allowed.add('cards');
    if (canTemplates) allowed.add('templates');
    if (canMasters) allowed.add('masters');
    if (canSettings) allowed.add('settings');

    if (allowed.size > 0 && !allowed.has(activeTab)) {
      setActiveTab(defaultTab);
    }
  }, [activeTab, canDashboard, canCards, canTemplates, canMasters, canSettings, defaultTab, setActiveTab]);

  const handleGlobalSearchSelect = (targetTab, searchTerm) => {
    setActiveTab(targetTab);
    setJumpSearch({ tab: targetTab, term: searchTerm, nonce: Date.now() });
  };

  const handleLogout = async () => {
    const ok = await confirm({
      title: 'Sign Out of MinePass?',
      message: 'Are you sure you want to sign out of your Permit & Card Studio account?',
      confirmLabel: 'Sign Out',
      variant: 'danger',
    });
    if (ok) logout();
  };

  const sidebarGroups = useMemo(() => {
    const opsItems = [];
    if (canDashboard) opsItems.push({ key: 'dashboard', label: 'Permit Dashboard', icon: LayoutDashboard });
    if (canCards) opsItems.push({ key: 'cards', label: 'Permit / SIMPER / KIMPER', icon: CreditCard });
    if (canTemplates) opsItems.push({ key: 'templates', label: 'Card Templates & Units', icon: Palette });

    const sysItems = [];
    if (canMasters) sysItems.push({ key: 'masters', label: 'Sites & Departments', icon: Database });
    if (canSettings) sysItems.push({ key: 'settings', label: 'Users & Roles', icon: Settings });
    sysItems.push({ key: 'logout', label: 'Sign Out', icon: LogOut });

    return [
      { title: 'Card & Permit Studio', items: opsItems },
      { title: 'System & Masters', items: sysItems },
    ];
  }, [canDashboard, canCards, canTemplates, canMasters, canSettings]);

  const handleNavSelect = (key) => {
    if (key === 'logout') {
      handleLogout();
      return;
    }
    setActiveTab(key);
  };

  const meta = PAGE_TITLES[activeTab] || PAGE_TITLES.cards;

  return (
    <AdminTemplate
      sidebar={
        <AdminSidebar
          brandName="MinePass"
          brandIcon={BadgeCheck}
          groups={sidebarGroups}
          activeKey={activeTab}
          onSelect={handleNavSelect}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          user={{
            initials: getInitials(user.full_name),
            name: user.full_name,
            role: (user.roles || []).map((r) => r.name).join(', ') || 'Employee',
          }}
        />
      }
      topbar={
        <AdminTopbar
          searchSlot={<GlobalSearch onSelectResult={handleGlobalSearchSelect} />}
          primaryActionLabel="New Card Request"
          onPrimaryAction={() => setActiveTab('cards')}
          onNotificationClick={() => setActiveTab('cards')}
          hasUnreadNotifications={false}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />
      }
      pageHeader={
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Heading as="h1" size="lg">
              {meta.title}
            </Heading>
            <Text size="sm" tone="muted" className="mt-0.5">
              {meta.subtitle}
            </Text>
          </div>
        </div>
      }
    >
      <div key={activeTab} className="page-enter">
        {activeTab === 'dashboard' && <DashboardPage onNavigate={setActiveTab} />}
        {activeTab === 'cards' && (
          <CardsPage
            initialSearch={jumpSearch.tab === 'cards' ? jumpSearch.term : ''}
            searchNonce={jumpSearch.tab === 'cards' ? jumpSearch.nonce : 0}
          />
        )}
        {activeTab === 'templates' && (
          <TemplatesPage
            initialSearch={jumpSearch.tab === 'templates' ? jumpSearch.term : ''}
            searchNonce={jumpSearch.tab === 'templates' ? jumpSearch.nonce : 0}
          />
        )}
        {activeTab === 'masters' && <MastersPage />}
        {activeTab === 'settings' && <AdminSettingsPage />}
      </div>
    </AdminTemplate>
  );
}

function AppGate() {
  const { isAuthenticated, initializing } = useAuth();
  if (initializing) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
        <div className="w-full max-w-[360px] bg-surface shadow-sm p-6 flex flex-col gap-3">
          <Skeleton className="h-6 w-36" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      </div>
    );
  }
  return isAuthenticated ? <AuthenticatedShell /> : <LoginPage />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <ConfirmProvider>
            <AppGate />
          </ConfirmProvider>
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
