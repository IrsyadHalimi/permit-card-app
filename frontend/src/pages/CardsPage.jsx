import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Camera,
  CheckCircle2,
  Download,
  Eye,
  Plus,
  Printer,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { apiRequest, downloadFile, fetchAuthHtml, getMediaUrl } from '../api/client';
import { PermitCardVisual } from '../components/PermitCardVisual';
import {
  Badge,
  Button,
  Heading,
  Icon,
  NumberInput,
  Surface,
  Text,
  TextInput,
} from '../components/atoms';
import {
  FormField,
  Pagination,
  SearchInput,
  SearchableSelect,
  SelectDropdown,
} from '../components/molecules';
import { DataTable } from '../components/organisms';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../context/ConfirmContext';
import { useToast } from '../context/ToastContext';
import { useDebounce } from '../hooks/useDebounce';
import { usePaginatedQuery } from '../hooks/usePaginatedQuery';
import {
  addDaysISO,
  BLOOD_TYPE_OPTIONS,
  CARD_TYPE_LABELS,
  CARD_TYPE_OPTIONS,
  getInitials,
  getStatusBadgeVariant,
  nowTimeISO,
  SIM_CLASS_OPTIONS,
  todayISO,
} from '../utils/format';

const TYPE_FILTER_OPTIONS = [{ value: '', label: 'All Card Types' }, ...CARD_TYPE_OPTIONS];
const STATUS_FILTER_OPTIONS = [
  { value: '', label: 'All Statuses' },
  { value: 'PENDING_APPROVAL', label: 'Pending Approval' },
  { value: 'ISSUED', label: 'Issued' },
  { value: 'SUSPENDED', label: 'Suspended' },
  { value: 'REVOKED', label: 'Revoked' },
  { value: 'REJECTED', label: 'Rejected' },
];
const VALIDITY_FILTER_OPTIONS = [
  { value: '', label: 'All Validity' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'EXPIRING_SOON', label: 'Expiring ≤ 30d' },
  { value: 'EXPIRED', label: 'Expired' },
];

