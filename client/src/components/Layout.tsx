import type { ChangeEvent } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Compass,
  FolderHeart,
  PlusCircle,
  MessageCircle,
  User as UserIcon,
  LogOut,
  Coffee,
  ArrowLeftRight,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import Avatar from "./Avatar";

export default function Layout() {
  const { user, demoUsers, demoLogin, logout, badges } = useAuth();
  const navigate = useNavigate();

  const navItems = [
    { to: "/feed", label: "Feed", icon: Compass },
    {
      to: "/my-huddles",
      label: "My Huddles",
      icon: FolderHeart,
      badge: badges.pendingRequests > 0 ? badges.pendingRequests : null,
    },
    { to: "/start-huddle", label: "Start Huddle", icon: PlusCircle, highlight: true },
    {
      to: "/messages",
      label: "Messages",
      icon: MessageCircle,
      badge: badges.unseenConversations > 0 ? badges.unseenConversations : null,
      badgeMuted: false,
    },
    { to: "/profile", label: "Profile", icon: UserIcon },
  ];

  const handlePersonaChange = async (e: ChangeEvent<HTMLSelectElement>) => {
    const id = Number(e.target.value);
    if (!id) return;
    await demoLogin(id);
    navigate("/feed");
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#FAF7F2] text-[#1F1D1A]">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 lg:w-72 md:flex-col md:fixed md:inset-y-0 border-r border-[#E8E1D5] bg-[#FFFDF9]">
        <div className="p-6 flex items-center gap-3 border-b border-[#EFE9DE]">
          <div className="w-10 h-10 rounded-xl bg-[#C85A3A] text-white flex items-center justify-center shadow-sm">
            <Coffee className="w-5 h-5" />
          </div>
          <div>
            <span className="font-display text-2xl font-bold tracking-tight text-[#1F1D1A]">
              Huddle
            </span>
            <p className="text-[11px] text-[#7A7164] tracking-wide uppercase font-medium">
              Knowledge Dates
            </p>
          </div>
        </div>

        <nav className="flex-1 px-4 py-6 space-y-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                    isActive
                      ? "bg-[#1F1D1A] text-[#FAF7F2] shadow-xs"
                      : item.highlight
                        ? "bg-[#FDF1EC] text-[#B34B2D] hover:bg-[#F9E3DA]"
                        : "text-[#574F45] hover:bg-[#F4EFE6] hover:text-[#1F1D1A]"
                  }`
                }
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4" />
                  {item.label}
                </span>
                {item.badge && (
                  <span
                    className={`px-2 py-0.5 text-xs rounded-full font-semibold ${
                      item.badgeMuted
                        ? "bg-[#EAE3D7] text-[#4C453B]"
                        : "bg-[#C85A3A] text-white"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* Demo Persona Switcher & Account Footer */}
        <div className="p-4 border-t border-[#EFE9DE] space-y-3">
          {demoUsers.length > 0 && (
            <div className="bg-[#FAF7F2] border border-[#E8E1D5] rounded-xl p-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#7A7164] mb-1.5">
                <ArrowLeftRight className="w-3 h-3" />
                Switch Persona (Demo)
              </div>
              <select
                aria-label="Switch demo persona"
                value={demoUsers.some((d) => d.id === user?.id) ? user?.id : ""}
                onChange={handlePersonaChange}
                className="w-full text-xs bg-white border border-[#DED6C8] rounded-lg px-2.5 py-1.5 text-[#1F1D1A] focus:outline-none focus:ring-2 focus:ring-[#C85A3A]/30"
              >
                {!demoUsers.some((d) => d.id === user?.id) && (
                  <option value="">Custom account ({user?.name})</option>
                )}
                {demoUsers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.location.split("/")[0].trim()})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 px-1">
            <button
              onClick={() => navigate("/profile")}
              className="flex items-center gap-2.5 min-w-0 text-left group"
            >
              <Avatar name={user?.name} color={user?.avatar_color} size="sm" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#1F1D1A] truncate group-hover:text-[#C85A3A] transition-colors">
                  {user?.name}
                </p>
                <p className="text-xs text-[#7A7164] truncate">{user?.headline || user?.email}</p>
              </div>
            </button>
            <button
              onClick={logout}
              title="Sign out"
              className="p-2 rounded-lg text-[#7A7164] hover:text-[#B34B2D] hover:bg-[#FDF1EC] transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="md:hidden sticky top-0 z-30 bg-[#FFFDF9]/95 backdrop-blur border-b border-[#E8E1D5] px-4 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-[#C85A3A] text-white flex items-center justify-center">
            <Coffee className="w-4 h-4" />
          </div>
          <span className="font-display text-xl font-bold">Huddle</span>
        </div>

        <div className="flex items-center gap-2">
          {demoUsers.length > 0 && (
            <select
              aria-label="Switch demo persona"
              value={demoUsers.some((d) => d.id === user?.id) ? user?.id : ""}
              onChange={handlePersonaChange}
              className="text-xs bg-[#FAF7F2] border border-[#DED6C8] rounded-lg px-2 py-1.5 max-w-[140px]"
            >
              {!demoUsers.some((d) => d.id === user?.id) && (
                <option value="">{user?.name}</option>
              )}
              {demoUsers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          )}
          <button
            onClick={logout}
            title="Sign out"
            className="p-1.5 rounded-lg text-[#7A7164] hover:bg-[#F4EFE6]"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 md:pl-64 lg:pl-72 pb-20 md:pb-8">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-8">
          <Outlet />
        </div>
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#FFFDF9]/95 backdrop-blur border-t border-[#E8E1D5] flex items-center justify-around py-1.5 px-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `relative flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-lg text-[11px] font-medium ${
                  isActive ? "text-[#C85A3A]" : "text-[#6D6458]"
                }`
              }
            >
              <Icon className="w-5 h-5" />
              <span>{item.label}</span>
              {item.badge && (
                <span className="absolute top-0.5 right-1.5 w-4 h-4 rounded-full bg-[#C85A3A] text-white text-[10px] flex items-center justify-center font-bold">
                  {item.badge}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
