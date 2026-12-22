const metrics = [
  { label: 'Active modules', value: 'dashboard' },
  { label: 'Environment', value: 'development' }
];

export default function OverviewPage() {
  return (
    <div className='flex flex-col gap-4'>
      <h1 className='text-2xl font-semibold'>Dashboard</h1>
      <dl className='grid gap-3 sm:grid-cols-2'>
        {metrics.map((metric) => (
          <div key={metric.label} className='rounded-lg border p-4'>
            <dt className='text-sm text-muted-foreground'>{metric.label}</dt>
            <dd className='text-lg font-medium'>{metric.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
