"use client";

import { createContext, useContext, useEffect, useState, ReactNode } from "react";

type UserInfo = {
  id: number;
  displayName: string;
  username: string;
  email: string;
  isSuperAdmin: boolean;
  userLevelId: number | null;
  userLevelName: string | null;
};

type UserContextType = {
  user: UserInfo | null;
  setUser: (user: UserInfo | null) => void;
  isAdmin: boolean;
  isOfficer: boolean;
  isAttorney: boolean;
  canAccessAllTabs: boolean;
};

const UserContext = createContext<UserContextType | undefined>(undefined);

export function UserProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserInfo | null>(null);

  useEffect(() => {
    // Load user from localStorage on mount
    const storedUser = localStorage.getItem("user");
    if (storedUser) {
      try {
        setUser(JSON.parse(storedUser));
      } catch (err) {
        console.error("Failed to parse stored user", err);
        localStorage.removeItem("user");
      }
    }
  }, []);

  const isAdmin = user?.isSuperAdmin === true;
  const isOfficer = user?.userLevelName?.toLowerCase() === "officer";
  const isAttorney = user?.userLevelName?.toLowerCase() === "attorney" && !isAdmin;
  const canAccessAllTabs = isAdmin || isOfficer;

  return (
    <UserContext.Provider
      value={{
        user,
        setUser,
        isAdmin,
        isOfficer,
        isAttorney,
        canAccessAllTabs,
      }}
    >
      {children}
    </UserContext.Provider>
  );
}

export function useUser() {
  const context = useContext(UserContext);
  if (context === undefined) {
    throw new Error("useUser must be used within a UserProvider");
  }
  return context;
}
