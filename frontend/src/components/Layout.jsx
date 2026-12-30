import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import {
  Menu as MenuIcon,
  Close as CloseIcon,
  Dashboard as DashboardIcon,
  ShoppingCart as ShoppingCartIcon,
  QrCode as QrCodeIcon,
  Receipt as ReceiptIcon,
  Assessment as AssessmentIcon,
  Logout as LogoutIcon,
  Security as SecurityIcon,
  ConfirmationNumber as VoucherIcon,
  Factory as FactoryIcon,
  ExpandMore as ExpandMoreIcon,
  ShoppingBag as PurchaseIcon,
  AssignmentReturn as ReturnIcon,
  FactCheck as AuditIcon,
  AccountBalance as LedgerIcon,
} from '@mui/icons-material';

const Layout = () => {
  const { pathname } = useLocation();
  const [isMobile, setIsMobile] = useState(window.innerWidth < 1024);
  const [sidebarOpen, setSidebarOpen] = useState(window.innerWidth >= 1024);
  const [factoryExpanded, setFactoryExpanded] = useState(pathname.startsWith('/factory'));
  const { logout, user } = useAuth();
  const navigate = useNavigate();
  const contentRef = useRef(null);
  const navRef = useRef(null);

  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < 1024;
      setIsMobile(mobile);
      setSidebarOpen(window.innerWidth >= 1024); // always open when width >= 768 (desktop/tablet)
    };

    window.addEventListener('resize', handleResize);
    handleResize(); // run once on mount

    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (contentRef.current) contentRef.current.scrollTop = 0;
    if (navRef.current) navRef.current.scrollTop = 0;
    setFactoryExpanded(pathname.startsWith('/factory'));
  }, [pathname]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const navItems = [
    { label: 'Dashboard', icon: <DashboardIcon />, path: '/' },
    { label: 'Products', icon: <ShoppingCartIcon />, path: '/products' },
    // { label: 'Scanner', icon: <QrCodeIcon />, path: '/scanner' },
    { label: 'Transactions', icon: <ReceiptIcon />, path: '/transactions' },
    { label: 'Voucher', icon: <VoucherIcon />, path: '/vouchers' },
    { label: 'Factory', icon: <FactoryIcon />, path: '/factory' },
    { label: 'Stock Audit', icon: <AuditIcon />, path: '/stock-audits' },
    { label: 'Ledger', icon: <LedgerIcon />, path: '/ledger' },
    { label: 'Reports', icon: <AssessmentIcon />, path: '/reports' },
  ];

  return (
    <div className="flex h-screen h-[100dvh] w-full overflow-hidden bg-off-white">
      {isMobile && sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[1px]"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <div
        className={`fixed inset-y-0 left-0 z-50 flex h-screen h-[100dvh] w-56 flex-col overflow-hidden bg-matte-black text-white shadow-xl transition-transform duration-300 lg:sticky lg:top-0 lg:z-auto lg:h-screen lg:h-[100dvh] lg:shrink-0 lg:translate-x-0 lg:shadow-none ${
          sidebarOpen || !isMobile ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-3 md:p-4 border-b border-gray-700 flex items-center justify-between flex-shrink-0">
          {sidebarOpen && (
            <div className="flex flex-col">
              <span className="text-sm md:text-lg">
                Welcome,
              </span>

              <span className="text-lg md:text-2xl font-semibold">
                {user?.name}
              </span>
            </div>            
          )}
          {sidebarOpen && isMobile && (
            <button
              onClick={() => setSidebarOpen(false)}
              className="p-2 hover:bg-gray-700 rounded-lg transition ml-auto"
            >
              <CloseIcon className="text-sm md:text-base" />
            </button>
          )}
        </div>

        <nav ref={navRef} className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          <div className="space-y-1 p-2 md:space-y-2 md:p-4">
            {navItems.map((item) => item.path === '/factory' ? (
              <div key={item.path}>
                <button
                  type="button"
                  aria-expanded={factoryExpanded}
                  aria-controls="factory-navigation"
                  onClick={() => setFactoryExpanded((expanded) => !expanded)}
                  className={`flex w-full items-center gap-3 rounded-lg p-2 text-left text-xs transition hover:bg-gray-700 md:gap-4 md:p-3 md:text-sm ${pathname.startsWith('/factory') ? 'bg-gray-700' : ''}`}
                >
                  <span className="shrink-0 text-gold text-sm md:text-lg">{item.icon}</span>
                  {sidebarOpen && <><span className="flex-1">Factory</span>
                    <ExpandMoreIcon className={`transition-transform ${factoryExpanded ? 'rotate-180' : ''}`} fontSize="small" /></>}
                </button>
                {factoryExpanded && sidebarOpen && <div id="factory-navigation" className="ml-5 mt-1 space-y-1 border-l border-gray-600 pl-3">
                  {[
                    { label: 'Purchase', path: '/factory/purchases', icon: <PurchaseIcon fontSize="small" />, active: pathname.startsWith('/factory/purchases') },
                    { label: 'Return', path: '/factory/returns', icon: <ReturnIcon fontSize="small" />, active: pathname.startsWith('/factory') && !pathname.startsWith('/factory/purchases') },
                  ].map((entry) => <Link key={entry.path} to={entry.path}
                    aria-current={entry.active ? 'page' : undefined}
                    onClick={() => isMobile && setSidebarOpen(false)}
                    className={`flex items-center gap-2 rounded-lg px-2 py-2 text-xs transition hover:bg-gray-700 md:text-sm ${entry.active ? 'bg-gray-700 text-gold' : ''}`}>
                    <span className="shrink-0 text-gold">{entry.icon}</span><span>{entry.label}</span>
                  </Link>)}
                </div>}
              </div>
            ) : (
              <Link
                key={item.path}
                to={item.path}
                onClick={() => isMobile && setSidebarOpen(false)}
                className="flex items-center space-x-3 rounded-lg p-2 text-xs transition hover:bg-gray-700 md:space-x-4 md:p-3 md:text-sm"
              >
                <span className="flex-shrink-0 text-gold text-sm md:text-lg">{item.icon}</span>
                {sidebarOpen && <span className="whitespace-nowrap">{item.label}</span>}
              </Link>
            ))}
          </div>
          <div
            className="mt-6 shrink-0 border-t border-gray-700 p-2 sm:p-3 xl:mt-auto"
            style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
          >
            <button
              onClick={() => {
                if (isMobile) setSidebarOpen(false);
                navigate('/setup-2fa');
              }}
              className="mb-2 flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-gray-600 px-2 py-2 text-xs transition hover:bg-gray-700 sm:text-sm"
            >
              <SecurityIcon className="shrink-0 text-base" />
              {sidebarOpen && <span className="truncate">Enable 2FA</span>}
            </button>
            <button
              onClick={handleLogout}
              className="flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-red-600 px-2 py-2 text-xs transition hover:bg-red-700 sm:text-sm"
            >
              <LogoutIcon className="shrink-0 text-base" />
              {sidebarOpen && <span className="truncate">Logout</span>}
            </button>
          </div>
        </nav>
      </div>

      <div ref={contentRef} className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden overflow-y-auto">
        <div className="sticky top-0 z-30 flex items-center justify-between border-b border-gray-200 bg-white p-3 shadow-sm sm:p-4 xl:static">
          <div className="flex items-center space-x-2 md:space-x-4 min-w-0">
            {isMobile && (
              <button
                onClick={() => setSidebarOpen(true)}
                className="p-1 md:p-2 hover:bg-gray-100 rounded-lg transition"
              >
                <MenuIcon />
              </button>
            )}
            <h1 className="text-md md:text-xl font-semibold text-matte-black truncate">
              MANIRATNA JEWELS
            </h1>
          </div>
          <div className="ml-2 whitespace-nowrap text-[11px] text-gray-600 sm:text-sm">
            {new Date().toLocaleDateString('en-US', {
              weekday: 'short',
              month: 'long',
              day: 'numeric',
            })}
          </div>
        </div>

        <main className="min-w-0 flex-1 overflow-x-hidden p-3 sm:p-4 lg:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default Layout;
