'use client';

import { useTranslations } from 'next-intl';
import { useContactsQuery } from '../api/queries';

export function ContactList() {
  const t = useTranslations('crm');
  const { data, isPending } = useContactsQuery();

  if (isPending) {
    return <p className='text-muted-foreground text-sm'>{t('loading')}</p>;
  }
  if (!data || data.length === 0) {
    return <p className='text-muted-foreground text-sm'>{t('empty')}</p>;
  }

  return (
    <ul className='divide-y rounded-lg border'>
      {data.map((contact) => (
        <li key={contact.id} className='flex items-center justify-between p-4'>
          <span className='font-medium'>{contact.name}</span>
          <span className='text-muted-foreground text-sm'>{contact.email}</span>
        </li>
      ))}
    </ul>
  );
}
