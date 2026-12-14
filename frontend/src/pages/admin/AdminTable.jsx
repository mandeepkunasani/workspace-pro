import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import useApi from '../../lib/useApi';
import { EmptyState, ErrorState, Pagination, Skeleton } from '../../components/ui';

// Shared list view: debounced search, select filters, server-side pagination.
export function useAdminList(url, initial = {}) {
  const [query, setQuery] = useState({ page: 1, pageSize: 20, ...initial });
  const [search, setSearch] = useState('');
  useEffect(() => { const t = setTimeout(() => setQuery((q) => ({ ...q, search: search || undefined, page: 1 })), 300); return () => clearTimeout(t); }, [search]);
  const params = Object.fromEntries(Object.entries(query).filter(([, v]) => v !== '' && v !== undefined));
  const result = useApi(url, { params });
  return { ...result, query, setFilter: (k, v) => setQuery((q) => ({ ...q, [k]: v || undefined, page: 1 })), setPage: (page) => setQuery((q) => ({ ...q, page })), search, setSearch };
}

export function Toolbar({ list, placeholder, filters = [], extra }) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      {placeholder && <label className="relative">
        <span className="sr-only">{placeholder}</span>
        <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
        <input value={list.search} onChange={(e) => list.setSearch(e.target.value)} placeholder={placeholder} className="h-9 w-64 rounded-md border border-line-strong bg-surface pl-8 pr-3 text-sm focus:border-lagoon focus:outline-none" />
      </label>}
      {filters.map(([key, label, options]) => (
        <select key={key} aria-label={label} value={list.query[key] || ''} onChange={(e) => list.setFilter(key, e.target.value)} className="h-9 rounded-md border border-line-strong bg-surface px-2 text-sm">
          <option value="">{label}</option>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      ))}
      <div className="flex-1" />{extra}
    </div>
  );
}

export function Table({ list, columns, empty = 'Nothing matches these filters.', onRowClick }) {
  if (list.error) return <ErrorState error={list.error} onRetry={list.reload} />;
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead><tr className="border-b border-line text-left text-[13px] text-muted">{columns.map((c) => <th key={c.label} className={`px-4 py-2.5 font-medium ${c.right ? 'text-right' : ''}`}>{c.label}</th>)}</tr></thead>
          <tbody className="divide-y divide-line">
            {list.loading && !list.data ? Array.from({ length: 6 }).map((_, i) => <tr key={i}>{columns.map((c) => <td key={c.label} className="px-4 py-3"><Skeleton className="h-4" /></td>)}</tr>)
              : list.data.items.map((row) => (
                <tr key={row.id} onClick={onRowClick ? () => onRowClick(row) : undefined} className={onRowClick ? 'cursor-pointer hover:bg-surface-2' : ''}>
                  {columns.map((c) => <td key={c.label} className={`px-4 py-3 align-middle ${c.right ? 'text-right' : ''}`}>{c.render(row)}</td>)}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      {list.data && !list.data.items.length && <div className="p-5"><EmptyState title="No results">{empty}</EmptyState></div>}
      {list.data && <div className="border-t border-line px-4 pb-3"><Pagination page={list.data.page} totalPages={list.data.totalPages} onChange={list.setPage} /></div>}
    </div>
  );
}
