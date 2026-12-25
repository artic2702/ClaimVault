'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { Fragment, useState, type ReactNode } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { BarcodeScanner, type FoundCode } from '@/components/BarcodeScanner';
import { BlobImage } from '@/components/BlobImage';
import { ReceiptScanner, type Scan } from '@/components/ReceiptScanner';
import { useToast } from '@/components/ToastProvider';
import {
  AppBar,
  Banner,
  Button,
  CATEGORIES,
  DateField,
  SelectField,
  TextField,
  type Category,
} from '@/components/ui';
import { useSaveItem } from '@/hooks/useItems';
import { setCurrentVault, useCurrentVault, useVaults } from '@/hooks/useVaults';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import { useAttachBill } from '@/hooks/usePhotos';
import { errorText } from '@/lib/api';
import type { ScanField } from '@/lib/receipt';
import { todayInIndia } from '@/lib/today';
import {
  EXTRA_FIELDS,
  itemFormSchema,
  toFormValues,
  toPayload,
  type Item,
  type ItemFormValues,
} from '@/lib/validations/item';

/** In the order of the form, as they are called in a sentence. */
const FIELD_NAMES: Record<ScanField, string> = {
  name: 'item name',
  category: 'category',
  extra: 'size',
  brand: 'brand',
  price: 'price',
  purchaseDate: 'date',
  serialNumber: 'serial number',
  shopName: 'shop name',
};
const FIELDS = Object.keys(FIELD_NAMES) as ScanField[];

