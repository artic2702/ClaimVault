import { ItemForm } from '@/components/ItemForm';
import { ResetOnLeave } from '@/components/ResetOnLeave';

export default function NewItemPage() {
  return (
    <ResetOnLeave>
      <ItemForm />
    </ResetOnLeave>
  );
}
