"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useUser } from "@/contexts/UserContext";
import { useEffect } from "react";

const allNavItems = [
  { name: "Lawyers", href: "/main/lawyers" },
  { name: "Matters", href: "/main/matters" },
  { name: "Clients", href: "/main/clients" },
  { name: "TimeSheet", href: "/main/timesheet" },
  { name: "Rating", href: "/main/rating" },
  { name: "Reports", href: "/main/reports" },
  { name: "Manage Roles", href: "/main/manage-roles" },
];

export default function MainLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, canAccessAllTabs, isAttorney } = useUser();

  useEffect(() => {
    // Redirect to sign-in if no user
    if (!user && pathname.startsWith("/main")) {
      router.push("/sign-in");
      return;
    }

    // For attorneys: redirect away from restricted pages
    if (isAttorney && user && pathname.startsWith("/main")) {
      const restrictedPaths = [
        "/main/lawyers",
        "/main/matters",
        "/main/clients",
        "/main/rating",
        "/main/reports",
        "/main/manage-roles",
      ];
      
      if (restrictedPaths.some((path) => pathname.startsWith(path))) {
        router.push("/main/timesheet/new");
      }
    }
    // Lawyers only see Time Sheet Details page: redirect list to details
    if (!canAccessAllTabs && user && pathname === "/main/timesheet") {
      router.push("/main/timesheet/new");
    }
  }, [user, pathname, router, isAttorney, canAccessAllTabs]);

  const handleSignOut = () => {
    // Clear user data
    localStorage.removeItem("user");
    router.push("/sign-in");
  };

  // Filter navigation items based on user role; lawyers only get TimeSheet → details page
  const navItems = canAccessAllTabs
    ? allNavItems
    : allNavItems
        .filter((item) => item.name === "TimeSheet")
        .map((item) =>
          item.name === "TimeSheet" && !canAccessAllTabs
            ? { ...item, href: "/main/timesheet/new" }
            : item
        );

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900">
      {/* Top Bar */}
      <div className="bg-zinc-800 border-b border-zinc-700">
        <div className="mx-auto flex w-full items-center justify-end px-6 py-1.5">
          <span className="text-xs text-zinc-400">
            Professional Legal Management System
          </span>
        </div>
      </div>

      {/* Main Header */}
      <header className="sticky top-0 z-50 border-b border-zinc-200 bg-white shadow-sm">
        <div className="mx-auto flex w-full items-center justify-between px-8 py-4">
          {/* Logo and Branding Section */}
          <div className="flex items-center gap-3">
            <img
              src="https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQT1HMG_DmBNIESLwXHdz6xlxrsge8z-PNXaw&s"
              alt="Firm logo"
              className="h-9 w-auto"
            />
            <span className="text-sm font-medium text-zinc-700">
              TimeSheet &amp; Case Management
            </span>
          </div>

          {/* Navigation Menu */}
          <nav className="flex items-center gap-1">
            {navItems.map((item) => {
              const active = pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`relative px-4 py-2.5 text-sm font-medium transition-all duration-200 rounded-md ${
                    active
                      ? "bg-zinc-900 text-white shadow-md"
                      : "text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900"
                  }`}
                >
                  {item.name}
                  {active && (
                    <span className="absolute bottom-0 left-1/2 transform -translate-x-1/2 w-1 h-1 bg-white rounded-full" />
                  )}
                </Link>
              );
            })}

            {/* Sign Out Button */}
            <div className="ml-3 border-l border-zinc-200 pl-3">
              <button
                type="button"
                onClick={handleSignOut}
                className="flex items-center gap-2 rounded-md border border-zinc-300 bg-white px-4 py-2.5 text-sm font-medium text-zinc-700 shadow-sm transition-all duration-200 hover:bg-zinc-50 hover:border-zinc-400 hover:shadow-md"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={2}
                  stroke="currentColor"
                  className="h-4 w-4"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15M12 9l-3 3m0 0l3 3m-3-3h12.75"
                  />
                </svg>
                Sign out
              </button>
            </div>
          </nav>
        </div>
      </header>

      <main className="w-full px-8 py-6">{children}</main>
    </div>
  );
}

