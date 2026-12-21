import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export function BarGraphSkeleton() {
  return (
    <Card>
      <CardHeader>
        <div className='flex items-center gap-2'>
          <Skeleton className='h-6 w-[160px]' />
          <Skeleton className='h-5 w-[60px] rounded-full' />
        </div>
        <Skeleton className='h-4 w-[150px]' />
      </CardHeader>
      <CardContent>
        <div className='flex aspect-auto h-[280px] w-full items-end justify-around gap-2 pt-8'>
          {[
            'h-[35%]',
            'h-[72%]',
            'h-[48%]',
            'h-[90%]',
            'h-[55%]',
            'h-[68%]',
            'h-[40%]',
            'h-[82%]',
            'h-[60%]',
            'h-[44%]',
            'h-[76%]',
            'h-[52%]'
          ].map((h) => (
            <Skeleton key={h} className={`w-full rounded-t-sm ${h}`} />
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
