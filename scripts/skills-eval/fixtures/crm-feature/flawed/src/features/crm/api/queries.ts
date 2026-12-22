'use client';
import { queryOptions, useQuery } from '@tanstack/react-query';

export const contactsQueryOptions = () =>
  queryOptions({ queryKey: ['crm', 'contacts'], queryFn: () => fetch('/api/crm/contacts') });

export function useContactsQuery() {
  return useQuery(contactsQueryOptions());
}
