import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CircleCheck, CircleMinus, Crown, Loader2, Package } from 'lucide-react';
import { toast } from 'sonner';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { AdminConfirm, AdminMessage, AdminRefresh, AdminSearch } from '@/components/admin/AdminPrimitives';
import { useAdminQuery } from '@/components/admin/useAdminQuery';
import { AssetArtwork } from '@/components/clubAssets/AssetArtwork';
import { describeAsset } from '@/components/clubAssets/catalog';
import { Button } from '@/components/ui/button';
import { useClubAssets } from '@/hooks/useClubAssets';
import { supabase } from '@/integrations/supabase/client';
import { QUERY_TIMEOUT_MS, withTimeout } from '@/lib/asyncGuards';
import { cn } from '@/lib/utils';
import { CATEGORY_META, type PlatformAsset } from '@/types/assets';

type Asset = PlatformAsset & { installs: number | null };
type Setting = 'is_active' | 'is_premium';

async function fetchAssets(): Promise<Asset[]> {
  // A related count keeps installation totals accurate above the API row limit.
  const { data, error } = await withTimeout(
    supabase.from('platform_assets').select('*, club_installed_assets(count)').order('sort_order').order('name'),
    QUERY_TIMEOUT_MS, 'asset catalog',
  );
  if (error) throw error;
  return data.map(({ club_installed_assets, ...asset }) => ({
    ...asset as PlatformAsset, installs: club_installed_assets?.[0]?.count ?? null,
  }));
}