function sentenceList(names: string[]): string {
  return names.length < 2
    ? names.join('')
    : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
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
    getValues,
    formState: { errors, isDirty, isSubmitted },
  } = useForm<ItemFormValues>({
    resolver: zodResolver(itemFormSchema),
    defaultValues: toFormValues(item),
  });

  const category = useWatch({ control, name: 'category' }) as Category | '';
  const extra = category ? EXTRA_FIELDS[category] : undefined;
  const savedExtra = toFormValues(item).extra;

  const backTo = item ? `/dashboard/items/${item.id}` : '/dashboard/items';

  const attach = useAttachBill();
  const [isScanning, setIsScanning] = useState(false);
  const [isReadingCode, setIsReadingCode] = useState(false);
  const [scan, setScan] = useState<Scan>();
  /** Fields that still have the value from the bill: "check" was unclear. */
  const [marks, setMarks] = useState<
    Partial<Record<ScanField, 'filled' | 'check'>>
  >({});
  const [isPhotoLost, setIsPhotoLost] = useState(false);
  const isRead = FIELDS.some((field) => scan?.fields[field]);
  const toCheck = FIELDS.filter((field) => marks[field] === 'check');
  const title = item ? 'Edit item' : isRead ? 'Check the details' : 'Add item';

  const guard = useLeaveGuard(
    (isDirty || scan !== undefined) && !save.isSuccess,
  );

  const onScan = (next: Scan) => {
    const nextMarks: typeof marks = {};
    for (const field of FIELDS) {
      // What the user typed is right, whatever the bill says.
      if (getValues(field) && !marks[field]) continue;
      // A size belongs to its category, and the user may have chosen another.
      const isOther =
        field === 'extra' &&
        next.fields.category?.value !== getValues('category');
      const found = isOther ? undefined : next.fields[field];
      const value = found?.value ?? '';
      setValue(field, field === 'price' ? value.replace(/\.00$/, '') : value, {
        shouldDirty: true,
      });
      if (found) nextMarks[field] = found.sure ? 'filled' : 'check';
    }
    setMarks(nextMarks);
    setScan(next);
    setIsScanning(false);
  };
  const mark = (field: ScanField, value?: 'filled') =>
    setMarks((current) => ({ ...current, [field]: value }));
  const nameOf = (field: ScanField) =>
    field === 'extra' && extra?.key === 'imei'
      ? 'IMEI number'
      : FIELD_NAMES[field];
  /** How a field shows that its value came from the bill. */
  const fromBill = (field: ScanField) => ({
    filled: marks[field] === 'filled',
    warning:
      marks[field] === 'check'
        ? `Please check this ${nameOf(field)}`
        : undefined,
  });

  const onCode = ({ kind, value }: FoundCode) => {
    setIsReadingCode(false);
    const category = getValues('category');
    const isPhone = kind === 'imei' && (!category || category === 'PHONE');
    const options = { shouldDirty: true, shouldValidate: isSubmitted };
    if (isPhone) setValue('category', 'PHONE', options);
    setValue(isPhone ? 'extra' : 'serialNumber', value, options);
    toast(isPhone ? 'IMEI number added' : 'Serial number added');
  };

  const openItem = (saved: Item) => {
    toast('Item saved');
    if (!item) setCurrentVault(saved.vaultId);
    router.replace(`/dashboard/items/${saved.id}`);
  };
  const attachBill = (saved: Item) =>
    attach.mutate(
      { itemId: saved.id, bill: scan!.bill },
      {
        onSuccess: () => openItem(saved),
        onError: () => setIsPhotoLost(true),
      },
    );

  const onSubmit = (values: ItemFormValues) =>
    save.mutate(toPayload(values, item), {
      onSuccess: scan ? attachBill : openItem,
    });

  const inputs: Record<ScanField, ReactNode> = {
    name: (
      <TextField
        label="Item name"
        maxLength={150}
        {...fromBill('name')}
        error={errors.name?.message}
        {...register('name', { onChange: () => mark('name') })}
      />
    ),
    category: (
      <SelectField
        label="Category"
        placeholder="Choose a category"
        options={CATEGORIES}
        {...fromBill('category')}
        error={errors.category?.message}
        {...register('category', {
          onChange: (event: { target: { value: string } }) => {
            mark('category');
            mark('extra');
            setValue(
              'extra',
              event.target.value === item?.category ? savedExtra : '',
            );
          },
        })}
      />
    ),
    extra: extra?.options ? (
      <SelectField
        key={extra.key}
        label={extra.label}
        optional
        placeholder={`Choose ${extra.label.toLowerCase()}`}
        options={[
          ...new Set([
            ...extra.options,
            savedExtra,
            scan?.fields.extra?.value ?? '',
          ]),
        ]
          .filter(Boolean)
          .map((value) => ({ value, label: `${value} ${extra.unit}` }))}
        {...fromBill('extra')}
        error={errors.extra?.message}
        {...register('extra', { onChange: () => mark('extra') })}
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
          {...fromBill('extra')}
          error={errors.extra?.message}
          {...register('extra', { onChange: () => mark('extra') })}
        />
      )
    ),
    brand: (
      <TextField
        label="Brand"
        optional
        maxLength={100}
        {...fromBill('brand')}
        error={errors.brand?.message}
        {...register('brand', { onChange: () => mark('brand') })}
      />
    ),
    price: (
      <TextField
        label="Price"
        optional
        prefix="₹"
        inputMode="decimal"
        {...fromBill('price')}
        error={errors.price?.message}
        {...register('price', { onChange: () => mark('price') })}
      />
    ),
    purchaseDate: (
      <Controller
        name="purchaseDate"
        control={control}
        render={({ field }) => (
          <DateField
            label="Purchase date"
            ref={field.ref}
            name={field.name}
            value={field.value}
            onValueChange={(value) => {
              mark('purchaseDate');
              field.onChange(value);
            }}
            max={todayInIndia()}
            {...fromBill('purchaseDate')}
            error={errors.purchaseDate?.message}
          />
        )}
      />
    ),
    serialNumber: (
      <TextField
        label="Serial number"
        optional
        maxLength={100}
        hint={
          isRead
            ? 'Not on the bill. Look on the sticker at the back.'
            : 'On the box or the sticker at the back'
        }
        {...fromBill('serialNumber')}
        error={errors.serialNumber?.message}
        {...register('serialNumber', {
          onChange: () => mark('serialNumber'),
        })}
      />
    ),
    shopName: (
      <TextField
        label="Shop name"
        optional
        maxLength={150}
        {...fromBill('shopName')}
        error={errors.shopName?.message}
        {...register('shopName', { onChange: () => mark('shopName') })}
      />
    ),
  };
  // Details to check come first. They stay there once checked, so that nothing
  // jumps away from under a finger.
  const isUnclear = (field: ScanField) => scan?.fields[field]?.sure === false;
  const order = [
    ...FIELDS.filter(isUnclear),
    ...FIELDS.filter((field) => !isUnclear(field)),
  ];

  if (save.data && isPhotoLost) {
    const saved = save.data;
    return (
      <>
        <AppBar title={title} onBack={() => openItem(saved)} />
        <div className="cv-form cv-form--end">
          <h1 className="cv-desk-only">{title}</h1>
          <Banner kind="error" title="The photo of your bill wasn’t saved">
            Your item is saved. Try again, or add a photo to the item later.
          </Banner>
          <Button
            block
            busyText={attach.isPending ? 'Saving…' : undefined}
            onClick={() => attachBill(saved)}
          >
            Try again
          </Button>
          <Button block variant="secondary" onClick={() => openItem(saved)}>
            Continue without the photo
          </Button>
        </div>
      </>
    );
  }

  return (
    <>
      <AppBar title={title} onBack={() => guard.leave(backTo)} />
      <form className="cv-form" noValidate onSubmit={handleSubmit(onSubmit)}>
        <h1 className="cv-desk-only">{title}</h1>
        {!item && !scan && (
          <>
            <div className="cv-scan">
              <p>Have the bill with you? Scan it and we fill in the details.</p>
              <Button
                block
                icon="scan-text"
                onClick={() => setIsScanning(true)}
              >
                Scan receipt
              </Button>
              <Button
                block
                variant="secondary"
                icon="scan-barcode"
                onClick={() => setIsReadingCode(true)}
              >
                Scan barcode
              </Button>
            </div>
            <h2>Or type the details</h2>
          </>
        )}
        {scan?.problem && (
          <Banner kind="warning" title={scan.problem.title}>
            {scan.problem.text}
          </Banner>
        )}
        {isRead &&
          (toCheck.length > 0 ? (
            <Banner
              kind="warning"
              title={`Please check ${toCheck.length} ${toCheck.length === 1 ? 'detail' : 'details'}`}
            >
              {`The ${sentenceList(toCheck.map(nameOf))} on the bill ${toCheck.length === 1 ? 'was' : 'were'} hard to read.`}
            </Banner>
          ) : (
            <Banner kind="success" title="Ready to save">
              Look over the details once more.
            </Banner>
          ))}
        {scan && (
          <div className="cv-scanrow">
            <BlobImage blob={scan.bill} alt="Your bill" />
            <Button
              variant="quiet"
              icon="scan-text"
              onClick={() => setIsScanning(true)}
            >
              Scan again
            </Button>
          </div>
        )}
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
        {order.map((field) => (
          <Fragment key={field}>
            {inputs[field]}
            {marks[field] === 'check' && (
              <Button variant="secondary" onClick={() => mark(field, 'filled')}>
                {`The ${nameOf(field)} is right`}
              </Button>
            )}
          </Fragment>
        ))}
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
            busyText={
              save.isPending || attach.isPending || attach.isSuccess
                ? 'Saving…'
                : undefined
            }
          >
            {item ? 'Save changes' : 'Save item'}
          </Button>
        </div>
      </form>
      {guard.dialog}
      {isReadingCode && (
        <BarcodeScanner
          onClose={() => setIsReadingCode(false)}
          onFound={onCode}
        />
      )}
      {isScanning && (
        <ReceiptScanner onClose={() => setIsScanning(false)} onScan={onScan} />
      )}
    </>
  );
}
