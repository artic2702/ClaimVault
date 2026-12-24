'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useToast } from '@/components/ToastProvider';
import {
  AppBar,
  Banner,
  Button,
  ChoiceGroup,
  DateField,
  Dialog,
  TextArea,
  TextField,
} from '@/components/ui';
import { useDeleteWarranty, useSaveWarranty } from '@/hooks/useItems';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import { useVaults } from '@/hooks/useVaults';
import { errorText } from '@/lib/api';
import type { Item } from '@/lib/validations/item';
import {
  END_BEFORE_START,
  endAfterYears,
  newWarrantyValues,
  WARRANTY_TYPES,
  warrantyFormSchema,
  type Warranty,
  type WarrantyFormValues,
  type WarrantyType,
} from '@/lib/validations/warranty';

const LENGTHS = ['1 year', '2 years', '3 years'];

/** Adds a warranty to the item, or edits the given one. */
export function WarrantyForm({
  item,
  warranty,
}: {
  item: Item;
  warranty?: Warranty;
}) {
  const router = useRouter();
  const toast = useToast();
  const vault = useVaults().data?.find(({ id }) => id === item.vaultId);
  const save = useSaveWarranty(item.id, warranty?.id);
  const remove = useDeleteWarranty(item.id);
  const [isConfirming, setConfirming] = useState(false);
  // An item can have one warranty of each type. Kept from the start, because
  // saving updates the item while this form is still on screen.
  const [types] = useState(() =>
    (Object.keys(WARRANTY_TYPES) as WarrantyType[]).filter(
      (type) =>
        type === warranty?.type ||
        !item.warranties.some((other) => other.type === type),
    ),
  );
  const {
    register,
    control,
    handleSubmit,
    setValue,
    resetField,
    formState: { errors, isDirty, dirtyFields, isSubmitted },
  } = useForm<WarrantyFormValues>({
    resolver: zodResolver(warrantyFormSchema),
    defaultValues: warranty
      ? {
          type: warranty.type,
          provider: warranty.provider,
          startDate: warranty.startDate,
          endDate: warranty.endDate,
          coverage: warranty.coverage ?? '',
          claimPhone: warranty.claimPhone ?? '',
        }
      : newWarrantyValues(item, types[0]),
  });
  const [type, startDate, endDate] = useWatch({
    control,
    name: ['type', 'startDate', 'endDate'],
  });

  const itemPath = `/dashboard/items/${item.id}`;
  const guard = useLeaveGuard(isDirty && !save.isSuccess && !remove.isSuccess);
  const title = warranty ? 'Edit warranty' : 'Add warranty';
  const isBusy = save.isPending || remove.isPending;
  const error = save.error ?? remove.error;

  const onTypeChange = (chosen: WarrantyType) => {
    setValue('type', chosen, { shouldDirty: true });
    if (warranty) return;
    // Suggestions depend on the type. What the user typed stays.
    const suggested = newWarrantyValues(item, chosen);
    for (const field of ['provider', 'startDate'] as const) {
      if (!dirtyFields[field]) {
        resetField(field, { defaultValue: suggested[field] });
      }
    }
  };
  const onLengthChange = (length: string) =>
    setValue('endDate', endAfterYears(startDate, parseInt(length)), {
      shouldDirty: true,
      shouldValidate: isSubmitted,
    });

  const goBack = (message: string) => ({
    onSuccess: () => {
      toast(message);
      router.replace(itemPath);
    },
  });
  const onSubmit = ({ coverage, claimPhone, ...values }: WarrantyFormValues) =>
    save.mutate(
      {
        ...values,
        coverage: coverage || null,
        claimPhone: claimPhone || null,
      },
      goBack('Warranty saved'),
    );
  const onDelete = () => {
    setConfirming(false);
    remove.mutate(warranty!.id, goBack('Warranty deleted'));
  };

  return (
    <>
      <AppBar title={title} onBack={() => guard.leave(itemPath)} />
      <form className="cv-form" noValidate onSubmit={handleSubmit(onSubmit)}>
        <div className="cv-desk-only">
          <h1>{title}</h1>
          <p className="cv-muted">{item.name}</p>
        </div>
        <ChoiceGroup
          label="Type"
          options={types.map((option) => WARRANTY_TYPES[option])}
          value={[WARRANTY_TYPES[type]]}
          onValueChange={([label]) =>
            onTypeChange(types.find((t) => WARRANTY_TYPES[t] === label)!)
          }
        />
        <TextField
          label="Who provides it"
          maxLength={100}
          hint={
            type === 'STANDARD'
              ? 'Usually the brand'
              : 'The shop or company you bought it from'
          }
          error={errors.provider?.message}
          {...register('provider')}
        />
        <Controller
          name="startDate"
          control={control}
          render={({ field }) => (
            <DateField
              label="Start date"
              ref={field.ref}
              name={field.name}
              value={field.value}
              onValueChange={field.onChange}
              error={errors.startDate?.message}
            />
          )}
        />
        {startDate && (
          <ChoiceGroup
            label="How long is it?"
            options={LENGTHS}
            value={LENGTHS.filter(
              (_, index) => endDate === endAfterYears(startDate, index + 1),
            )}
            onValueChange={([length]) => onLengthChange(length)}
          />
        )}
        <Controller
          name="endDate"
          control={control}
          render={({ field }) => (
            <DateField
              label="End date"
              ref={field.ref}
              name={field.name}
              value={field.value}
              onValueChange={field.onChange}
              error={
                startDate && endDate && endDate < startDate
                  ? END_BEFORE_START
                  : errors.endDate?.message
              }
            />
          )}
        />
        <TextArea
          label="What it covers"
          optional
          maxLength={1000}
          error={errors.coverage?.message}
          {...register('coverage')}
        />
        <TextField
          label="Claim phone number"
          optional
          type="tel"
          maxLength={20}
          hint="We’ll show a Call to claim button"
          error={errors.claimPhone?.message}
          {...register('claimPhone')}
        />
        {warranty && vault?.canDelete && (
          <Button
            variant="secondary"
            icon="trash-2"
            block
            disabled={isBusy}
            onClick={() => setConfirming(true)}
          >
            Delete warranty
          </Button>
        )}
        <div className="cv-save">
          {error && (
            <Banner
              kind="error"
              title={
                save.error
                  ? 'Your warranty wasn’t saved'
                  : 'Your warranty wasn’t deleted'
              }
            >
              {errorText(error)}
            </Banner>
          )}
          <Button
            type="submit"
            block
            disabled={isBusy}
            busyText={save.isPending ? 'Saving…' : undefined}
          >
            Save warranty
          </Button>
        </div>
      </form>
      {guard.dialog}
      <Dialog
        open={isConfirming}
        danger
        title="Delete this warranty?"
        confirmLabel="Delete"
        cancelLabel="Keep warranty"
        onClose={() => setConfirming(false)}
        onConfirm={onDelete}
      >
        <p>
          The dates and claim details will be deleted. {item.name} and its photos
          stay. You can’t undo this.
        </p>
      </Dialog>
    </>
  );
}
