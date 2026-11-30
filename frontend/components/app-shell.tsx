"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CalendarDays, CircleDot, LogOut, Search, ShieldCheck, UserRound, Users, Wrench, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { api } from "@/lib/api/client";
import { useSession } from "@/lib/app-context";
import { cx } from "./ui";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}
/** Participant tabs, icon plus word (ux.md §2). */
export const PARTICIPANT_TABS: NavItem[] = [
  { href: "/discover", label: "Discover", icon: Search },
  { href: "/connections", label: "Connections", icon: Users },
  { href: "/circles", label: "Circles", icon: CircleDot },
  { href: "/events", label: "Events", icon: CalendarDays },
  { href: "/me/profile", label: "Profile", icon: UserRound },
];

/** Role tools are a separate group, never mixed into the participant tabs. */
export function useRoleTools(): NavItem[] {
  const { user } = useSession();
  const roles = user?.roles ?? [];
  return [
    ...(roles.includes("organiser") || roles.includes("facilitator")
      ? [{ href: "/host", label: "Host tools", icon: Wrench }]
      : []),
    ...(roles.includes("admin") ? [{ href: "/admin", label: "Admin", icon: ShieldCheck }] : []),
  ];
}

export function useSignOut() {
  const { refresh } = useSession();
  const router = useRouter();
  return async () => {
    await api.endSession().catch(() => {});
    refresh();
    router.replace("/login");
  };
}

const isCurrent = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user } = useSession();
  const roleTools = useRoleTools();
  const signOut = useSignOut();

  const railLink = (item: NavItem) => {
    const current = isCurrent(pathname, item.href);
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={current ? "page" : undefined}
        className={cx(
          "flex min-h-11 items-center gap-2.5 rounded-control px-2.5 py-2 outline-offset-0",
          current ? "bg-white/15 font-semibold" : "hover:bg-white/10",
        )}
      >
        <item.icon aria-hidden size={20} />
        {item.label}
      </Link>
    );
  };

  return (
    <div className="flex flex-1">
      {/* Laptop: left rail with the role-tools group. */}
      <nav aria-label="Main" className="on-forest sticky top-0 hidden h-dvh w-52 flex-none flex-col gap-1 self-start bg-base-1 px-3 py-5 text-on-base-1 lg:flex">
        <p className="px-2.5 pb-3 text-lead font-semibold">Peers &amp; Circles</p>
        {PARTICIPANT_TABS.map(railLink)}
        {roleTools.length > 0 && (
          <>
            <p className="mx-2.5 mb-1 mt-4 text-meta font-semibold uppercase tracking-wider opacity-80">Role tools</p>
            {roleTools.map(railLink)}
          </>
        )}
        <div className="mt-auto border-t border-white/20 pt-3">
          <p className="px-2.5 text-meta opacity-80">Signed in as</p>
          <p className="break-words px-2.5 font-semibold">{user?.display_name}</p>
          <button type="button" data-leaves-page onClick={signOut} className="mt-1 flex min-h-11 w-full items-center gap-2.5 rounded-control px-2.5 py-2 text-left outline-offset-0 hover:bg-white/10">
            <LogOut aria-hidden size={20} />
            Sign out
          </button>
        </div>
      </nav>

      <main id="main" className="mx-auto w-full min-w-0 max-w-6xl flex-1 px-4 pb-28 pt-5 lg:px-8 lg:pb-12 lg:pt-7">
        {children}
      </main>

      {/* Phone and tablet: bottom tab bar. Role tools sit under Profile. */}
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 flex justify-around border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
        {PARTICIPANT_TABS.map((item) => {
          const current = isCurrent(pathname, item.href) || (item.href === "/me/profile" && roleTools.some((r) => isCurrent(pathname, r.href)));
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={current ? "page" : undefined}
              className={cx(
                "flex min-h-14 min-w-14 flex-1 flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[0.8125rem] -outline-offset-2",
                current ? "font-semibold text-ink" : "text-muted",
              )}
            >
              <item.icon aria-hidden size={22} className={current ? "text-base-1" : undefined} />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
