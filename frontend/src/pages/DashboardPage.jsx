import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Clock,
  CreditCard,
  Palette,
  RefreshCw,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { Badge, Button, Heading, Icon, Skeleton, Surface, Text } from '../components/atoms';
import { StatCard } from '../components/molecules';
import { useToast } from '../context/ToastContext';
import { CARD_TYPE_LABELS, formatTime, getStatusBadgeVariant } from '../utils/format';

export function DashboardPage({ onNavigate }) {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    apiRequest('/analytics/overview')
      .then((res) => setData(res))
      .catch((err) => toast.error(err.message || 'Failed to load permit card analytics.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading && !data) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        {[1, 2, 3, 4].map((i) => (
          <Surface key={i} elevation="sm" className="p-5 flex flex-col gap-3">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-8 w-20" />
            <Skeleton className="h-3 w-40" />
          </Surface>
        ))}
      </div>
    );
  }

  const kpis = data?.kpis || {};
  const byType = data?.by_type || [];
  const expiringSoon = data?.expiring_soon_cards || [];
  const pendingCards = data?.pending_cards || [];
  const maxType = Math.max(1, ...byType.map((b) => b.count || 0));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <Button
            variant="primary"
            onClick={() => onNavigate?.('cards')}
            leftIcon={<Icon as={CreditCard} size="sm" />}
          >
            Issue / Manage Permit Cards
          </Button>
          <Button
            variant="white"
            onClick={() => onNavigate?.('templates')}
            leftIcon={<Icon as={Palette} size="sm" />}
          >
            Card Templates Studio ({kpis.active_templates ?? 0})
          </Button>
        </div>
        <Button variant="white" onClick={load} leftIcon={<Icon as={RefreshCw} size="sm" />}>
          Refresh
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <StatCard
          label="Active Issued Cards"
          value={String(kpis.active_issued ?? 0)}
          subtext={`Out of ${kpis.total_cards ?? 0} total permit / SIMPER / KIMPER records`}
          icon={BadgeCheck}
        />
        <StatCard
          label="Pending KTT / HSE Approval"
          value={String(kpis.pending_approval ?? 0)}
          subtext="New permit requests waiting for verification"
          icon={Clock}
        />
        <StatCard
          label="Expiring Within 30 Days"
          value={String(kpis.expiring_soon ?? 0)}
          subtext="Schedule medical & practical renewal soon"
          icon={AlertTriangle}
        />
        <StatCard
          label="Active Card Templates"
          value={String(kpis.active_templates ?? 0)}
          subtext="Mine Permit, SIMPER, KIMPER & Contractor CR80"
          icon={Palette}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Surface elevation="sm" className="p-5 flex flex-col gap-4">
          <div>
            <Heading as="h2" size="lg">Cards by Type</Heading>
            <Text size="sm" tone="muted">Distribution across Mine Permit, SIMPER, KIMPER &amp; Contractor</Text>
          </div>
          <div className="flex flex-col gap-3">
            {byType.map((row) => {
              const pct = Math.round(((row.count || 0) / maxType) * 100);
              return (
                <div key={row.card_type} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="font-bold text-ink">
                      {CARD_TYPE_LABELS[row.card_type] || row.card_type}
                    </span>
                    <span className="font-bold text-brand">{row.count}</span>
                  </div>
                  <div className="w-full h-2.5 bg-canvas">
                    <div
                      className="h-full bg-brand"
                      style={{ width: `${Math.max(row.count > 0 ? 10 : 0, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Surface>

        <Surface elevation="sm" className="p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div>
              <Heading as="h2" size="lg">Expiring Soon ({expiringSoon.length})</Heading>
              <Text size="sm" tone="muted">Issued cards expiring in ≤ 30 days or already expired</Text>
            </div>
            <Button variant="ghost" size="sm" onClick={() => onNavigate?.('cards')}>
              View All <Icon as={ArrowRight} size={14} />
            </Button>
          </div>
          {expiringSoon.length === 0 ? (
            <div className="bg-canvas p-4 text-[13px] text-ink-muted">
              No issued cards are expiring within the next 30 days.
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {expiringSoon.map((c) => (
                <div key={c.id} className="bg-canvas p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-ink text-[13px] truncate">{c.holder_name}</div>
                    <div className="text-[11px] text-ink-muted">
                      {c.card_number} &bull; {CARD_TYPE_LABELS[c.card_type] || c.card_type} &bull; Exp {c.expiry_date}
                    </div>
                  </div>
                  <Badge variant={c.days_remaining < 0 ? 'danger' : 'sky'}>
                    {c.days_remaining < 0 ? 'EXPIRED' : `${c.days_remaining}d left`}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </Surface>

        <Surface elevation="sm" className="p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div>
              <Heading as="h2" size="lg">Pending Approval ({pendingCards.length})</Heading>
              <Text size="sm" tone="muted">Awaiting HSE Manager / KTT approval</Text>
            </div>
            <Button variant="ghost" size="sm" onClick={() => onNavigate?.('cards')}>
              Review <Icon as={ArrowRight} size={14} />
            </Button>
          </div>
          {pendingCards.length === 0 ? (
            <div className="bg-canvas p-4 text-[13px] text-ink-muted">
              All card applications have been processed!
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {pendingCards.map((c) => (
                <div key={c.id} className="bg-canvas p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-ink text-[13px] truncate">{c.holder_name}</div>
                    <div className="text-[11px] text-ink-muted">
                      {c.card_number} &bull; {c.company_name} &bull; {c.request_date} {formatTime(c.request_time)}
                    </div>
                  </div>
                  <Badge variant={getStatusBadgeVariant(c.card_type)}>
                    {CARD_TYPE_LABELS[c.card_type] || c.card_type}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </Surface>
      </div>
    </div>
  );
}
