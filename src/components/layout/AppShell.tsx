import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import { formatRoleLabel, getInitials } from "../../lib/format";
import type { UserRole } from "../../types/api";
import {
  CrystalLogoMark,
  IconAppeals,
  IconChevronLeft,
  IconChevronRight,
  IconClose,
  IconFairness,
  IconLogout,
  IconMenu,
  IconMlops,
  IconMoon,
  IconOverview,
  IconScoring,
  IconSun,
} from "../icons/CrystalIcons";

interface NavItem {
  to: string;
  label: string;
  shortLabel: string;
  icon: ComponentType<{ className?: string }>;
  roles: UserRole[];
}

interface NavGroup {
  heading: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    heading: "Operasional",
    items: [
      {
        to: "/",
        label: "Ringkasan Eksekutif",
        shortLabel: "Ringkasan",
        icon: IconOverview,
        roles: ["frontliner", "reviewer", "admin"],
      },
      {
        to: "/scoring",
        label: "Penilaian Kredit",
        shortLabel: "Penilaian",
        icon: IconScoring,
        roles: ["frontliner", "reviewer", "admin"],
      },
      {
        to: "/appeals",
        label: "Antrean Keberatan",
        shortLabel: "Keberatan",
        icon: IconAppeals,
        roles: ["frontliner", "reviewer", "admin"],
      },
    ],
  },
  {
    heading: "Tata Kelola & MLOps",
    items: [
      {
        to: "/mlops",
        label: "MLOps & Drift",
        shortLabel: "MLOps",
        icon: IconMlops,
        roles: ["reviewer", "admin"],
      },
      {
        to: "/fairness",
        label: "Fairness & Model Card",
        shortLabel: "Fairness",
        icon: IconFairness,
        roles: ["frontliner", "reviewer", "admin"],
      },
    ],
  },
];

function getRouteContextTitle(pathname: string): string {
  switch (pathname) {
    case "/":
      return "Ringkasan Eksekutif & Telemetri";
    case "/scoring":
      return "Simulasi Penilaian Kredit";
    case "/appeals":
      return "Antrean Keberatan Manusia";
    case "/mlops":
      return "MLOps, Monitor Drift & Canary";
    case "/fairness":
      return "Audit Fairness & Model Card";
    default:
      return "CRYSTAL.AI";
  }
}