export default function AdminAssetCatalogPage() {
  const client = useQueryClient();
  const { refresh } = useClubAssets();
  const { queryKey, data, isFetching, isError, refetch } = useAdminQuery('catalog', fetchAssets);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [pending, setPending] = useState<{ id: string; setting: Setting } | null>(null);

  async function update(asset: Asset, setting: Setting) {
    if (pending || isFetching) return;
    setPending({ id: asset.id, setting });
    const next = !asset[setting];
    const change = (value: boolean) => client.setQueryData<Asset[]>(queryKey, previous =>
      previous?.map(row => row.id === asset.id ? { ...row, [setting]: value } : row));
    change(next);
    try {
      const { error } = await withTimeout(
        supabase.from('platform_assets').update(setting === 'is_active' ? { is_active: next } : { is_premium: next })
          .eq('id', asset.id).eq(setting, asset[setting]).select('id').single(),
        QUERY_TIMEOUT_MS, 'save asset setting',
      );
      if (error) throw error;
      toast.success(`${asset.name} updated for all clubs`);
      void refresh();
    } catch {
      change(!next);
      toast.error('Could not confirm the update. Refresh to check the current setting.');
    } finally {
      setPending(null);
    }
  }

  const assets = data ?? [];
  const filtered = assets.filter(asset => {
    if (status === 'active' && !asset.is_active) return false;
    if (status === 'inactive' && asset.is_active) return false;
    if (status === 'premium' && !asset.is_premium) return false;
    return describeAsset(asset).search.includes(query.trim().toLowerCase());
  });

  return (
    <AdminLayout title="Asset Catalog" subtitle="Availability and premium settings apply to all clubs.">
      {data && (
        <dl className="admin-panel mb-4 grid grid-cols-3 divide-x py-3 text-center">
          {[
            ['Assets', assets.length],
            ['Active', assets.filter(asset => asset.is_active).length],
            ['Installs', assets.some(asset => asset.installs === null) ? '—' : assets.reduce((sum, asset) => sum + (asset.installs ?? 0), 0)],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs font-semibold text-muted-foreground">{label}</dt>
              <dd className="mt-0.5 text-xl font-extrabold tabular-nums">{value.toLocaleString()}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="min-w-0 basis-full sm:flex-1">
          <AdminSearch label="Search assets" value={query} onChange={setQuery} />
        </div>
        <select aria-label="Filter by status" value={status} onChange={event => setStatus(event.target.value)}
          className="min-h-11 min-w-0 flex-1 rounded-xl border bg-card px-3 font-semibold sm:flex-none sm:text-sm">
          <option value="all">All assets</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="premium">Premium</option>
        </select>
        <AdminRefresh onClick={() => void refetch()} loading={isFetching} disabled={!!pending} />
      </div>

      {isError ? (
        <AdminMessage retry={() => void refetch()}>Couldn’t load the asset catalog.</AdminMessage>
      ) : !data ? (
        <AdminMessage loading>Loading assets…</AdminMessage>
      ) : !assets.length ? (
        <AdminMessage icon={Package}>The catalog is empty.</AdminMessage>
      ) : !filtered.length ? (
        <AdminMessage icon={Package}>
          No assets match these filters.
          <Button variant="outline" className="page-action" onClick={() => { setQuery(''); setStatus('all'); }}>Clear filters</Button>
        </AdminMessage>
      ) : (
        <>
          <p role="status" className="mb-3 text-sm text-muted-foreground">{filtered.length} of {assets.length} assets</p>
          <div className="admin-grid">
            {filtered.map(asset => {
              const { name } = describeAsset(asset);
              const active = asset.is_active;
              const premium = asset.is_premium;
              const busy = pending?.id === asset.id;
              const availability = active ? 'Deactivate' : 'Activate';
              const tier = premium ? 'Remove premium' : 'Mark as premium';
              return (
                <article key={asset.id} className="admin-panel flex flex-col gap-4 p-3.5" aria-busy={busy}>
                  <div className="flex flex-1 items-start gap-3">
                    <div className="h-[4.75rem] w-[5.75rem] shrink-0">
                      <AssetArtwork asset={asset} className={cn('rounded-xl', !active && 'grayscale')} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-muted-foreground">{CATEGORY_META[asset.category]?.label ?? asset.category}</p>
                      <h2 className="my-1 text-base font-extrabold leading-tight">{name}</h2>
                      <p className="text-xs text-muted-foreground">
                        {asset.installs ?? '—'} {asset.installs === 1 ? 'club' : 'clubs'} · {asset.slug}
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <AdminConfirm title={`${availability} ${name}?`} action={availability} onConfirm={() => void update(asset, 'is_active')}
                      description={active
                        ? 'This hides the asset from every club, including clubs that already installed it. Their installation settings will be kept.'
                        : 'This makes the asset available in every club’s library. Clubs with an enabled installation can use it again.'}>
                      <Button variant="outline" disabled={!!pending || isFetching} aria-label={`${active ? 'Active' : 'Inactive'} · ${availability} ${name}`} title={`${availability} ${name}`}
                        className={cn('min-h-11 gap-1.5 rounded-xl px-1 text-[13px]', active && 'border-primary/25 bg-primary/10 text-primary')}>
                        {busy && pending.setting === 'is_active' ? <Loader2 className="motion-safe:animate-spin" aria-hidden />
                          : active ? <CircleCheck aria-hidden /> : <CircleMinus aria-hidden />}
                        {active ? 'Active' : 'Inactive'}
                      </Button>
                    </AdminConfirm>
                    <AdminConfirm title={premium ? `Remove premium from ${name}?` : `Mark ${name} as premium?`}
                      description={`This sets the catalog label to ${premium ? 'standard' : 'premium'} for all clubs. Availability stays the same.`}
                      action={tier} onConfirm={() => void update(asset, 'is_premium')}>
                      <Button variant="outline" disabled={!!pending || isFetching} aria-label={`${premium ? 'Premium' : 'Standard'} · ${tier} · ${name}`} title={tier}
                        className={cn('min-h-11 gap-1.5 rounded-xl px-1 text-[13px]', premium && 'border-gold/30 bg-gold/10')}>
                        {busy && pending.setting === 'is_premium' ? <Loader2 className="motion-safe:animate-spin" aria-hidden />
                          : <Crown aria-hidden className={premium ? 'text-gold' : 'text-muted-foreground'} />}
                        {premium ? 'Premium' : 'Standard'}
                      </Button>
                    </AdminConfirm>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </AdminLayout>
  );
}
