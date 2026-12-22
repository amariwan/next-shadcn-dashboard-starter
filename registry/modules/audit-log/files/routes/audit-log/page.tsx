const events = [
  { id: '1', action: 'workspace.created', actor: 'demo@example.com' }
];

export default function AuditLogPage() {
  return (
    <div className='flex flex-col gap-2'>
      <h1 className='text-2xl font-semibold'>Audit Log</h1>
      <ul className='divide-y rounded-lg border'>
        {events.map((event) => (
          <li key={event.id} className='flex items-center justify-between p-4 text-sm'>
            <span>{event.action}</span>
            <span className='text-muted-foreground'>{event.actor}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