export function AppShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const closeDrawerRef = useRef<HTMLButtonElement | null>(null);

  const userRole: UserRole = user?.role ?? "frontliner";

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileOpen) {
      return;
    }
    const timer = window.setTimeout(() => {
      closeDrawerRef.current?.focus();
    }, 0);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMobileOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileOpen]);

  const handleCloseDrawer = () => {
    setMobileOpen(false);
    menuButtonRef.current?.focus();
  };

  const renderNavContent = (isCompact: boolean, isMobileDrawer: boolean) => (
    <div className="flex flex-col h-full bg-[var(--bg-canvas)]">
      <div
        className={`flex items-center border-b border-[var(--border-subtle)] px-3 min-h-[66px] ${
          isCompact ? "justify-center" : "justify-between"
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-[var(--brand-ember)] shrink-0">
            <CrystalLogoMark className="w-7 h-7" />
          </span>
          {!isCompact && (
            <div className="min-w-0 leading-tight">
              <span className="block font-medium tracking-tight text-base text-[var(--text-heading)] truncate">
                CRYSTAL.AI
              </span>
              <span className="block text-[11px] text-[var(--text-secondary)] truncate">
                Risk & Scoring
              </span>
            </div>
          )}
        </div>
        {isMobileDrawer && (
          <button
            ref={closeDrawerRef}
            type="button"
            onClick={handleCloseDrawer}
            aria-label="Tutup navigasi"
            className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-muted-shell)] text-[var(--text-heading)] hover:bg-[var(--bg-subtle)]"
          >
            <IconClose className="w-5 h-5" />
          </button>
        )}
      </div>

      <nav aria-label="Navigasi utama" className="flex-1 overflow-y-auto px-2.5 py-5 space-y-6">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter((item) => item.roles.includes(userRole));
          if (visibleItems.length === 0) {
            return null;
          }
          return (
            <div key={group.heading} className="space-y-2">
              {!isCompact && (
                <p className="px-3 text-xs font-normal text-[var(--text-secondary)]">
                  {group.heading}
                </p>
              )}
              <ul className="space-y-1">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        end={item.to === "/"}
                        aria-label={isCompact ? item.label : undefined}
                        title={isCompact ? item.label : undefined}
                        className={({ isActive }) =>
                          [
                            "relative flex items-center gap-3 min-h-[44px] rounded-[8px] transition-colors overflow-hidden",
                            isCompact ? "justify-center px-2" : "px-3",
                            isActive
                              ? "bg-[var(--bg-deep)] text-[var(--text-heading)] font-medium border border-[var(--border-subtle)]"
                              : "text-[var(--text-primary)] border border-transparent hover:bg-[var(--bg-surface)] font-normal",
                          ].join(" ")
                        }
                      >
                        {({ isActive }) => (
                          <>
                            {isActive && (
                              <span
                                aria-hidden="true"
                                className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-[2px] electric-accent-bar"
                              />
                            )}
                            <Icon
                              className={`w-5 h-5 shrink-0 ${
                                isActive ? "text-[var(--brand)]" : "text-[var(--text-secondary)]"
                              }`}
                            />
                            {!isCompact && <span className="truncate text-sm">{item.label}</span>}
                          </>
                        )}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      {!isMobileDrawer && (
        <div className="p-2.5 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-expanded={!collapsed}
            aria-label={collapsed ? "Perluas sidebar navigasi" : "Ciutkan sidebar navigasi"}
            className={`w-full flex items-center gap-2 min-h-[44px] rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm font-normal text-[var(--text-primary)] hover:border-[var(--border-control)] hover:text-[var(--text-heading)] ${
              isCompact ? "justify-center px-2" : "px-3"
            }`}
          >
            {collapsed ? (
              <IconChevronRight className="w-5 h-5 shrink-0" />
            ) : (
              <>
                <IconChevronLeft className="w-5 h-5 shrink-0" />
                <span>Ciutkan Menu</span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-dvh flex bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <a href="#main-content" className="skip-link">
        Lewati ke konten utama
      </a>

      {/* Sidebar Desktop */}
      <aside
        className={`hidden lg:flex lg:flex-col lg:shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-canvas)] sticky top-0 h-dvh transition-[width] duration-150 ${
          collapsed ? "w-[76px]" : "w-[256px]"
        }`}
      >
        {renderNavContent(collapsed, false)}
      </aside>

      {/* Drawer Navigasi Mobile / Tablet */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-black/65"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              handleCloseDrawer();
            }
          }}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Menu navigasi CRYSTAL.AI"
            className="w-[280px] max-w-[85vw] h-full bg-[var(--bg-canvas)] border-r border-[var(--border-subtle)]"
            style={{ boxShadow: "var(--shadow-overlay)" }}
          >
            {renderNavContent(false, true)}
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 min-h-[66px] bg-[var(--bg-canvas)] border-b border-[var(--border-subtle)] px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-expanded={mobileOpen}
              aria-label="Buka menu navigasi"
              className="lg:hidden inline-flex items-center gap-2 px-3 min-h-[44px] rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-muted-shell)] text-sm font-normal text-[var(--text-heading)] hover:bg-[var(--bg-subtle)] shrink-0"
            >
              <IconMenu className="w-5 h-5" />
              <span>Menu</span>
            </button>
            <span className="text-sm font-medium text-[var(--text-heading)] truncate">
              {getRouteContextTitle(location.pathname)}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-pressed={theme === "dark"}
              aria-label={
                theme === "light" ? "Aktifkan mode gelap" : "Aktifkan mode terang"
              }
              className="inline-flex items-center justify-center gap-2 px-2.5 sm:px-3 min-h-[44px] min-w-[44px] rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-muted-shell)] text-sm font-normal text-[var(--text-heading)] hover:bg-[var(--bg-subtle)]"
              style={{ boxShadow: "var(--shadow-ghost)" }}
            >
              {theme === "light" ? (
                <IconMoon className="w-4 h-4 shrink-0" />
              ) : (
                <IconSun className="w-4 h-4 shrink-0" />
              )}
              <span className="hidden sm:inline">
                {theme === "light" ? "Gelap" : "Terang"}
              </span>
            </button>

            {user && (
              <div className="hidden md:flex items-center gap-2.5 px-2.5 py-1 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                <span
                  aria-hidden="true"
                  className="inline-flex items-center justify-center w-8 h-8 rounded-[8px] bg-[var(--bg-muted-shell)] border border-[var(--border-control)] text-[var(--text-heading)] text-xs font-medium shrink-0"
                >
                  {getInitials(user.full_name)}
                </span>
                <div className="leading-tight">
                  <span className="block text-xs font-medium text-[var(--text-heading)] max-w-[160px] truncate">
                    {user.full_name}
                  </span>
                  <span className="block text-[11px] text-[var(--text-secondary)]">
                    {formatRoleLabel(user.role)}
                  </span>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={logout}
              aria-label="Keluar dari sistem"
              className="inline-flex items-center justify-center gap-2 px-2.5 sm:px-3 min-h-[44px] min-w-[44px] rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-muted-shell)] text-sm font-normal text-[var(--text-heading)] hover:bg-[var(--bg-subtle)]"
              style={{ boxShadow: "var(--shadow-ghost)" }}
            >
              <IconLogout className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </header>

        <main
          id="main-content"
          className="flex-1 min-w-0 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-9"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
