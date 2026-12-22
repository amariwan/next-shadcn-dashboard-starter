'use client';
import { queryOptions, useQuery } from '@tanstack/react-query';

export interface Contact {
  id: string;
  name: string;
  email: string;
}

export function isContact(value: unknown): value is Contact {
  return (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    typeof value.id === 'string' &&
    'name' in value &&
    typeof value.name === 'string' &&
    'email' in value &&
    typeof value.email === 'string'
  );
}

export async function fetchContacts(): Promise<Contact[]> {
  const response = await fetch('/api/crm/contacts');
  if (!response.ok) throw new Error(`Contacts request failed: ${response.status}`);
  const data: unknown = await response.json();
  return Array.isArray(data) ? data.filter(isContact) : [];
}

export const contactsQueryOptions = () =>
  queryOptions({ queryKey: ['crm', 'contacts'], queryFn: fetchContacts });

export function useContactsQuery() {
  return useQuery(contactsQueryOptions());
}
