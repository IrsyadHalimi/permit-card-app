import { useEffect, useMemo, useState } from 'react';
import { Layers, Palette, Pencil, Plus, Save, X } from 'lucide-react';
import { apiRequest } from '../api/client';
import { PermitCardVisual } from '../components/PermitCardVisual';
import {
  Badge,
  Button,
  Heading,
  Icon,
  Surface,
  Switch,
  Text,
  Textarea,
  TextInput,
} from '../components/atoms';
import { FormField, Pagination, SearchInput, SelectDropdown } from '../components/molecules';
import { DataTable } from '../components/organisms';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useDebounce } from '../hooks/useDebounce';
import { usePaginatedQuery } from '../hooks/usePaginatedQuery';
import { usePersistedState } from '../hooks/usePersistedState';
import {
  CARD_TYPE_LABELS,
  CARD_TYPE_OPTIONS,
  getStatusBadgeVariant,
  ORIENTATION_OPTIONS,
  UNIT_CATEGORY_OPTIONS,
} from '../utils/format';

const COLOR_PRESETS = [
  { name: 'Mine Permit Navy', primary: '#1E3A8A', accent: '#0284C7' },
  { name: 'SIMPER Emerald', primary: '#065F46', accent: '#10B981' },
  { name: 'KIMPER Amber', primary: '#9A3412', accent: '#F59E0B' },
  { name: 'Contractor Slate', primary: '#334155', accent: '#0EA5E9' },
  { name: 'HSE Crimson', primary: '#991B1B', accent: '#EF4444' },
];

const EMPTY_TPL = {
  code: '',
  name: '',
  card_type: 'MINE_PERMIT',
  orientation: 'PORTRAIT',
  primary_color: '#1E3A8A',
  accent_color: '#0284C7',
  badge_label: 'MINE PERMIT',
  company_title: 'PT MINING OPERATIONS INDONESIA',
  company_subtitle: 'Health, Safety & Environment (HSE)',
  authority_title: 'Kepala Teknik Tambang (KTT) / HSE Manager',
  back_terms:
    '1. Must be worn visibly at all times inside operational mining areas.\n2. Strictly non-transferable and remains property of the Company.\n3. Report immediately to HSE / Security if lost or damaged.',
  is_active: true,
};

const SAMPLE_CARD_FOR_STUDIO = {
  card_number: 'SMP-202612-0001',
  card_type: 'SIMPER',
  holder_name: 'Ahmad Fauzi',
  employee_code: 'EMP-001',
  company_name: 'PT Mining Operations Indonesia',
  position_title: 'Senior Heavy Equipment Operator',
  department_name: 'Mining Operations',
  site_name: 'Kalimantan Main Pit',
  blood_type: 'O+',
  emergency_contact: '0812-5555-0101',
  sim_polisi_class: 'SIM B2 Umum',
  sim_polisi_number: '8904-1203-004512',
  sio_certificate_number: 'SIO-KEMNAKER-CR50-2026',
  authorized_units: ['LV-4X4 — Light Vehicle 4x4', 'DT-HD785 — Dump Truck HD785', 'CR-50T — Mobile Crane 50T'],
  access_zones: ['Active Mining Pit', 'Workshop', 'Hauling Road'],
  issue_date: '2026-12-09',
  expiry_date: '2027-12-09',
  status: 'ISSUED',
  approved_by_name: 'Ir. Rendra Pratama',
};