export function CardsPage({ initialSearch = '', searchNonce = 0 }) {
  const { user, hasPermission } = useAuth();
  const confirm = useConfirm();
  const toast = useToast();
  const photoInputRef = useRef(null);
  const updatePhotoInputRef = useRef(null);

  const canCreate = hasPermission('card:create') || hasPermission('card:issue') || hasPermission('card:approve');
  const canApprove = hasPermission('card:approve');
  const canExport = hasPermission('card:view_all') || hasPermission('card:issue') || hasPermission('card:approve');

  const [search, setSearch] = useState(initialSearch);
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [validityFilter, setValidityFilter] = useState('');
  const debouncedSearch = useDebounce(search, 300);

  const [templates, setTemplates] = useState([]);
  const [units, setUnits] = useState([]);
  const [sites, setSites] = useState([]);
  const [departments, setDepartments] = useState([]);

  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState('');
  const [docFile, setDocFile] = useState(null);
  const [selectedCard, setSelectedCard] = useState(null);

  const [form, setForm] = useState({
    card_type: 'MINE_PERMIT',
    template_id: '',
    holder_name: user?.full_name || '',
    employee_code: user?.employee_code || '',
    company_name: user?.company_name || 'PT Mining Operations Indonesia',
    position_title: user?.position_title || '',
    site_id: user?.site_id || '',
    department_id: user?.department_id || '',
    blood_type: 'O+',
    emergency_contact: '',
    sim_polisi_class: 'SIM B2 Umum',
    sim_polisi_number: '',
    sio_certificate_number: '',
    authorized_units: [],
    access_zones: [],
    restrictions: '',
    medical_check_date: todayISO(),
    theory_score: '',
    practical_score: '',
    request_date: todayISO(),
    request_time: nowTimeISO(),
    issue_date: todayISO(),
    expiry_date: addDaysISO(todayISO(), 365),
  });

  useEffect(() => {
    if (searchNonce > 0 && initialSearch) setSearch(initialSearch);
  }, [initialSearch, searchNonce]);

  useEffect(() => {
    Promise.all([
      apiRequest('/templates', { params: { page_size: 100, is_active: true } }),
      apiRequest('/masters/units', { params: { page_size: 100, is_active: true } }),
      apiRequest('/masters/sites', { params: { page_size: 100 } }),
      apiRequest('/masters/departments', { params: { page_size: 100 } }),
    ])
      .then(([t, u, s, d]) => {
        const tList = t.items || [];
        setTemplates(tList);
        setUnits(u.items || []);
        setSites(s.items || []);
        setDepartments(d.items || []);
        const defaultTpl = tList.find((x) => x.card_type === 'MINE_PERMIT') || tList[0];
        setForm((prev) => ({
          ...prev,
          template_id: prev.template_id || defaultTpl?.id || '',
          site_id: prev.site_id || user?.site_id || s.items?.[0]?.id || '',
          department_id: prev.department_id || user?.department_id || d.items?.[0]?.id || '',
        }));
      })
      .catch((err) => toast.error(err.message || 'Failed to load card templates and master data.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => {
      if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    };
  }, [photoPreviewUrl]);

  const queryParams = useMemo(
    () => ({
      search: debouncedSearch || undefined,
      card_type: typeFilter || undefined,
      status: statusFilter || undefined,
      validity: validityFilter || undefined,
    }),
    [debouncedSearch, typeFilter, statusFilter, validityFilter]
  );

  const cardsQ = usePaginatedQuery('/cards', { params: queryParams, pageSize: 10 });

  const handleCardTypeChange = (nextType) => {
    const matchingTpl = templates.find((t) => t.card_type === nextType);
    setForm((prev) => ({
      ...prev,
      card_type: nextType,
      template_id: matchingTpl?.id || prev.template_id,
      authorized_units: [],
    }));
  };

  const handlePickPhoto = (file) => {
    if (!file) return;
    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    setPhotoFile(file);
    setPhotoPreviewUrl(URL.createObjectURL(file));
  };

  const handleCreateCard = async (e) => {
    e.preventDefault();
    if (!form.holder_name.trim() || !form.employee_code.trim() || !form.position_title.trim()) {
      toast.warning('Please fill Holder Name, Employee ID / NIK, and Position Title.');
      return;
    }

    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('card_type', form.card_type);
      if (form.template_id) fd.append('template_id', form.template_id);
      fd.append('holder_name', form.holder_name.trim());
      fd.append('employee_code', form.employee_code.trim());
      fd.append('company_name', form.company_name.trim() || 'PT Mining Operations Indonesia');
      fd.append('position_title', form.position_title.trim());
      if (form.site_id) fd.append('site_id', form.site_id);
      if (form.department_id) fd.append('department_id', form.department_id);
      if (form.blood_type) fd.append('blood_type', form.blood_type);
      if (form.emergency_contact.trim()) fd.append('emergency_contact', form.emergency_contact.trim());
      if (form.sim_polisi_class) fd.append('sim_polisi_class', form.sim_polisi_class);
      if (form.sim_polisi_number.trim()) fd.append('sim_polisi_number', form.sim_polisi_number.trim());
      if (form.sio_certificate_number.trim()) fd.append('sio_certificate_number', form.sio_certificate_number.trim());
      fd.append('authorized_units', JSON.stringify(form.authorized_units || []));
      fd.append('access_zones', JSON.stringify(form.access_zones || []));
      if (form.restrictions.trim()) fd.append('restrictions', form.restrictions.trim());
      if (form.medical_check_date) fd.append('medical_check_date', form.medical_check_date);
      if (form.theory_score !== '') fd.append('theory_score', String(form.theory_score));
      if (form.practical_score !== '') fd.append('practical_score', String(form.practical_score));
      fd.append('request_date', form.request_date);
      fd.append('request_time', form.request_time);
      fd.append('issue_date', form.issue_date);
      fd.append('expiry_date', form.expiry_date);
      if (photoFile) fd.append('photo', photoFile);
      if (docFile) fd.append('supporting_doc', docFile);

      const created = await apiRequest('/cards', { method: 'POST', body: fd });
      toast.success(
        `${CARD_TYPE_LABELS[created.card_type] || created.card_type} ${created.card_number} created (${created.status}).`
      );
      setShowForm(false);
      setPhotoFile(null);
      setDocFile(null);
      if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
      setPhotoPreviewUrl('');
      setSelectedCard(created);
      cardsQ.refetch();
    } catch (err) {
      toast.error(err.message || 'Failed to create permit card.');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateExistingPhoto = async (file) => {
    if (!file || !selectedCard) return;
    try {
      const fd = new FormData();
      fd.append('photo', file);
      const updated = await apiRequest(`/cards/${selectedCard.id}/photo`, { method: 'POST', body: fd });
      setSelectedCard(updated);
      toast.success(`Photo updated for ${updated.card_number}.`);
      cardsQ.refetch();
    } catch (err) {
      toast.error(err.message || 'Failed to update employee photo.');
    }
  };

  const handleApprove = async (row) => {
    const ok = await confirm({
      title: `Approve & Issue ${row.card_number}?`,
      message: `Officially issue ${CARD_TYPE_LABELS[row.card_type] || row.card_type} for ${row.holder_name} (valid until ${row.expiry_date})?`,
      confirmLabel: 'Approve & Issue Card',
      variant: 'primary',
    });
    if (!ok) return;
    try {
      const updated = await apiRequest(`/cards/${row.id}/approve`, {
        method: 'POST',
        body: { approval_notes: 'Verified & issued by HSE / KTT.' },
      });
      toast.success(`${updated.card_number} is now ISSUED.`);
      if (selectedCard?.id === row.id) setSelectedCard(updated);
      cardsQ.refetch();
    } catch (err) {
      toast.error(err.message || 'Failed to approve card.');
    }
  };

  const handleStatusChange = async (row, nextStatus, label) => {
    const ok = await confirm({
      title: `${label} — ${row.card_number}?`,
      message: `Change status of ${row.holder_name}'s card to ${nextStatus}?`,
      confirmLabel: label,
      variant: nextStatus === 'ISSUED' ? 'primary' : 'danger',
    });
    if (!ok) return;
    try {
      const updated = await apiRequest(`/cards/${row.id}/status`, {
        method: 'POST',
        body: { status: nextStatus },
      });
      toast.success(`${updated.card_number} updated to ${nextStatus}.`);
      if (selectedCard?.id === row.id) setSelectedCard(updated);
      cardsQ.refetch();
    } catch (err) {
      toast.error(err.message || 'Failed to update card status.');
    }
  };

  const handlePrintCard = async (row) => {
    try {
      const htmlContent = await fetchAuthHtml(`/cards/${row.id}/print`);
      const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      const win = window.open(blobUrl, '_blank', 'noopener,noreferrer');
      if (!win) toast.warning('Pop-up blocked. Please allow pop-ups to print the CR80 ID card.');
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
    } catch (err) {
      toast.error(err.message || 'Failed to generate printable CR80 card.');
    }
  };

  const handleExportCsv = async () => {
    try {
      await downloadFile('/cards/export', {
        params: { card_type: typeFilter || undefined, status: statusFilter || undefined },
        filename: `permit_cards_${todayISO()}.csv`,
      });
      toast.success('Permit cards CSV exported.');
    } catch (err) {
      toast.error(err.message || 'Failed to export cards CSV.');
    }
  };

  const activeTemplate = templates.find((t) => t.id === form.template_id) || templates[0];
  const tplOpts = templates.map((t) => ({
    value: t.id,
    label: `${t.name} [${t.orientation}]`,
  }));
  const siteOpts = sites.map((s) => ({ value: s.id, label: `${s.code} — ${s.name}` }));
  const deptOpts = departments.map((d) => ({ value: d.id, label: d.name }));

  const unitCategoryForForm =
    form.card_type === 'SIMPER'
      ? 'SIMPER_VEHICLE'
      : form.card_type === 'KIMPER'
      ? 'KIMPER_EQUIPMENT'
      : null;

  const selectableUnits = units
    .filter((u) =>
      unitCategoryForForm ? u.unit_category === unitCategoryForForm : u.unit_category !== 'ACCESS_ZONE'
    )
    .map((u) => ({ value: `${u.code} — ${u.name}`, label: `${u.code} — ${u.name}` }));

  const zoneOpts = units
    .filter((u) => u.unit_category === 'ACCESS_ZONE')
    .map((u) => ({ value: u.name, label: `${u.code} — ${u.name}` }));

  const livePreviewCard = {
    ...form,
    card_number: `${form.card_type === 'SIMPER' ? 'SMP' : form.card_type === 'KIMPER' ? 'KMP' : form.card_type === 'CONTRACTOR_PERMIT' ? 'CTR' : 'PRM'}-PREVIEW`,
    site_name: sites.find((s) => s.id === form.site_id)?.name || 'Main Site',
    department_name: departments.find((d) => d.id === form.department_id)?.name || 'Operations',
    photo_preview: photoPreviewUrl,
    status: canApprove ? 'ISSUED' : 'PENDING',
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Filter Bar */}
      <Surface elevation="sm" className="p-4 flex flex-wrap items-center justify-between gap-3 relative z-20">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search card #, holder name, NIK, company..."
            className="w-full sm:w-[240px]"
          />
          <div className="w-full sm:w-[190px]">
            <SelectDropdown options={TYPE_FILTER_OPTIONS} value={typeFilter} onChange={setTypeFilter} />
          </div>
          <div className="w-full sm:w-[165px]">
            <SelectDropdown options={STATUS_FILTER_OPTIONS} value={statusFilter} onChange={setStatusFilter} />
          </div>
          <div className="w-full sm:w-[160px]">
            <SelectDropdown options={VALIDITY_FILTER_OPTIONS} value={validityFilter} onChange={setValidityFilter} />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canExport && (
            <Button variant="white" onClick={handleExportCsv} leftIcon={<Icon as={Download} size="sm" />}>
              Export CSV
            </Button>
          )}
          {canCreate && (
            <Button
              variant={showForm ? 'white' : 'primary'}
              onClick={() => setShowForm((v) => !v)}
              leftIcon={<Icon as={showForm ? X : Plus} size="sm" />}
            >
              {showForm ? 'Close Form' : 'Create Permit / SIMPER / KIMPER'}
            </Button>
          )}
        </div>
      </Surface>

      {/* New Permit / SIMPER / KIMPER Form + LIVE Card Preview */}
      {canCreate && showForm && (
        <Surface elevation="md" className="p-5 sm:p-6 flex flex-col gap-5 relative z-20">
          <div className="flex items-center justify-between">
            <div>
              <Heading as="h2" size="lg">
                Create Mine Permit / SIMPER / KIMPER Card (with Live Photo Template Preview)
              </Heading>
              <Text size="sm" tone="muted">
                Upload the employee passport photo, choose a template &amp; authorized units, and preview the CR80 card in real time.
              </Text>
            </div>
            <Button variant="ghost" size="icon" onClick={() => setShowForm(false)}>
              <Icon as={X} size="sm" />
            </Button>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <form onSubmit={handleCreateCard} className="xl:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
              <FormField label="Card Type" required>
                <SelectDropdown
                  options={CARD_TYPE_OPTIONS}
                  value={form.card_type}
                  onChange={handleCardTypeChange}
                />
              </FormField>
              <FormField label="Card Template (Design)" required>
                <SelectDropdown
                  options={tplOpts}
                  value={form.template_id}
                  onChange={(v) => setForm((p) => ({ ...p, template_id: v }))}
                />
              </FormField>

              {/* Photo Upload Box */}
              <div className="sm:col-span-2 bg-canvas p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-16 bg-surface shadow-xs overflow-hidden flex items-center justify-center shrink-0">
                    {photoPreviewUrl ? (
                      <img src={photoPreviewUrl} alt="Preview" className="w-full h-full object-cover" />
                    ) : (
                      <Icon as={Camera} size={20} className="text-ink-muted" />
                    )}
                  </div>
                  <div>
                    <div className="text-[13px] font-bold text-ink">Employee Passport Photo (3:4 Auto-Fit)</div>
                    <div className="text-[11px] text-ink-muted">
                      {photoFile ? `${photoFile.name}` : 'JPG, PNG, or WEBP (max 10 MB) — centered & cropped automatically'}
                    </div>
                  </div>
                </div>
                <input
                  ref={photoInputRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp"
                  className="hidden"
                  onChange={(e) => handlePickPhoto(e.target.files?.[0])}
                />
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  leftIcon={<Icon as={Upload} size={14} />}
                  onClick={() => photoInputRef.current?.click()}
                >
                  {photoFile ? 'Change Photo' : 'Upload Photo'}
                </Button>
              </div>

              <FormField label="Holder Full Name" required>
                <TextInput
                  value={form.holder_name}
                  onChange={(e) => setForm((p) => ({ ...p, holder_name: e.target.value }))}
                  placeholder="Ahmad Fauzi"
                  required
                />
              </FormField>
              <FormField label="Employee ID / NIK" required>
                <TextInput
                  value={form.employee_code}
                  onChange={(e) => setForm((p) => ({ ...p, employee_code: e.target.value }))}
                  placeholder="EMP-001"
                  required
                />
              </FormField>
              <FormField label="Position Title" required>
                <TextInput
                  value={form.position_title}
                  onChange={(e) => setForm((p) => ({ ...p, position_title: e.target.value }))}
                  placeholder="Heavy Dump Truck Operator"
                  required
                />
              </FormField>
              <FormField label="Company / Contractor Name" required>
                <TextInput
                  value={form.company_name}
                  onChange={(e) => setForm((p) => ({ ...p, company_name: e.target.value }))}
                  required
                />
              </FormField>

              <FormField label="Site">
                <SearchableSelect
                  options={siteOpts}
                  value={form.site_id}
                  onChange={(v) => setForm((p) => ({ ...p, site_id: v }))}
                />
              </FormField>
              <FormField label="Department">
                <SearchableSelect
                  options={deptOpts}
                  value={form.department_id}
                  onChange={(v) => setForm((p) => ({ ...p, department_id: v }))}
                />
              </FormField>

              <FormField label="Blood Type">
                <SelectDropdown
                  options={BLOOD_TYPE_OPTIONS}
                  value={form.blood_type}
                  onChange={(v) => setForm((p) => ({ ...p, blood_type: v }))}
                />
              </FormField>
              <FormField label="Emergency Contact">
                <TextInput
                  value={form.emergency_contact}
                  onChange={(e) => setForm((p) => ({ ...p, emergency_contact: e.target.value }))}
                  placeholder="0812-xxxx (Family / PIC)"
                />
              </FormField>

              {form.card_type === 'SIMPER' && (
                <>
                  <FormField label="Police License (SIM Polisi) Class">
                    <SelectDropdown
                      options={SIM_CLASS_OPTIONS}
                      value={form.sim_polisi_class}
                      onChange={(v) => setForm((p) => ({ ...p, sim_polisi_class: v }))}
                    />
                  </FormField>
                  <FormField label="SIM Polisi Number">
                    <TextInput
                      value={form.sim_polisi_number}
                      onChange={(e) => setForm((p) => ({ ...p, sim_polisi_number: e.target.value }))}
                      placeholder="8904-1203-004512"
                    />
                  </FormField>
                </>
              )}

              {form.card_type === 'KIMPER' && (
                <FormField label="SIO / Kemnaker Certificate Number" className="sm:col-span-2">
                  <TextInput
                    value={form.sio_certificate_number}
                    onChange={(e) => setForm((p) => ({ ...p, sio_certificate_number: e.target.value }))}
                    placeholder="SIO-KEMNAKER-CR50-2026-001"
                  />
                </FormField>
              )}

              <FormField
                label={
                  form.card_type === 'SIMPER'
                    ? 'Authorized Vehicles (SIMPER Units)'
                    : form.card_type === 'KIMPER'
                    ? 'Authorized Equipment / High-Risk Tasks (KIMPER)'
                    : 'Authorized Competencies / Endorsements'
                }
                className="sm:col-span-2"
              >
                <SearchableSelect
                  multiple
                  options={selectableUnits}
                  value={form.authorized_units}
                  onChange={(vals) => setForm((p) => ({ ...p, authorized_units: vals }))}
                  placeholder="Select authorized vehicles or equipment..."
                />
              </FormField>

              <FormField label="Authorized Site Access Zones" className="sm:col-span-2">
                <SearchableSelect
                  multiple
                  options={zoneOpts}
                  value={form.access_zones}
                  onChange={(vals) => setForm((p) => ({ ...p, access_zones: vals }))}
                  placeholder="Select site zones (Pit, Workshop, Office...)"
                />
              </FormField>

              <FormField label="Issue Date" required>
                <TextInput
                  type="date"
                  value={form.issue_date}
                  onChange={(e) => setForm((p) => ({ ...p, issue_date: e.target.value }))}
                  required
                />
              </FormField>
              <FormField label="Expiry Date" required>
                <TextInput
                  type="date"
                  value={form.expiry_date}
                  onChange={(e) => setForm((p) => ({ ...p, expiry_date: e.target.value }))}
                  required
                />
              </FormField>

              <FormField label="Medical Check (MCU) Date">
                <TextInput
                  type="date"
                  value={form.medical_check_date}
                  onChange={(e) => setForm((p) => ({ ...p, medical_check_date: e.target.value }))}
                />
              </FormField>
              <FormField label="Theory / Practical Test Scores">
                <div className="grid grid-cols-2 gap-2">
                  <NumberInput
                    min={0}
                    max={100}
                    value={form.theory_score}
                    onChange={(e) => setForm((p) => ({ ...p, theory_score: e.target.value }))}
                    placeholder="Theory %"
                  />
                  <NumberInput
                    min={0}
                    max={100}
                    value={form.practical_score}
                    onChange={(e) => setForm((p) => ({ ...p, practical_score: e.target.value }))}
                    placeholder="Practical %"
                  />
                </div>
              </FormField>

              <FormField label="Restrictions / Special Notes" className="sm:col-span-2">
                <TextInput
                  value={form.restrictions}
                  onChange={(e) => setForm((p) => ({ ...p, restrictions: e.target.value }))}
                  placeholder="e.g. Must wear glasses while driving / Daylight operation only"
                />
              </FormField>

              <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
                <Button type="button" variant="white" onClick={() => setShowForm(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={saving} leftIcon={<Icon as={Plus} size="sm" />}>
                  {saving ? 'Creating Card...' : canApprove ? 'Issue Card Now' : 'Submit for Approval'}
                </Button>
              </div>
            </form>

            {/* Live Card Preview Column */}
            <div className="xl:col-span-5 bg-canvas p-4 sm:p-5 flex flex-col items-center gap-3">
              <div className="text-[12px] font-bold text-brand uppercase">
                Live Card Template Preview
              </div>
              <PermitCardVisual card={livePreviewCard} template={activeTemplate} side="front" />
              <Text size="sm" tone="muted" className="text-center">
                Back side with Authorized Units, Safety Rules &amp; QR Code is generated automatically upon saving and printing.
              </Text>
            </div>
          </div>
        </Surface>
      )}

      {/* Card Detail & Front/Back CR80 Preview Drawer */}
      {selectedCard && (
        <Surface elevation="md" className="p-5 sm:p-6 flex flex-col gap-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-extrabold text-brand text-[14px]">{selectedCard.card_number}</span>
                <Badge variant={getStatusBadgeVariant(selectedCard.card_type)}>
                  {CARD_TYPE_LABELS[selectedCard.card_type] || selectedCard.card_type}
                </Badge>
                <Badge variant={getStatusBadgeVariant(selectedCard.status)}>{selectedCard.status}</Badge>
                <Badge variant={getStatusBadgeVariant(selectedCard.validity_state)}>
                  {selectedCard.validity_state} ({selectedCard.days_remaining >= 0 ? `${selectedCard.days_remaining}d left` : 'Expired'})
                </Badge>
              </div>
              <Heading as="h2" size="lg" className="mt-1">
                {selectedCard.holder_name} ({selectedCard.employee_code})
              </Heading>
              <Text size="sm" tone="muted">
                {selectedCard.position_title} &bull; {selectedCard.company_name} &bull;{' '}
                {selectedCard.department_name || '-'} &bull; {selectedCard.site_name || '-'}
              </Text>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={updatePhotoInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.webp"
                className="hidden"
                onChange={(e) => handleUpdateExistingPhoto(e.target.files?.[0])}
              />
              <Button
                variant="white"
                size="sm"
                leftIcon={<Icon as={Camera} size={14} />}
                onClick={() => updatePhotoInputRef.current?.click()}
              >
                Update Photo
              </Button>
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Icon as={Printer} size={14} />}
                onClick={() => handlePrintCard(selectedCard)}
              >
                Print CR80 Card (Front &amp; Back)
              </Button>
              {canApprove && selectedCard.status === 'PENDING_APPROVAL' && (
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Icon as={CheckCircle2} size={14} />}
                  onClick={() => handleApprove(selectedCard)}
                >
                  Approve &amp; Issue
                </Button>
              )}
              {canApprove && selectedCard.status === 'ISSUED' && (
                <Button
                  variant="white"
                  size="sm"
                  leftIcon={<Icon as={Ban} size={14} />}
                  onClick={() => handleStatusChange(selectedCard, 'SUSPENDED', 'Suspend Card')}
                >
                  Suspend
                </Button>
              )}
              <Button variant="ghost" size="icon" onClick={() => setSelectedCard(null)}>
                <Icon as={X} size="sm" />
              </Button>
            </div>
          </div>

          <div className="bg-canvas p-5">
            <PermitCardVisual card={selectedCard} template={selectedCard.template} side="both" />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-canvas p-3.5 text-[12px]">
            <div>
              <div className="text-ink-muted font-bold uppercase text-[10px]">MCU Date</div>
              <div className="font-bold text-ink">{selectedCard.medical_check_date || '-'}</div>
            </div>
            <div>
              <div className="text-ink-muted font-bold uppercase text-[10px]">Theory / Practical</div>
              <div className="font-bold text-ink">
                {selectedCard.theory_score ?? '-'} / {selectedCard.practical_score ?? '-'}
              </div>
            </div>
            <div>
              <div className="text-ink-muted font-bold uppercase text-[10px]">Approved By</div>
              <div className="font-bold text-ink">{selectedCard.approved_by_name || 'Pending'}</div>
            </div>
            <div>
              <div className="text-ink-muted font-bold uppercase text-[10px]">Template</div>
              <div className="font-bold text-ink">{selectedCard.template?.name || 'Default'}</div>
            </div>
          </div>
        </Surface>
      )}

      {/* Cards Table */}
      <DataTable
        title={`Permit, SIMPER & KIMPER Cards (${cardsQ.total})`}
        loading={cardsQ.loading}
        data={cardsQ.items}
        columns={[
          {
            key: 'holder_name',
            label: 'Holder & Photo',
            render: (_, r) => (
              <div className="flex items-center gap-3">
                <div className="w-9 h-12 bg-canvas overflow-hidden shrink-0 flex items-center justify-center shadow-xs">
                  {r.photo_path ? (
                    <img
                      src={getMediaUrl(r.photo_path)}
                      alt={r.holder_name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-[11px] font-bold text-brand">{getInitials(r.holder_name)}</span>
                  )}
                </div>
                <div>
                  <div className="font-bold text-ink">{r.holder_name}</div>
                  <div className="text-[12px] text-ink-muted">
                    {r.employee_code} &bull; {r.position_title}
                  </div>
                  <div className="text-[11px] text-brand font-bold">{r.card_number}</div>
                </div>
              </div>
            ),
          },
          {
            key: 'card_type',
            label: 'Type & Units',
            render: (_, r) => (
              <div className="flex flex-col gap-1">
                <Badge variant={getStatusBadgeVariant(r.card_type)}>
                  {CARD_TYPE_LABELS[r.card_type] || r.card_type}
                </Badge>
                <span className="text-[11px] text-ink-muted">
                  {(r.authorized_units || []).length} authorized unit(s)
                </span>
              </div>
            ),
          },
          {
            key: 'company_name',
            label: 'Company / Dept',
            render: (_, r) => (
              <div className="text-[12px]">
                <div className="font-semibold text-ink">{r.company_name}</div>
                <div className="text-ink-muted">
                  {r.department_name || '-'} &bull; {r.site_name || '-'}
                </div>
              </div>
            ),
          },
          {
            key: 'expiry_date',
            label: 'Validity',
            render: (_, r) => (
              <div className="flex flex-col gap-1">
                <Badge variant={getStatusBadgeVariant(r.validity_state)}>{r.validity_state}</Badge>
                <span className="text-[11px] text-ink-muted">Exp: {r.expiry_date}</span>
              </div>
            ),
          },
          {
            key: 'status',
            label: 'Status',
            render: (v) => <Badge variant={getStatusBadgeVariant(v)}>{v}</Badge>,
          },
          {
            key: 'actions',
            label: 'Actions',
            render: (_, r) => (
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  variant="white"
                  size="sm"
                  leftIcon={<Icon as={Eye} size={13} />}
                  onClick={() => setSelectedCard(r)}
                >
                  Preview
                </Button>
                <Button
                  variant="white"
                  size="sm"
                  leftIcon={<Icon as={Printer} size={13} />}
                  onClick={() => handlePrintCard(r)}
                >
                  Print
                </Button>
                {canApprove && r.status === 'PENDING_APPROVAL' && (
                  <>
                    <Button
                      variant="primary"
                      size="sm"
                      leftIcon={<Icon as={CheckCircle2} size={13} />}
                      onClick={() => handleApprove(r)}
                    >
                      Issue
                    </Button>
                    <Button
                      variant="white"
                      size="icon"
                      title="Reject"
                      onClick={() => handleStatusChange(r, 'REJECTED', 'Reject Request')}
                    >
                      <Icon as={XCircle} size="sm" />
                    </Button>
                  </>
                )}
              </div>
            ),
          },
        ]}
        footer={
          <Pagination
            page={cardsQ.page}
            totalPages={cardsQ.totalPages}
            total={cardsQ.total}
            pageSize={cardsQ.pageSize}
            onPageChange={cardsQ.setPage}
          />
        }
      />
    </div>
  );
}
