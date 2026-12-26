"use client";

import { createContext, type ReactNode, useContext } from "react";

import type { CapabilityFlag } from "@/config/capabilities";
import { can, type NavAudience } from "@/config/navigation";

const NavAudienceContext = createContext<NavAudience>({ landlord: true, party: false });

/** Who the menu is for, set once by the app shell from the BFF shell roles. */
export function NavAudienceProvider({ value, children }: { value: NavAudience; children: ReactNode }) {
  return <NavAudienceContext.Provider value={value}>{children}</NavAudienceContext.Provider>;
}

export function useNavAudience(): NavAudience {
  return useContext(NavAudienceContext);
}

/** Whether the signed-in member may do something where they work; buttons follow it (ADR-0015). */
export function useCan(flag: CapabilityFlag): boolean {
  return can(useContext(NavAudienceContext), flag);
}

/** Shows its children only to a member who may do it (unknown flags: the demo shows them). */
export function Can({ flag, children }: { flag: CapabilityFlag; children: ReactNode }) {
  return useCan(flag) ? children : null;
}