export function TemplatesPage({ initialSearch = '', searchNonce = 0 }) {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const canEdit = hasPermission('template:manage');

  const [subTab, setSubTab] = usePersistedState('templates_subtab', 'templates');
  const [search, setSearch] = useState(initialSearch);
  const debouncedSearch = useDebounce(search, 300);

  useEffect(() => {
    if (searchNonce > 0 && initialSearch) {
      setSubTab('templates');
      setSearch(initialSearch);
    }
  }, [initialSearch, searchNonce, setSubTab]);

  const tplParams = useMemo(() => ({ search: debouncedSearch || undefined }), [debouncedSearch]);
  const tplQ = usePaginatedQuery('/templates', {
    params: tplParams,
    pageSize: 12,
    enabled: subTab === 'templates',
  });
  const unitsQ = usePaginatedQuery('/masters/units', {
    params: { search: debouncedSearch || undefined },
    pageSize: 15,
    enabled: subTab === 'units',
  });

  const [showTplForm, setShowTplForm] = useState(false);
  const [editingTpl, setEditingTpl] = useState(null);
  const [tplForm, setTplForm] = useState(EMPTY_TPL);
  const [savingTpl, setSavingTpl] = useState(false);

  const [unitForm, setUnitForm] = useState({
    code: '',
    name: '',
    unit_category: 'SIMPER_VEHICLE',
    description: '',
    is_active: true,
  });
  const [savingUnit, setSavingUnit] = useState(false);

  const openCreateTpl = () => {
    setEditingTpl(null);
    setTplForm({ ...EMPTY_TPL });
    setShowTplForm(true);
  };

  const openEditTpl = (row) => {
    setEditingTpl(row);
    setTplForm({
      code: row.code,
      name: row.name,
      card_type: row.card_type,
      orientation: row.orientation,
      primary_color: row.primary_color,
      accent_color: row.accent_color,
      badge_label: row.badge_label,
      company_title: row.company_title,
      company_subtitle: row.company_subtitle,
      authority_title: row.authority_title,
      back_terms: row.back_terms,
      is_active: row.is_active,
    });
    setShowTplForm(true);
  };

  const handleSaveTpl = async (e) => {
    e.preventDefault();
    setSavingTpl(true);
    try {
      if (editingTpl) {
        await apiRequest(`/templates/${editingTpl.id}`, {
          method: 'PATCH',
          body: {
            name: tplForm.name,
            card_type: tplForm.card_type,
            orientation: tplForm.orientation,
            primary_color: tplForm.primary_color,
            accent_color: tplForm.accent_color,
            badge_label: tplForm.badge_label,
            company_title: tplForm.company_title,
            company_subtitle: tplForm.company_subtitle,
            authority_title: tplForm.authority_title,
            back_terms: tplForm.back_terms,
            is_active: tplForm.is_active,
          },
        });
        toast.success(`Card template "${tplForm.name}" updated.`);
      } else {
        await apiRequest('/templates', { method: 'POST', body: tplForm });
        toast.success(`Card template "${tplForm.name}" created.`);
      }
      setShowTplForm(false);
      setEditingTpl(null);
      tplQ.refetch();
    } catch (err) {
      toast.error(err.message || 'Failed to save card template.');
    } finally {
      setSavingTpl(false);
    }
  };

  const handleToggleTplActive = async (row) => {
    try {
      await apiRequest(`/templates/${row.id}`, {
        method: 'PATCH',
        body: { is_active: !row.is_active },
      });
      toast.success(`Template ${row.code} is now ${!row.is_active ? 'Active' : 'Inactive'}.`);
      tplQ.refetch();
    } catch (err) {
      toast.error(err.message || 'Failed to update template status.');
    }
  };

  const handleAddUnit = async (e) => {
    e.preventDefault();
    setSavingUnit(true);
    try {
      await apiRequest('/masters/units', { method: 'POST', body: unitForm });
      setUnitForm({ code: '', name: '', unit_category: 'SIMPER_VEHICLE', description: '', is_active: true });
      toast.success('Master unit / equipment added.');
      unitsQ.refetch();
    } catch (err) {
      toast.error(err.message || 'Failed to add master unit.');
    } finally {
      setSavingUnit(false);
    }
  };

  const handleToggleUnitActive = async (row) => {
    try {
      await apiRequest(`/masters/units/${row.id}`, {
        method: 'PATCH',
        body: { is_active: !row.is_active },
      });
      toast.success(`Unit ${row.code} is now ${!row.is_active ? 'Active' : 'Inactive'}.`);
      unitsQ.refetch();
    } catch (err) {
      toast.error(err.message || 'Failed to update unit status.');
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <Button
            variant={subTab === 'templates' ? 'primary' : 'white'}
            onClick={() => setSubTab('templates')}
            leftIcon={<Icon as={Palette} size="sm" />}
          >
            Card Templates Studio (CR80)
          </Button>
          <Button
            variant={subTab === 'units' ? 'primary' : 'white'}
            onClick={() => setSubTab('units')}
            leftIcon={<Icon as={Layers} size="sm" />}
          >
            Authorized Units, Equipment &amp; Zones
          </Button>
        </div>

        <div className="flex items-center gap-2">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search templates or units..."
            className="w-[230px]"
          />
          {subTab === 'templates' && canEdit && (
            <Button
              variant={showTplForm ? 'white' : 'primary'}
              onClick={() => (showTplForm ? setShowTplForm(false) : openCreateTpl())}
              leftIcon={<Icon as={showTplForm ? X : Plus} size="sm" />}
            >
              {showTplForm ? 'Close Designer' : 'New Template'}
            </Button>
          )}
        </div>
      </div>

      {subTab === 'templates' && (
        <>
          {canEdit && showTplForm && (
            <Surface elevation="md" className="p-5 sm:p-6 flex flex-col gap-5">
              <div className="flex items-center justify-between">
                <div>
                  <Heading as="h2" size="lg">
                    {editingTpl ? `Customize Template — ${editingTpl.code}` : 'Create Custom Card Template'}
                  </Heading>
                  <Text size="sm" tone="muted">
                    Adjust orientation (Portrait/Landscape), color theme, company header, and back-side safety rules with instant live preview.
                  </Text>
                </div>
                <Button variant="ghost" size="icon" onClick={() => setShowTplForm(false)}>
                  <Icon as={X} size="sm" />
                </Button>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                <form onSubmit={handleSaveTpl} className="xl:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
                  <FormField label="Template Code" required>
                    <TextInput
                      value={tplForm.code}
                      onChange={(e) => setTplForm((p) => ({ ...p, code: e.target.value }))}
                      placeholder="TPL-VIP"
                      disabled={Boolean(editingTpl)}
                      required
                    />
                  </FormField>
                  <FormField label="Template Name" required>
                    <TextInput
                      value={tplForm.name}
                      onChange={(e) => setTplForm((p) => ({ ...p, name: e.target.value }))}
                      placeholder="Custom SIMPER Card"
                      required
                    />
                  </FormField>
                  <FormField label="Card Type" required>
                    <SelectDropdown
                      options={CARD_TYPE_OPTIONS}
                      value={tplForm.card_type}
                      onChange={(v) => setTplForm((p) => ({ ...p, card_type: v }))}
                    />
                  </FormField>
                  <FormField label="CR80 Orientation" required>
                    <SelectDropdown
                      options={ORIENTATION_OPTIONS}
                      value={tplForm.orientation}
                      onChange={(v) => setTplForm((p) => ({ ...p, orientation: v }))}
                    />
                  </FormField>

                  <div className="sm:col-span-2 flex flex-wrap items-center gap-1.5 bg-canvas p-2.5">
                    <span className="text-[11px] font-bold text-ink-muted uppercase mr-1">Presets:</span>
                    {COLOR_PRESETS.map((pr) => (
                      <button
                        key={pr.name}
                        type="button"
                        onClick={() =>
                          setTplForm((p) => ({
                            ...p,
                            primary_color: pr.primary,
                            accent_color: pr.accent,
                          }))
                        }
                        className="px-2 py-1 text-[11px] font-bold text-white cursor-pointer"
                        style={{ backgroundColor: pr.primary }}
                      >
                        {pr.name}
                      </button>
                    ))}
                  </div>

                  <FormField label="Primary Color (Hex)" required>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={tplForm.primary_color}
                        onChange={(e) => setTplForm((p) => ({ ...p, primary_color: e.target.value }))}
                        className="w-10 h-9 cursor-pointer border-0"
                      />
                      <TextInput
                        value={tplForm.primary_color}
                        onChange={(e) => setTplForm((p) => ({ ...p, primary_color: e.target.value }))}
                      />
                    </div>
                  </FormField>
                  <FormField label="Accent Color (Hex)" required>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={tplForm.accent_color}
                        onChange={(e) => setTplForm((p) => ({ ...p, accent_color: e.target.value }))}
                        className="w-10 h-9 cursor-pointer border-0"
                      />
                      <TextInput
                        value={tplForm.accent_color}
                        onChange={(e) => setTplForm((p) => ({ ...p, accent_color: e.target.value }))}
                      />
                    </div>
                  </FormField>

                  <FormField label="Card Badge Label" required>
                    <TextInput
                      value={tplForm.badge_label}
                      onChange={(e) => setTplForm((p) => ({ ...p, badge_label: e.target.value }))}
                      required
                    />
                  </FormField>
                  <FormField label="Authority Signature Title" required>
                    <TextInput
                      value={tplForm.authority_title}
                      onChange={(e) => setTplForm((p) => ({ ...p, authority_title: e.target.value }))}
                      required
                    />
                  </FormField>

                  <FormField label="Company Header Title" required className="sm:col-span-2">
                    <TextInput
                      value={tplForm.company_title}
                      onChange={(e) => setTplForm((p) => ({ ...p, company_title: e.target.value }))}
                      required
                    />
                  </FormField>
                  <FormField label="Company Subtitle" required className="sm:col-span-2">
                    <TextInput
                      value={tplForm.company_subtitle}
                      onChange={(e) => setTplForm((p) => ({ ...p, company_subtitle: e.target.value }))}
                      required
                    />
                  </FormField>
                  <FormField label="Back-Side Safety Terms (One Rule Per Line)" required className="sm:col-span-2">
                    <Textarea
                      rows={4}
                      value={tplForm.back_terms}
                      onChange={(e) => setTplForm((p) => ({ ...p, back_terms: e.target.value }))}
                      required
                    />
                  </FormField>

                  <div className="sm:col-span-2 flex justify-end gap-2 pt-1">
                    <Button type="button" variant="white" onClick={() => setShowTplForm(false)}>
                      Cancel
                    </Button>
                    <Button type="submit" variant="primary" disabled={savingTpl} leftIcon={<Icon as={Save} size="sm" />}>
                      {savingTpl ? 'Saving...' : 'Save Template'}
                    </Button>
                  </div>
                </form>

                <div className="xl:col-span-6 bg-canvas p-4 flex flex-col items-center gap-3">
                  <div className="text-[12px] font-bold text-brand uppercase">
                    Live Front &amp; Back Template Preview
                  </div>
                  <PermitCardVisual
                    card={{ ...SAMPLE_CARD_FOR_STUDIO, card_type: tplForm.card_type }}
                    template={tplForm}
                    side="both"
                  />
                </div>
              </div>
            </Surface>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {tplQ.items.map((tpl) => (
              <Surface key={tpl.id} elevation="sm" className="p-5 flex flex-col gap-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-brand text-[13px]">{tpl.code}</span>
                      <Badge variant={getStatusBadgeVariant(tpl.card_type)}>
                        {CARD_TYPE_LABELS[tpl.card_type] || tpl.card_type}
                      </Badge>
                      <Badge variant="sky">{tpl.orientation}</Badge>
                      <Badge variant={tpl.is_active ? 'blue' : 'muted'}>
                        {tpl.is_active ? 'Active' : 'Inactive'}
                      </Badge>
                    </div>
                    <Heading as="h3" size="md" className="mt-1">{tpl.name}</Heading>
                  </div>
                  {canEdit && (
                    <div className="flex items-center gap-2">
                      <Switch
                        id={`tpl-act-${tpl.id}`}
                        checked={tpl.is_active}
                        onChange={() => handleToggleTplActive(tpl)}
                        label={tpl.is_active ? 'Active' : 'Off'}
                      />
                      <Button
                        variant="white"
                        size="sm"
                        leftIcon={<Icon as={Pencil} size={13} />}
                        onClick={() => openEditTpl(tpl)}
                      >
                        Customize
                      </Button>
                    </div>
                  )}
                </div>

                <div className="bg-canvas p-4 flex justify-center overflow-x-auto">
                  <PermitCardVisual
                    card={{ ...SAMPLE_CARD_FOR_STUDIO, card_type: tpl.card_type }}
                    template={tpl}
                    side="front"
                  />
                </div>
              </Surface>
            ))}
          </div>
        </>
      )}

      {subTab === 'units' && (
        <>
          {canEdit && (
            <Surface elevation="sm" className="p-5 flex flex-col gap-4">
              <Heading as="h2" size="lg">Add Authorized Vehicle / Equipment / Access Zone</Heading>
              <form onSubmit={handleAddUnit} className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
                <FormField label="Unit Code" required>
                  <TextInput
                    value={unitForm.code}
                    onChange={(e) => setUnitForm((p) => ({ ...p, code: e.target.value }))}
                    placeholder="GR-16M"
                    required
                  />
                </FormField>
                <FormField label="Unit / Equipment / Zone Name" required className="md:col-span-2">
                  <TextInput
                    value={unitForm.name}
                    onChange={(e) => setUnitForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="Motor Grader CAT 16M"
                    required
                  />
                </FormField>
                <FormField label="Category" required>
                  <SelectDropdown
                    options={UNIT_CATEGORY_OPTIONS}
                    value={unitForm.unit_category}
                    onChange={(v) => setUnitForm((p) => ({ ...p, unit_category: v }))}
                  />
                </FormField>
                <Button type="submit" variant="primary" disabled={savingUnit} leftIcon={<Icon as={Plus} size="sm" />}>
                  Add Master
                </Button>
              </form>
            </Surface>
          )}

          <DataTable
            title={`Authorized Units, Equipment & Zones (${unitsQ.total})`}
            loading={unitsQ.loading}
            data={unitsQ.items}
            columns={[
              { key: 'code', label: 'Code', render: (v) => <span className="font-bold text-brand">{v}</span> },
              { key: 'name', label: 'Name' },
              {
                key: 'unit_category',
                label: 'Category',
                render: (v) => <Badge variant="sky">{v.replace('_', ' ')}</Badge>,
              },
              { key: 'description', label: 'Description', render: (v) => v || '-' },
              {
                key: 'is_active',
                label: 'Status',
                render: (v, r) =>
                  canEdit ? (
                    <Switch
                      id={`unit-act-${r.id}`}
                      checked={v}
                      onChange={() => handleToggleUnitActive(r)}
                      label={v ? 'Active' : 'Inactive'}
                    />
                  ) : (
                    <Badge variant={v ? 'blue' : 'muted'}>{v ? 'Active' : 'Inactive'}</Badge>
                  ),
              },
            ]}
            footer={
              <Pagination
                page={unitsQ.page}
                totalPages={unitsQ.totalPages}
                total={unitsQ.total}
                pageSize={unitsQ.pageSize}
                onPageChange={unitsQ.setPage}
              />
            }
          />
        </>
      )}
    </div>
  );
}
