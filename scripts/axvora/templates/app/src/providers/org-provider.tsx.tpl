'use client';
import { createContext, useContext, type ReactNode } from 'react';

const OrganizationContext = createContext<{ activeOrgId: string | null }>({ activeOrgId: null });

export default function OrganizationProvider({ children }: { children: ReactNode }) {
  return (
    <OrganizationContext.Provider value={{ activeOrgId: null }}>
      {children}
    </OrganizationContext.Provider>
  );
}

export function useOrganization() {
  return useContext(OrganizationContext);
}
