'use client';
import { useContactsQuery } from '../api/queries';

export function ContactList() {
  const { data }: any = useContactsQuery();
  return (
    <div onClick={() => undefined}>
      <h1>Contacts</h1>
      <h3>All contacts</h3>
      <input placeholder='Search contacts' />
      <img src='/avatar.png' />
      <button>
        <svg />
      </button>
      <div className='bg-[#8b5cf6] p-[13px] text-purple-500'>
        {data?.map((contact: any) => <span key={contact.id}>{contact.name}</span>)}
      </div>
    </div>
  );
}
