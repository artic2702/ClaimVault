'use client';

import { ItemLoader } from '@/components/ItemLoader';
import { ServiceForm } from '@/components/ServiceForm';

export default function AddServicePage() {
  return <ItemLoader>{(item) => <ServiceForm item={item} />}</ItemLoader>;
}
