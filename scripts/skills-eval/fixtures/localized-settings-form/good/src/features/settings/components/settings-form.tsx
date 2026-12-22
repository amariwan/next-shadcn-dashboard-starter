'use client';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

export function SettingsForm() {
  const t = useTranslations('settings');
  const [name, setName] = useState('');
  const [saved, setSaved] = useState(false);

  return (
    <form
      className='flex max-w-md flex-col gap-4'
      onSubmit={(event) => {
        event.preventDefault();
        setSaved(true);
      }}
    >
      <div className='flex flex-col gap-2'>
        <label htmlFor='display-name' className='text-sm font-medium'>
          {t('displayName')}
        </label>
        <input
          id='display-name'
          value={name}
          onChange={(event) => setName(event.target.value)}
          className='h-9 rounded-md border px-3'
        />
      </div>
      <div className='flex flex-col gap-2'>
        <label htmlFor='timezone' className='text-sm font-medium'>
          {t('timezone')}
        </label>
        <select id='timezone' className='h-9 rounded-md border px-3'>
          <option value='utc'>{t('utc')}</option>
          <option value='local'>{t('local')}</option>
        </select>
      </div>
      <button type='submit' className='bg-primary text-primary-foreground h-9 rounded-md px-4'>
        {t('save')}
      </button>
      {saved ? (
        <p role='status' className='text-muted-foreground text-sm'>
          {t('saved')}
        </p>
      ) : null}
    </form>
  );
}
