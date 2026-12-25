'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { AddPhotoSheet } from '@/components/AddPhotoSheet';
import { useToast } from '@/components/ToastProvider';
import {
  AppBar,
  Banner,
  Button,
  ChoiceGroup,
  DateField,
  Dialog,
  ItemThumb,
  TextArea,
  TextField,
} from '@/components/ui';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import { useDeleteService, useSaveService } from '@/hooks/useServices';
import { useVaults } from '@/hooks/useVaults';
import { errorText } from '@/lib/api';
import { todayInIndia } from '@/lib/today';
import type { Item } from '@/lib/validations/item';
import {
  SERVICE_TYPES,
  serviceFormSchema,
  toServiceValues,
  type ServiceFormValues,
  type ServiceRecord,
  type ServiceType,
} from '@/lib/validations/service';

const TYPES = Object.keys(SERVICE_TYPES) as ServiceType[];

/** Adds a repair, service or claim to the item, or edits the given one. */
export function ServiceForm({
  item,
  record,
}: {
  item: Item;
  record?: ServiceRecord;
}) {
  const router = useRouter();
  const toast = useToast();
  const vault = useVaults().data?.find(({ id }) => id === item.vaultId);
  const save = useSaveService(item.id, record?.id);
  const remove = useDeleteService(item.id);
  const [isConfirming, setConfirming] = useState(false);
  const [isAddingBill, setAddingBill] = useState(false);
  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors, isDirty },
  } = useForm<ServiceFormValues>({
    resolver: zodResolver(serviceFormSchema),
    defaultValues: toServiceValues(record),
  });
  const [type, bill] = useWatch({ control, name: ['type', 'bill'] });

  const itemPath = `/dashboard/items/${item.id}`;
  const guard = useLeaveGuard(isDirty && !save.isSuccess && !remove.isSuccess);
  const title = record ? 'Edit service record' : 'Add service record';
  const isBusy = save.isPending || remove.isPending;
  const error = save.error ?? remove.error;
  // Taking away a saved bill deletes it for everyone in the vault.
  const canRemoveBill = bill?.id !== record?.bill?.id || vault?.canDelete;

  const goBack = (message: string) => ({
    onSuccess: () => {
      toast(message);
      router.replace(itemPath);
    },
  });
  const onSubmit = ({ bill, cost, centre, ...values }: ServiceFormValues) =>
    save.mutate(
      {
        ...values,
        cost: cost || null,
        centre: centre || null,
        billPhotoId: bill?.id ?? null,
      },
      goBack('Record saved'),
    );
  const onDelete = () => {
    setConfirming(false);
    remove.mutate(record!.id, goBack('Record deleted'));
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
          label="What was it?"
          options={TYPES.map((option) => SERVICE_TYPES[option])}
          value={[SERVICE_TYPES[type]]}
          onValueChange={([label]) =>
            setValue('type', TYPES.find((t) => SERVICE_TYPES[t] === label)!, {
              shouldDirty: true,
            })
          }
        />
        <Controller
          name="date"
          control={control}
          render={({ field }) => (
            <DateField
              label="Date"
              max={todayInIndia()}
              ref={field.ref}
              name={field.name}
              value={field.value}
              onValueChange={field.onChange}
              error={errors.date?.message}
            />
          )}
        />
        <TextArea
          label="What was done"
          maxLength={1000}
          placeholder="Filter cleaning and gas check"
          error={errors.description?.message}
          {...register('description')}
        />
        <TextField
          label="Cost"
          optional
          prefix="₹"
          inputMode="decimal"
          hint="Leave empty if there was no charge"
          error={errors.cost?.message}
          {...register('cost')}
        />
        <TextField
          label="Service centre"
          optional
          maxLength={150}
          error={errors.centre?.message}
          {...register('centre')}
        />
        <div className="cv-field">
          <span className="cv-legend">
            Bill photo <span>(optional)</span>
          </span>
          {bill ? (
            <div className="cv-billrow">
              <ItemThumb category={item.category} photo={bill.url} size={88} />
              {canRemoveBill && (
                <Button
                  variant="quiet"
                  icon="trash-2"
                  onClick={() => setValue('bill', null, { shouldDirty: true })}
                >
                  Remove photo
                </Button>
              )}
            </div>
          ) : (
            <Button
              variant="secondary"
              icon="camera"
              block
              onClick={() => setAddingBill(true)}
            >
              Add bill photo
            </Button>
          )}
        </div>
        {record && vault?.canDelete && (
          <Button
            variant="secondary"
            icon="trash-2"
            block
            disabled={isBusy}
            onClick={() => setConfirming(true)}
          >
            Delete record
          </Button>
        )}
        <div className="cv-save">
          {error && (
            <Banner
              kind="error"
              title={
                save.error
                  ? 'Your record wasn’t saved'
                  : 'Your record wasn’t deleted'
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
            Save record
          </Button>
        </div>
      </form>
      {guard.dialog}
      {isAddingBill && (
        <AddPhotoSheet
          itemId={item.id}
          initialType="SERVICE_BILL"
          onUploaded={(photo) => {
            setValue('bill', photo, { shouldDirty: true });
            setAddingBill(false);
          }}
          onClose={() => setAddingBill(false)}
        />
      )}
      <Dialog
        open={isConfirming}
        danger
        title="Delete this record?"
        confirmLabel="Delete"
        cancelLabel="Keep record"
        onClose={() => setConfirming(false)}
        onConfirm={onDelete}
      >
        <p>
          This {SERVICE_TYPES[record?.type ?? type].toLowerCase()}
          {record?.bill && ' and its bill photo'} will be deleted for everyone in
          this vault. You can’t undo this.
        </p>
      </Dialog>
    </>
  );
}
