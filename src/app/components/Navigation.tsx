import { Link, useLocation, useNavigate } from 'react-router';
import { Home, Database, Fish, AlertTriangle, CheckCircle, Menu, LogOut, User, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from './ui/button';
import {
  getAssignedMunicipalityIds,
  getCurrentUser,
  loadAlerts,
  loadCages,
  loadFarms,
  logout,
} from '../lib/storage';
import { Tooltip, TooltipTrigger, TooltipContent } from './ui/tooltip';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';
import logoImage from 'figma:asset/01132dc76441486a9bb1848753657ca515e38521.png';
import {
  CALAMITY_ALERT_PARAMETER,
  parseCalamityReport,
} from '../lib/calamity';

export function Navigation() {
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showLogoutDialog, setShowLogoutDialog] = useState(false);
  const [pendingValidationCount, setPendingValidationCount] = useState(0);
  const [pendingCalamityCount, setPendingCalamityCount] = useState(0);
  const currentUser = getCurrentUser();

  useEffect(() => {
    const updatePendingValidationCount = () => {
      if (currentUser?.role !== 'validator') {
        setPendingValidationCount(0);
        setPendingCalamityCount(0);
        return;
      }

      const farms = loadFarms();
      const assignedMunicipalityIds = getAssignedMunicipalityIds(
        currentUser,
        farms,
      );
      const visibleFarmIds = new Set(
        farms
          .filter((farm) =>
            assignedMunicipalityIds.includes(farm.municipalityId),
          )
          .map((farm) => farm.id),
      );
      const visibleCageIds = new Set(
        loadCages()
          .filter((cage) => visibleFarmIds.has(cage.farmId))
          .map((cage) => cage.id),
      );

      const visibleAlerts = loadAlerts().filter((alert) =>
        visibleCageIds.has(alert.cageId),
      );
      setPendingValidationCount(
        visibleAlerts.filter(
          (alert) =>
            alert.status === 'active' &&
            ['culture_unit_validation', 'restock_validation'].includes(
              alert.parameter || '',
            ),
        ).length,
      );
      setPendingCalamityCount(
        visibleAlerts.filter(
          (alert) =>
            alert.parameter === CALAMITY_ALERT_PARAMETER &&
            (parseCalamityReport(alert)?.validationStatus ?? 'pending') ===
              'pending',
        ).length,
      );
    };

    updatePendingValidationCount();
    window.addEventListener(
      'fins:alerts-changed',
      updatePendingValidationCount,
    );
    return () =>
      window.removeEventListener(
        'fins:alerts-changed',
        updatePendingValidationCount,
      );
  }, [currentUser?.id, location.pathname]);

  const handleLogoutClick = () => {
    setShowLogoutDialog(true);
  };

  const confirmLogout = () => {
    logout();
    setShowLogoutDialog(false);
    navigate('/login');
  };

  const isActive = (path: string) => {
    if (path === '/') {
      return location.pathname === '/';
    }
    return location.pathname.startsWith(path);
  };

  const allNavItems = [
    { path: '/', label: 'Dashboard', icon: Home, roles: ['admin'], tooltip: 'Overview of all culture units, harvest stats, and owner summary' },
    { path: '/validation', label: 'Validation', icon: CheckCircle, roles: ['validator'], tooltip: 'Review pending culture-unit data submissions' },
    { path: '/affected-farms', label: 'Affected Farms', icon: AlertTriangle, roles: ['validator'], tooltip: 'Validate culture-unit calamity reports and review estimated fish losses' },
    {
      path: currentUser?.role === 'admin' ? '/farms' : '/my-farms',
      label: 'Farms',
      icon: Database,
      roles: ['admin', 'encoder'],
      tooltip: currentUser?.role === 'admin'
        ? 'Browse and manage all registered aquaculture farms by province and municipality'
        : 'View and manage your assigned farms and culture units',
    },
    { path: '/fish-management', label: 'Fish Management', icon: Fish, roles: ['encoder'], tooltip: 'Manage fish species records, mortality rates, growth data, and price levels' },
    { path: '/user-management', label: 'User Management', icon: Users, roles: ['admin', 'validator'], tooltip: currentUser?.role === 'admin' ? 'Create and manage Validator accounts' : 'Create and manage Encoder accounts for your municipality' },
    { path: '/alerts', label: 'Alerts', icon: AlertTriangle, roles: ['admin'], tooltip: 'Monitor active water quality, fish health, and calamity alerts' },
  ];

  const navItems = allNavItems.filter((item) =>
    currentUser ? item.roles.includes(currentUser.role) : true
  );

  return (
    <nav className="sticky top-0 z-50 border-b border-brand-100 bg-white/90 shadow-[0_1px_18px_rgba(4,99,202,0.12)] backdrop-blur-xl">
      <div className="max-w-7xl mx-auto px-4">
        <div className="flex items-center justify-between h-16">
          <Link
            to={
              currentUser?.role === 'admin'
                ? '/'
                : currentUser?.role === 'validator'
                  ? '/validation'
                  : '/my-farms'
            }
            className="flex items-center gap-2 text-brand-950"
          >
            <img src={logoImage} alt="FINS Logo" className="w-10 h-10 object-contain" />
            <span className="text-xl font-semibold hidden sm:block">FINS</span>
          </Link>

          {/* Desktop Navigation */}
          <div className="hidden md:flex items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Tooltip key={item.path}>
                  <TooltipTrigger asChild>
                    <Link
                      to={item.path}
                      className={`flex items-center gap-2 px-4 py-2 rounded-md transition-colors ${
                        isActive(item.path)
                          ? 'border border-[#e2c46f]/60 bg-gradient-to-r from-brand-100 to-[#fff9e8] text-brand-800 shadow-sm'
                          : 'text-slate-600 hover:bg-brand-50 hover:text-brand-700'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                      {item.path === '/validation' &&
                        pendingValidationCount > 0 && (
                          <span className="inline-flex min-w-5 h-5 items-center justify-center rounded-full bg-rose-600 px-1.5 text-xs font-semibold text-white">
                            {pendingValidationCount}
                          </span>
                        )}
                      {item.path === '/affected-farms' &&
                        pendingCalamityCount > 0 && (
                          <span className="inline-flex min-w-5 h-5 items-center justify-center rounded-full bg-rose-600 px-1.5 text-xs font-semibold text-white">
                            {pendingCalamityCount}
                          </span>
                        )}
                    </Link>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">{item.tooltip}</TooltipContent>
                </Tooltip>
              );
            })}

            {/* User Info & Logout */}
            <div className="flex items-center gap-2 ml-2 pl-2 border-l">
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="text-sm text-gray-600 cursor-default select-none">
                    <span className="hidden lg:inline">{currentUser?.username}</span>
                    <span className="lg:hidden">
                      <User className="w-4 h-4" />
                    </span>
                  </span>
                </TooltipTrigger>
                <TooltipContent side="bottom">
                  Logged in as <strong>{currentUser?.username}</strong> · Role: {currentUser?.role}
                </TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleLogoutClick}
                    className="text-gray-600 hover:text-rose-600 hover:border-rose-600"
                  >
                    <LogOut className="w-4 h-4 mr-1" />
                    Logout
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">Sign out of your FINS account</TooltipContent>
              </Tooltip>
            </div>
          </div>

          {/* Mobile Menu Button */}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="md:hidden"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              >
                <Menu className="w-5 h-5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">Open navigation menu</TooltipContent>
          </Tooltip>
        </div>

        {/* Mobile Navigation */}
        {mobileMenuOpen && (
          <div className="md:hidden py-4 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-md transition-colors ${
                    isActive(item.path)
                      ? 'border border-[#e2c46f]/60 bg-gradient-to-r from-brand-100 to-[#fff9e8] text-brand-800 shadow-sm'
                      : 'text-slate-600 hover:bg-brand-50 hover:text-brand-700'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                  {item.path === '/validation' &&
                    pendingValidationCount > 0 && (
                      <span className="ml-auto inline-flex min-w-5 h-5 items-center justify-center rounded-full bg-rose-600 px-1.5 text-xs font-semibold text-white">
                        {pendingValidationCount}
                      </span>
                    )}
                  {item.path === '/affected-farms' &&
                    pendingCalamityCount > 0 && (
                      <span className="ml-auto inline-flex min-w-5 h-5 items-center justify-center rounded-full bg-rose-600 px-1.5 text-xs font-semibold text-white">
                        {pendingCalamityCount}
                      </span>
                    )}
                </Link>
              );
            })}

            {/* User Info & Logout in Mobile */}
            <div className="border-t mt-4 pt-4 px-4">
              <div className="mb-2 text-sm">
                <p className="font-medium text-gray-900">{currentUser?.username}</p>
                <p className="text-xs text-gray-500 capitalize">{currentUser?.role}</p>
              </div>
              <Button
                variant="ghost"
                className="w-full justify-start text-gray-600 hover:bg-[#f8fcff]"
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleLogoutClick();
                }}
              >
                <LogOut className="w-4 h-4 mr-2" />
                Logout
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Logout Confirmation Dialog */}
      <Dialog open={showLogoutDialog} onOpenChange={setShowLogoutDialog}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Confirm Logout</DialogTitle>
            <DialogDescription>
              Are you sure you want to log out of your account?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowLogoutDialog(false)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={confirmLogout}
            >
              <LogOut className="w-4 h-4 mr-2" />
              Logout
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </nav>
  );
}
