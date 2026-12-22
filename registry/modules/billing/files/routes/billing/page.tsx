const plans = [
  { id: 'starter', price: '$0', seats: 3 },
  { id: 'team', price: '$49', seats: 20 }
];

export default function BillingPage() {
  return (
    <div className='flex flex-col gap-2'>
      <h1 className='text-2xl font-semibold'>Billing</h1>
      <ul className='grid gap-3 sm:grid-cols-2'>
        {plans.map((plan) => (
          <li key={plan.id} className='rounded-lg border p-4'>
            <p className='font-medium capitalize'>{plan.id}</p>
            <p className='text-sm text-muted-foreground'>
              {plan.price} / month · {plan.seats} seats
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
