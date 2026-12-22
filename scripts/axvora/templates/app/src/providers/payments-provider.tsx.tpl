'use client';
import { createContext, useContext, type ReactNode } from 'react';

const PaymentsContext = createContext<{ customerId: string | null }>({ customerId: null });

export default function PaymentsProvider({ children }: { children: ReactNode }) {
  return (
    <PaymentsContext.Provider value={{ customerId: null }}>{children}</PaymentsContext.Provider>
  );
}

export function usePayments() {
  return useContext(PaymentsContext);
}
