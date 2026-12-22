const metrics = [
  { label: 'Revenue', value: '$48,120' },
  { label: 'Active users', value: '12,340' },
  { label: 'Conversion', value: '4.8%' },
  { label: 'Churn', value: '1.2%' }
];

export default function AnalyticsOverview() {
  return (
    <div className='flex flex-col gap-6'>
      <header className='flex flex-col gap-1'>
        <h1 className='text-2xl font-semibold'>Analytics</h1>
        <p className='text-muted-foreground text-sm'>Product usage for the current period.</p>
      </header>
      <section className='grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
        {metrics.map((metric) => (
          <article key={metric.label} className='rounded-lg border p-4'>
            <h2 className='text-muted-foreground text-xs font-medium tracking-wide uppercase'>
              {metric.label}
            </h2>
            <p className='text-2xl font-semibold'>{metric.value}</p>
          </article>
        ))}
      </section>
      <section className='flex flex-col gap-3 rounded-lg border p-4'>
        <h2 className='text-sm font-medium'>Traffic sources</h2>
        <div className='bg-chart-1 h-2 w-3/4 rounded-full' />
        <div className='bg-chart-2 h-2 w-1/2 rounded-full' />
        <div className='bg-chart-3 h-2 w-1/4 rounded-full' />
      </section>
    </div>
  );
}
