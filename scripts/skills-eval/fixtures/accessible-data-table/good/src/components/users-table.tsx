'use client';
import { useState } from 'react';

const users = [
  { id: '1', name: 'Ada Lovelace', role: 'Admin', status: 'Active' },
  { id: '2', name: 'Grace Hopper', role: 'Member', status: 'Invited' }
];

export function UsersTable() {
  const [query, setQuery] = useState('');
  const filtered = users.filter((user) =>
    user.name.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <section className='flex flex-col gap-3'>
      <label htmlFor='user-search' className='text-sm font-medium'>
        Search users
      </label>
      <input
        id='user-search'
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        className='h-9 rounded-md border px-3'
      />
      <div className='overflow-x-auto rounded-lg border'>
        <table className='w-full text-sm'>
          <caption className='sr-only'>User directory</caption>
          <thead>
            <tr className='border-b text-left'>
              <th scope='col' className='p-3'>
                Name
              </th>
              <th scope='col' className='p-3'>
                Role
              </th>
              <th scope='col' className='p-3'>
                Status
              </th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((user) => (
              <tr key={user.id} className='border-b last:border-0'>
                <td className='p-3'>{user.name}</td>
                <td className='p-3'>{user.role}</td>
                <td className='p-3'>{user.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {filtered.length === 0 ? (
        <p className='text-muted-foreground text-sm'>No users match your search.</p>
      ) : null}
    </section>
  );
}
