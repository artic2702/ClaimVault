'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { LoadError } from '@/components/LoadError';
import { VaultSwitcher } from '@/components/VaultSwitcher';
import {
  Button,
  ButtonLink,
  CATEGORIES,
  Chip,
  EmptyState,
  FilterSelect,
  ItemCard,
  SearchBar,
  Skeleton,
  type WarrantyStatus,
} from '@/components/ui';
import {
  useBrands,
  useItems,
  type ItemFilters,
} from '@/hooks/useItems';
import { useCurrentVault } from '@/hooks/useVaults';

const SORTS: Record<
  string,
  Pick<ItemFilters, 'sortBy' | 'sortOrder'> & { label: string }
> = {
  end: { label: 'Ending first', sortBy: 'warrantyEnd', sortOrder: 'asc' },
  new: { label: 'Newest first', sortBy: 'purchaseDate', sortOrder: 'desc' },
  price: { label: 'Highest price', sortBy: 'price', sortOrder: 'desc' },
  name: { label: 'Name A to Z', sortBy: 'name', sortOrder: 'asc' },
};
const SORT_OPTIONS = Object.entries(SORTS).map(([value, { label }]) => ({
  value,
  label,
}));

const STATUSES: Record<WarrantyStatus, string> = {
  active: 'Active',
  expiring: 'Expiring soon',
  expired: 'Expired',
  none: 'No warranty',
};

export default function ItemsPage() {
  const pathname = usePathname();
  // Filters live in the URL, so Back and shared links keep them.
  const params = useSearchParams();
  const search = params.get('search') ?? '';
  const category = params.get('category') ?? '';
  const brand = params.get('brand') ?? '';
  const sort = SORTS[params.get('sort') ?? ''] ? params.get('sort')! : 'end';
  const status = params.get('warranty') ?? '';
  const warranty = status in STATUSES ? status : '';
  const isFiltered = Boolean(search || category || brand || warranty);

  const setParams = (changes: Record<string, string>) => {
    const next = new URLSearchParams(window.location.search);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    window.history.replaceState(null, '', next.size ? `?${next}` : pathname);
  };

  // The box updates at once; the search runs when typing pauses.
  const [typed, setTyped] = useState(search);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const applied = useRef(search);
  const applySearch = (value: string) => {
    applied.current = value;
    setParams({ search: value });
  };
  const onSearch = (value: string) => {
    setTyped(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => applySearch(value.trim()), 300);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  // A link or the Back button changed the search, not this box: match it.
  useEffect(() => {
    if (search === applied.current) return;
    applied.current = search;
    setTyped(search);
  }, [search]);

  const clearFilters = () => {
    clearTimeout(timer.current);
    setTyped('');
    applied.current = '';
    setParams({ search: '', category: '', brand: '', warranty: '' });
  };

  const vault = useCurrentVault();
  const brands = useBrands(vault.data?.id);
  const { sortBy, sortOrder } = SORTS[sort];
  const list = useItems(vault.data?.id, {
    search,
    category,
    brand,
    warranty,
    sortBy,
    sortOrder,
  });
  const items = list.data?.pages.flatMap((page) => page.items) ?? [];
  const total = list.data?.pages[0].total ?? 0;

  const { hasNextPage, isFetching, isError, fetchNextPage } = list;
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const end = endRef.current;
    if (!end || !hasNextPage || isFetching || isError) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) void fetchNextPage();
      },
      { rootMargin: '400px' },
    );
    observer.observe(end);
    return () => observer.disconnect();
  }, [hasNextPage, isFetching, isError, fetchNextPage]);

  if (list.data && total === 0 && !isFiltered && !list.isPlaceholderData) {
    return (
      <div className="cv-page">
        <div className="cv-pagehead">
          <h1>Your items</h1>
          <VaultSwitcher onSwitch={clearFilters} />
        </div>
        <EmptyState
          icon="package"
          title="Nothing saved yet"
          action={
            <ButtonLink icon="plus" href="/dashboard/items/new">
              Add your first item
            </ButtonLink>
          }
        >
          Everything you add shows up here, ready to search by name, brand or
          serial number.
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="cv-page">
      <div className="cv-pagehead">
        <h1>Your items</h1>
        <VaultSwitcher onSwitch={clearFilters} />
      </div>
      <SearchBar
        label="Search your items"
        placeholder="Search by name or brand"
        value={typed}
        onValueChange={onSearch}
      />
      <div className="cv-chips">
        <FilterSelect
          label="Category"
          value={category}
          onValueChange={(value) => setParams({ category: value })}
          options={CATEGORIES}
        />
        <FilterSelect
          label="Brand"
          value={brand}
          onValueChange={(value) => setParams({ brand: value })}
          options={(brands.data ?? []).map((b) => ({ value: b, label: b }))}
        />
        {Object.entries(STATUSES).map(([value, label]) => (
          <Chip
            key={value}
            selected={warranty === value}
            onClick={() =>
              setParams({ warranty: warranty === value ? '' : value })
            }
          >
            {label}
          </Chip>
        ))}
      </div>

      {vault.isError || (list.isError && !list.data) ? (
        <LoadError
          title="Your items didn’t load"
          onRetry={() => Promise.all([vault.refetch(), list.refetch()])}
        />
      ) : !list.data ? (
        <div className="cv-late">
          <Skeleton rows={5} height={98} />
        </div>
      ) : (
        <>
          <div className="cv-count">
            <p role="status">
              {total} {total === 1 ? 'item' : 'items'}
            </p>
            <FilterSelect
              required
              icon="arrow-up-down"
              label="Sort by"
              value={sort}
              onValueChange={(value) => setParams({ sort: value })}
              options={SORT_OPTIONS}
            />
          </div>
          <div className="cv-grid" aria-busy={list.isPlaceholderData}>
            {items.map((item) => (
              <ItemCard
                key={item.id}
                item={item}
                href={`/dashboard/items/${item.id}`}
              />
            ))}
          </div>
          {total === 0 && (
            <EmptyState
              icon="search"
              title="No items match"
              action={
                <Button variant="secondary" onClick={clearFilters}>
                  Clear search and filters
                </Button>
              }
            >
              Try a shorter word, or clear your filters.
            </EmptyState>
          )}
          {list.isFetchingNextPage && <Skeleton rows={2} height={98} />}
          {list.isError && (
            <LoadError
              title="The rest of your items didn’t load"
              onRetry={() => fetchNextPage()}
            />
          )}
          <div ref={endRef} />
        </>
      )}
    </div>
  );
}
