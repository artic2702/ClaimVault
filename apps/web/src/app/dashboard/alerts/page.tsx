import { EmptyState } from '@/components/ui';

export default function AlertsPage() {
  return (
    <div className="cv-page">
      <h1>Alerts</h1>
      <EmptyState icon="bell" title="No alerts">
        Messages about your items will show here.
      </EmptyState>
    </div>
  );
}
