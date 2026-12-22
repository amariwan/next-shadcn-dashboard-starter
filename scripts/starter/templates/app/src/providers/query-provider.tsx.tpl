'use client';
import { createContext, useContext, type ReactNode } from 'react';

const QueryContext = createContext<{ refresh: () => void }>({ refresh: () => undefined });

export default function QueryProvider({ children }: { children: ReactNode }) {
  return <QueryContext.Provider value={{ refresh: () => undefined }}>{children}</QueryContext.Provider>;
}

export function useQueryContext() {
  return useContext(QueryContext);
}
