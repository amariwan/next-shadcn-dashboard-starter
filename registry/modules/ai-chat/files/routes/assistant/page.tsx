export default function AssistantPage() {
  return (
    <div className='flex flex-col gap-2'>
      <h1 className='text-2xl font-semibold'>Assistant</h1>
      <p className='text-muted-foreground'>
        Messages are sent to the configured external AI backend. No model runs locally.
      </p>
    </div>
  );
}
