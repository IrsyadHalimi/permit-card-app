export function todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDaysISO(baseDateStr, days = 365) {
  const d = baseDateStr ? new Date(`${baseDateStr}T00:00:00`) : new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function nowTimeISO() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function formatTime(val) {
  if (!val) return '-';
  return String(val).slice(0, 5);
}

export function getInitials(name = '') {
  return (
    name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0].toUpperCase())
      .join('') || 'U'
  );
}

export const CARD_TYPE_OPTIONS = [
  { value: 'MINE_PERMIT', label: 'Mine Permit / Site ID Card' },
  { value: 'SIMPER', label: 'SIMPER (Company Driving Permit)' },
  { value: 'KIMPER', label: 'KIMPER (Equipment & High-Risk Permit)' },
  { value: 'CONTRACTOR_PERMIT', label: 'Contractor / Visitor Site Permit' },
];

export const CARD_TYPE_LABELS = {
  MINE_PERMIT: 'Mine Permit',
  SIMPER: 'SIMPER',
  KIMPER: 'KIMPER',
  CONTRACTOR_PERMIT: 'Contractor Permit',
};

export const ORIENTATION_OPTIONS = [
  { value: 'PORTRAIT', label: 'Portrait (54mm × 85.6mm Vertical CR80)' },
  { value: 'LANDSCAPE', label: 'Landscape (85.6mm × 54mm Horizontal CR80)' },
];

export const BLOOD_TYPE_OPTIONS = [
  { value: 'A+', label: 'A+' },
  { value: 'A-', label: 'A-' },
  { value: 'B+', label: 'B+' },
  { value: 'B-', label: 'B-' },
  { value: 'AB+', label: 'AB+' },
  { value: 'AB-', label: 'AB-' },
  { value: 'O+', label: 'O+' },
  { value: 'O-', label: 'O-' },
];

export const SIM_CLASS_OPTIONS = [
  { value: 'SIM A', label: 'SIM A (Passenger / Light Vehicle)' },
  { value: 'SIM B1', label: 'SIM B1 (Bus / Medium Truck)' },
  { value: 'SIM B1 Umum', label: 'SIM B1 Umum' },
  { value: 'SIM B2', label: 'SIM B2 (Heavy Vehicle / Articulated)' },
  { value: 'SIM B2 Umum', label: 'SIM B2 Umum (Mining Heavy Haul)' },
  { value: 'SIM C', label: 'SIM C' },
];

export const UNIT_CATEGORY_OPTIONS = [
  { value: 'SIMPER_VEHICLE', label: 'SIMPER Vehicle Class' },
  { value: 'KIMPER_EQUIPMENT', label: 'KIMPER Equipment / High-Risk Skill' },
  { value: 'ACCESS_ZONE', label: 'Site Access Zone' },
];

export function getStatusBadgeVariant(status) {
  const s = String(status || '').toUpperCase();
  if (['ISSUED', 'ACTIVE', 'MINE_PERMIT'].includes(s)) return 'blue';
  if (['PENDING_APPROVAL', 'EXPIRING_SOON', 'SIMPER', 'KIMPER', 'CONTRACTOR_PERMIT'].includes(s)) return 'sky';
  if (['EXPIRED', 'SUSPENDED', 'REVOKED', 'REJECTED'].includes(s)) return 'danger';
  return 'muted';
}
