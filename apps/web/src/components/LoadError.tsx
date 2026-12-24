import { Banner } from '@/components/ui';

export function LoadError({
  title,
  onRetry,
}: {
  title: string;
  onRetry: () => void;
}) {
  return (
    <Banner
      kind="error"
      title={title}
      actionLabel="Try again"
      onAction={onRetry}
    >
      Check your internet connection. Your saved items are safe.
    </Banner>
  );
}
