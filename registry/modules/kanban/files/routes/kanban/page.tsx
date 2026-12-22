const columns = ['Backlog', 'In progress', 'Done'];

export default function KanbanPage() {
  return (
    <div className='flex flex-col gap-2'>
      <h1 className='text-2xl font-semibold'>Kanban</h1>
      <div className='grid gap-3 md:grid-cols-3'>
        {columns.map((column) => (
          <div key={column} className='min-h-32 rounded-lg border p-3'>
            <h2 className='text-sm font-medium'>{column}</h2>
          </div>
        ))}
      </div>
    </div>
  );
}
