'use client';

import { ItemForm } from '@/components/ItemForm';
import { ItemLoader } from '@/components/ItemLoader';

export default function EditItemPage() {
  return <ItemLoader>{(item) => <ItemForm item={item} />}</ItemLoader>;
}
