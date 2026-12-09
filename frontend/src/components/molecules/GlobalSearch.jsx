import { useEffect, useRef, useState } from 'react';
import { CreditCard, Palette } from 'lucide-react';
import { apiRequest } from '../../api/client';
import { useDebounce } from '../../hooks/useDebounce';
import { Badge, Icon, Skeleton, Text } from '../atoms';
import { SearchInput } from './SearchInput';

const TYPE_ICONS = {
  MINE_PERMIT: CreditCard,
  SIMPER: CreditCard,
  KIMPER: CreditCard,
  CONTRACTOR_PERMIT: CreditCard,
  TEMPLATE: Palette,
};

export function GlobalSearch({ onSelectResult, className }) {
  const [query, setQuery] = useState('');
  const debounced = useDebounce(query.trim(), 350);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState([]);

  const containerRef = useRef(null);
  const reqIdRef = useRef(0);

  useEffect(() => {
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) setOpen(false);
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  useEffect(() => {
    if (debounced.length < 2) {
      setItems([]);
      setLoading(false);
      return;
    }
    const reqId = ++reqIdRef.current;
    setLoading(true);
    apiRequest('/search', { params: { q: debounced } })
      .then((res) => {
        if (reqId === reqIdRef.current) setItems(res.items || []);
      })
      .catch(() => {
        if (reqId === reqIdRef.current) setItems([]);
      })
      .finally(() => {
        if (reqId === reqIdRef.current) setLoading(false);
      });
  }, [debounced]);

  const handlePick = (item) => {
    setOpen(false);
    setQuery('');
    onSelectResult?.(item.target_tab, item.term);
  };

  return (
    <div ref={containerRef} className={`relative w-full max-w-[380px] min-w-0 ${className || ''}`}>
      <SearchInput
        value={query}
        onChange={(val) => {
          setQuery(val);
          setOpen(val.trim().length > 0);
        }}
        onFocus={() => query.trim().length > 0 && setOpen(true)}
        placeholder="Search PRM #, SMP #, KMP #, holder name, NIK..."
        className="w-full h-[38px]"
      />

      {open && (
        <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-50 bg-surface shadow-lg max-h-[420px] overflow-y-auto scrollbar-compact">
          {query.trim().length < 2 ? (
            <div className="p-4 text-[12px] text-ink-muted">
              Type at least 2 characters to search Permit Cards, SIMPER, KIMPER, or Templates.
            </div>
          ) : loading ? (
            <div className="p-4 flex flex-col gap-2.5">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
            </div>
          ) : items.length === 0 ? (
            <div className="p-4 text-[14px] text-ink-muted text-center">
              No results found for &quot;{debounced}&quot;.
            </div>
          ) : (
            <div className="flex flex-col py-1">
              {items.map((item, idx) => {
                const TypeIcon = TYPE_ICONS[item.type] || CreditCard;
                return (
                  <button
                    key={`${item.type}-${item.term}-${idx}`}
                    type="button"
                    onClick={() => handlePick(item)}
                    className="w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2 hover:bg-sky-tint cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon as={TypeIcon} size="sm" className="text-brand shrink-0" />
                      <div className="min-w-0">
                        <Text as="div" size="md" weight="bold" tone="primary" className="truncate">
                          {item.title}
                        </Text>
                        <Text as="div" size="sm" tone="muted" className="truncate">
                          {item.subtitle}
                        </Text>
                      </div>
                    </div>
                    <Badge variant="sky">{item.type}</Badge>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
