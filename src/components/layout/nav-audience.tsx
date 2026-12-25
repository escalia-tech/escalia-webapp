"use client";

import { createContext, type ReactNode, useContext } from "react";

import { can, type NavAudience } from "@/config/navigation";

const NavAudienceContext = createContext<NavAudience>({ landlord: true, party: false });

/** Who the menu is for, set once by the app shell from the BFF shell roles. */
export function NavAudienceProvider({ value, children }: { value: NavAudience; children: ReactNode }) {
  return <NavAudienceContext.Provider value={value}>{children}</NavAudienceContext.Provider>;
}

export function useNavAudience(): NavAudience {
  return useContext(NavAudienceContext);
}

/** Whether the signed-in member holds a permission where they work; buttons follow it (ADR-0015). */
export function useCan(permission: string): boolean {
  return can(useContext(NavAudienceContext), permission);
}

/** Shows its children only to a member who holds the permission (unknown permissions: the demo shows them). */
export function Can({ permission, children }: { permission: string; children: ReactNode }) {
  return useCan(permission) ? children : null;
}
