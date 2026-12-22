'use client';
import { createContext, useContext, type ReactNode } from 'react';

const SessionContext = createContext<{ userId: string | null }>({ userId: null });

export default function SessionProvider({ children }: { children: ReactNode }) {
  return <SessionContext.Provider value={{ userId: null }}>{children}</SessionContext.Provider>;
}

export function useSession() {
  return useContext(SessionContext);
}
