import { useState } from "react";
import { NavLink, Link, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Sparkles,
  FileCode2,
  Inbox,
  BarChart2,
  ShieldAlert,
  Users,
  Settings,
  Plug,
  Bell,
  LogOut,
  ChevronDown,
  Zap,
  Radio,
  X,
} from "lucide-react";
import {
  DEPARTMENT_LIST,
  getDepartmentConfig,
  ROLE_LABELS,
  ROLE_BADGE_COLORS,
  ROLES,
  hasPermission,
  PERMISSIONS,
} from "@codehire/shared";
import { useAppStore } from "../../store/useAppStore.js";
import { DepartmentIcon } from "../ui/DepartmentIcon.jsx";

export function AppShell({ children }) {
  const navigate = useNavigate();
  const {
    user,
    organization,
    activeDepartment,
    switchDepartment,
    notifications,
    unreadCount,
    markNotificationsRead,
    socketConnected,
    presence,
    toasts,
    dismissToast,
    logout,
  } = useAppStore();

  const [notifOpen, setNotifOpen] = useState(false);

  const deptCfg =
    activeDepartment === "all"
      ? {
          id: "all",
          name: "All 15 Departments",
          shortName: "All Departments",
          color: "#6366F1",
          icon: "Globe",
          uniqueFeature: { name: "Organization Omni-Lens" },
        }
      : getDepartmentConfig(activeDepartment);

  const canSwitchAny =
    user?.role === ROLES.SUPER_ADMIN || user?.role === ROLES.ORG_ADMIN;

  const navItems = [
    { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, show: true },
    { to: "/challenges", label: "Challenges", icon: FileCode2, show: true },
    {
      to: "/challenges/forge",
      label: "Challenge Forge",
      icon: Sparkles,
      badge: "AI",
      show: hasPermission(user?.role, PERMISSIONS.USE_CHALLENGE_FORGE),
    },
    { to: "/submissions", label: "Blind Submissions", icon: Inbox, show: true },
    {
      to: "/analytics",
      label: "Talent Intelligence",
      icon: BarChart2,
      show:
        hasPermission(user?.role, PERMISSIONS.VIEW_ANALYTICS) ||
        hasPermission(user?.role, PERMISSIONS.VIEW_OWN_ANALYTICS),
    },
    {
      to: "/analytics/bias",
      label: "Bias Shield",
      icon: ShieldAlert,
      show: hasPermission(user?.role, PERMISSIONS.ACCESS_BIAS_SHIELD),
    },
    { to: "/team", label: "Team & RBAC", icon: Users, show: true },
    { to: "/settings/integrations", label: "Integrations", icon: Plug, show: true },
    { to: "/settings", label: "Settings & Branding", icon: Settings, show: true },
  ].filter((i) => i.show);

  return (
    <div className="min-h-screen flex bg-[#131620] text-slate-100">
      {/* Sidebar */}
      <aside className="w-68 shrink-0 border-r border-white/8 bg-[#161A26] flex flex-col justify-between">
        <div>
          <div className="h-16 px-5 flex items-center justify-between border-b border-white/8">
            <Link to="/dashboard" className="flex items-center gap-2.5">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center shadow-lg"
                style={{ backgroundColor: deptCfg.color }}
              >
                <Zap className="w-5 h-5 text-white fill-white" />
              </div>
              <div>
                <div className="font-bold tracking-tight text-white leading-none">CodeHire</div>
                <div className="text-[11px] text-slate-400 mt-0.5 truncate max-w-[145px]">
                  {organization?.name || "Workspace"}
                </div>
              </div>
            </Link>
          </div>

          <div className="p-4 border-b border-white/8">
            <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block mb-1.5">
              Active Department
            </label>
            <div className="relative">
              <select
                value={activeDepartment}
                onChange={(e) => switchDepartment(e.target.value)}
                className="w-full appearance-none rounded-xl bg-white/5 border border-white/12 px-3 py-2.5 pr-8 text-xs font-semibold text-white focus:outline-none focus:border-indigo-400 cursor-pointer"
                style={{ borderLeftWidth: "4px", borderLeftColor: deptCfg.color }}
              >
                {canSwitchAny && (
                  <option value="all" className="bg-[#181C2A]">
                    🌐 All 15 Departments (Org View)
                  </option>
                )}
                {DEPARTMENT_LIST.map((d) => (
                  <option key={d.id} value={d.id} className="bg-[#181C2A]">
                    #{d.number} · {d.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-3 pointer-events-none" />
            </div>

            {deptCfg.uniqueFeature && (
              <div
                className="mt-2.5 px-2.5 py-1.5 rounded-lg text-[11px] flex items-center gap-1.5 border"
                style={{
                  backgroundColor: `${deptCfg.color}14`,
                  borderColor: `${deptCfg.color}35`,
                  color: "#E2E8F0",
                }}
              >
                <DepartmentIcon
                  iconName={deptCfg.icon}
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: deptCfg.color }}
                />
                <span className="truncate">
                  Studio: <strong style={{ color: deptCfg.color }}>{deptCfg.uniqueFeature.name}</strong>
                </span>
              </div>
            )}
          </div>

          <nav className="p-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === "/analytics" || item.to === "/settings" || item.to === "/challenges"}
                  className={({ isActive }) =>
                    `flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                      isActive
                        ? "bg-white/10 text-white shadow-sm"
                        : "text-slate-400 hover:text-white hover:bg-white/5"
                    }`
                  }
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4" style={{ color: deptCfg.color }} />
                    {item.label}
                  </span>
                  {item.badge && (
                    <span
                      className="text-[10px] font-bold px-1.5 py-0.5 rounded-md text-white"
                      style={{ backgroundColor: deptCfg.color }}
                    >
                      {item.badge}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-white/8 bg-black/15">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-sm font-semibold text-white truncate">{user?.name}</div>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span
                  className="inline-block w-2 h-2 rounded-full"
                  style={{ backgroundColor: ROLE_BADGE_COLORS[user?.role] || "#6366F1" }}
                />
                <span className="text-xs text-slate-400">{ROLE_LABELS[user?.role] || user?.role}</span>
              </div>
            </div>
            <button
              onClick={() => {
                logout();
                navigate("/");
              }}
              title="Sign out"
              className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-white/5 transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 px-6 border-b border-white/8 bg-[#131620]/85 backdrop-blur-md sticky top-0 z-30 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: deptCfg.color }} />
            <span className="text-sm font-semibold text-white">{deptCfg.name}</span>
          </div>

          <div className="flex items-center gap-3">
            {/* Live Real-Time Socket & Presence Pill */}
            <div
              className={`hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium border ${
                socketConnected
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                  : "bg-amber-500/10 border-amber-500/30 text-amber-300"
              }`}
            >
              <Radio className={`w-3.5 h-3.5 ${socketConnected ? "animate-pulse" : ""}`} />
              <span>{socketConnected ? "Live Sync" : "Reconnecting..."}</span>
              <span className="text-slate-400">·</span>
              <span>{presence.onlineMembersCount || 1} team</span>
              {presence.liveCandidatesCount > 0 && (
                <>
                  <span className="text-slate-400">·</span>
                  <span className="text-rose-300 font-bold">
                    {presence.liveCandidatesCount} candidate(s) active
                  </span>
                </>
              )}
            </div>

            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => {
                  setNotifOpen((o) => !o);
                  if (unreadCount > 0) markNotificationsRead();
                }}
                className="relative p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 px-1.5 min-w-[18px] h-[18px] rounded-full bg-rose-500 text-[10px] font-bold text-white flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-96 max-h-[420px] overflow-y-auto rounded-2xl glass-panel shadow-2xl p-3 z-50">
                  <div className="flex items-center justify-between px-2 py-1.5 border-b border-white/8 mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                      Real-Time Event Stream
                    </span>
                    <button
                      onClick={() => setNotifOpen(false)}
                      className="text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  {notifications.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-400">No events yet.</div>
                  ) : (
                    <div className="space-y-1.5">
                      {notifications.map((n) => (
                        <div
                          key={n._id}
                          onClick={() => {
                            setNotifOpen(false);
                            if (n.linkUrl) navigate(n.linkUrl);
                          }}
                          className={`p-2.5 rounded-xl border text-left cursor-pointer transition hover:bg-white/8 ${
                            n.priority === "critical"
                              ? "border-rose-500/35 bg-rose-500/10"
                              : "border-white/8 bg-white/3"
                          }`}
                        >
                          <div className="text-xs font-semibold text-white">{n.title}</div>
                          <div className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">
                            {n.message}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <Link
              to="/challenges/new"
              className="px-3.5 py-2 rounded-xl text-xs font-semibold text-white shadow-lg transition hover:opacity-90"
              style={{ backgroundColor: deptCfg.color }}
            >
              + New Challenge
            </Link>
          </div>
        </header>

        <main className="flex-1 p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>

      {/* Real-Time Toasts */}
      <div className="fixed bottom-5 right-5 z-50 space-y-2.5 max-w-sm">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`glass-panel rounded-2xl p-3.5 shadow-2xl border flex items-start gap-3 ${
              t.type === "warning"
                ? "border-amber-500/40"
                : t.type === "success"
                  ? "border-emerald-500/40"
                  : "border-indigo-500/40"
            }`}
          >
            <div className="flex-1 min-w-0">
              <div className="text-xs font-bold text-white">{t.title}</div>
              {t.message && <div className="text-xs text-slate-300 mt-0.5">{t.message}</div>}
            </div>
            <button onClick={() => dismissToast(t.id)} className="text-slate-400 hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
