'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useToast } from '@/components/ToastProvider';
import {
  AppBar,
  Banner,
  Button,
  CATEGORIES,
  DateField,
  Dialog,
  SelectField,
  TextField,
  type Category,
} from '@/components/ui';
import { useSaveItem } from '@/hooks/useItems';
import { setCurrentVault, useCurrentVault, useVaults } from '@/hooks/useVaults';
import { errorText } from '@/lib/api';
import {
  EXTRA_FIELDS,
  itemFormSchema,
  toFormValues,
  toPayload,
  todayInIndia,
  type Item,
  type ItemFormValues,
} from '@/lib/validations/item';

/**
 * While `active`, links on the page and closing the tab ask before leaving.
 * The browser's own Back button cannot be stopped this way.
 */
function useLeaveGuard(active: boolean) {
  const router = useRouter();
  const [leavingTo, setLeavingTo] = useState<string | null>(null);

  useEffect(() => {
    if (!active) return;
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element).closest?.('a[href]');
      const opensElsewhere =
        event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey;
      if (!link || opensElsewhere) return;
      event.preventDefault();
      event.stopPropagation();
      setLeavingTo(link.getAttribute('href'));
    };
    const onUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    document.addEventListener('click', onClick, true);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [active]);

  return {
    leave: (href: string) => (active ? setLeavingTo(href) : router.push(href)),
    dialog: (
      <Dialog
        open={leavingTo !== null}
        danger
        title="Leave without saving?"
        confirmLabel="Leave"
        cancelLabel="Keep editing"
        onClose={() => setLeavingTo(null)}
        onConfirm={() => router.push(leavingTo!)}
      >
        <p>What you typed on this page will be lost.</p>
      </Dialog>
    ),
  };
}

export function ItemForm({ item }: { item?: Item }) {
  const router = useRouter();
  const toast = useToast();
  const vaults = useVaults().data ?? [];
  const currentVault = useCurrentVault();
  const [chosenVaultId, setChosenVaultId] = useState<string>();
  const vaultId = chosenVaultId ?? currentVault.data?.id;
  const save = useSaveItem(vaultId, item);
  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors, isDirty },
  } = useForm<ItemFormValues>({
    resolver: zodResolver(itemFormSchema),
    defaultValues: toFormValues(item),
  });

  const category = useWatch({ control, name: 'category' }) as Category | '';
  const extra = category ? EXTRA_FIELDS[category] : undefined;
  const savedExtra = toFormValues(item).extra;

  const title = item ? 'Edit item' : 'Add item';
  const backTo = item ? `/dashboard/items/${item.id}` : '/dashboard/items';
  const guard = useLeaveGuard(isDirty && !save.isSuccess);

  const onSubmit = (values: ItemFormValues) =>
    save.mutate(toPayload(values, item), {
      onSuccess: (saved) => {
        toast('Item saved');
        if (!item) setCurrentVault(saved.vaultId);
        router.replace(`/dashboard/items/${saved.id}`);
      },
    });

  return (
    <>
      <AppBar title={title} onBack={() => guard.leave(backTo)} />
      <form className="cv-form" noValidate onSubmit={handleSubmit(onSubmit)}>
        <h1 className="cv-desk-only">{title}</h1>
        {!item && vaults.length > 1 && (
          <SelectField
            label="Vault"
            hint={
              vaults.find(({ id }) => id === vaultId)?.kind === 'FAMILY'
                ? 'Everyone in this vault can see it'
                : 'Only you can see it'
            }
            options={vaults.map(({ id, name }) => ({ value: id, label: name }))}
            value={vaultId ?? ''}
            onChange={(event) => setChosenVaultId(event.target.value)}
          />
        )}
        <TextField
          label="Item name"
          maxLength={150}
          error={errors.name?.message}
          {...register('name')}
        />
        <SelectField
          label="Category"
          placeholder="Choose a category"
          options={CATEGORIES}
          error={errors.category?.message}
          {...register('category', {
            onChange: (event: { target: { value: string } }) =>
              setValue(
                'extra',
                event.target.value === item?.category ? savedExtra : '',
              ),
          })}
        />
        {extra?.options ? (
          <SelectField
            key={extra.key}
            label={extra.label}
            optional
            placeholder={`Choose ${extra.label.toLowerCase()}`}
            options={[...new Set([...extra.options, savedExtra])]
              .filter(Boolean)
              .map((value) => ({ value, label: `${value} ${extra.unit}` }))}
            error={errors.extra?.message}
            {...register('extra')}
          />
        ) : (
          extra && (
            <TextField
              key={extra.key}
              label={extra.label}
              optional
              inputMode={extra.key === 'screenSizeInches' ? 'decimal' : 'numeric'}
              maxLength={15}
              hint={extra.hint}
              error={errors.extra?.message}
              {...register('extra')}
            />
          )
        )}
        <TextField
          label="Brand"
          optional
          maxLength={100}
          error={errors.brand?.message}
          {...register('brand')}
        />
        <TextField
          label="Price"
          optional
          prefix="₹"
          inputMode="decimal"
          error={errors.price?.message}
          {...register('price')}
        />
        <Controller
          name="purchaseDate"
          control={control}
          render={({ field }) => (
            <DateField
              label="Purchase date"
              ref={field.ref}
              name={field.name}
              value={field.value}
              onValueChange={field.onChange}
              max={todayInIndia()}
              error={errors.purchaseDate?.message}
            />
          )}
        />
        <TextField
          label="Serial number"
          optional
          maxLength={100}
          hint="On the box or the sticker at the back"
          error={errors.serialNumber?.message}
          {...register('serialNumber')}
        />
        <TextField
          label="Shop name"
          optional
          maxLength={150}
          error={errors.shopName?.message}
          {...register('shopName')}
        />
        <div className="cv-save">
          {(save.isError || currentVault.isError) && (
            <Banner kind="error" title="Your item wasn’t saved">
              {errorText((save.error ?? currentVault.error)!)}
            </Banner>
          )}
          <Button
            type="submit"
            block
            disabled={!vaultId}
            busyText={save.isPending ? 'Saving…' : undefined}
          >
            {item ? 'Save changes' : 'Save item'}
          </Button>
        </div>
      </form>
      {guard.dialog}
    </>
  );
}
