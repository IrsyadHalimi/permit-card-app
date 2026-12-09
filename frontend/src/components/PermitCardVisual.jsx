import { getMediaUrl } from '../api/client';
import { getInitials } from '../utils/format';

function MiniQrSvg({ seed = 'MINEPASS', size = 54 }) {
  // Deterministic 11x11 verification matrix SVG for crisp card preview
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const n = 11;
  const cell = size / n;
  const cells = [];

  const isFinder = (r, c) => {
    const corners = [
      [0, 0],
      [0, n - 3],
      [n - 3, 0],
    ];
    for (const [fr, fc] of corners) {
      if (r >= fr && r < fr + 3 && c >= fc && c < fc + 3) {
        const dr = r - fr;
        const dc = c - fc;
        return dr === 0 || dr === 2 || dc === 0 || dc === 2 || (dr === 1 && dc === 1);
      }
    }
    return null;
  };

  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const f = isFinder(r, c);
      let on = f;
      if (on === null) {
        const idx = r * n + c;
        on = (((hash >>> (idx % 24)) ^ (idx * 17)) & 1) === 1;
      }
      if (on) {
        cells.push(
          <rect
            key={`${r}-${c}`}
            x={c * cell}
            y={r * cell}
            width={cell + 0.2}
            height={cell + 0.2}
            fill="#0F172A"
          />
        );
      }
    }
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="bg-white p-1 shrink-0"
    >
      {cells}
    </svg>
  );
}

/**
 * Interactive Front & Back CR80 Permit / SIMPER / KIMPER ID Card Visual Renderer
 */
export function PermitCardVisual({ card, template, side = 'both' }) {
  const tpl = template || card?.template || {};
  const orientation = (tpl.orientation || 'PORTRAIT').toUpperCase();
  const isLandscape = orientation === 'LANDSCAPE';
  const primary = tpl.primary_color || '#1E3A8A';
  const accent = tpl.accent_color || '#0284C7';
  const badgeLabel = tpl.badge_label || (card?.card_type || 'MINE PERMIT').replace('_', ' ');
  const companyTitle = tpl.company_title || 'PT MINING OPERATIONS INDONESIA';
  const companySubtitle = tpl.company_subtitle || 'Health, Safety & Environment (HSE)';
  const authorityTitle = tpl.authority_title || 'Kepala Teknik Tambang (KTT) / HSE Manager';
  const backTerms =
    tpl.back_terms ||
    '1. Must be worn visibly at all times inside operational areas.\n2. Strictly non-transferable.\n3. Report immediately if lost or damaged.';

  const photoSrc = card?.photo_preview || getMediaUrl(card?.photo_path);
  const holderName = card?.holder_name || 'Employee Full Name';
  const empCode = card?.employee_code || 'EMP-000';
  const position = card?.position_title || 'Position Title';
  const companyName = card?.company_name || 'PT Mining Operations Indonesia';
  const deptName = card?.department_name || 'Operations';
  const siteName = card?.site_name || 'Main Site';
  const cardNumber = card?.card_number || 'PREVIEW-0001';
  const issueDate = card?.issue_date || '2026-01-01';
  const expiryDate = card?.expiry_date || '2027-01-01';
  const bloodType = card?.blood_type || '-';
  const emergency = card?.emergency_contact || 'Site HSE Hotline 112';
  const units = card?.authorized_units || [];
  const zones = card?.access_zones || [];
  const status = card?.status || 'ISSUED';

  const cardSizeClass = isLandscape
    ? 'w-[390px] max-w-full min-h-[246px]'
    : 'w-[258px] max-w-full min-h-[404px]';

  const photoNode = photoSrc ? (
    <img src={photoSrc} alt={holderName} className="w-full h-full object-cover block" />
  ) : (
    <div
      className="w-full h-full flex items-center justify-center font-extrabold text-[26px]"
      style={{ backgroundColor: '#E0F2FE', color: primary }}
    >
      {getInitials(holderName)}
    </div>
  );

  const termsList = backTerms
    .split('\n')
    .map((l) => l.trim().replace(/^[0-9.\-•\s]+/, ''))
    .filter(Boolean);

  const frontCard = (
    <div className="flex flex-col items-center gap-1.5">
      <div className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
        Front Side ({isLandscape ? 'Landscape CR80' : 'Portrait CR80'})
      </div>
      <div className={`${cardSizeClass} bg-white shadow-md overflow-hidden flex flex-col`}>
        {/* Header */}
        <div
          className="px-3.5 py-2.5 text-white flex items-center justify-between gap-2"
          style={{ backgroundColor: primary, borderBottom: `4px solid ${accent}` }}
        >
          <div className="min-w-0">
            <div className="text-[11px] font-extrabold leading-tight truncate">{companyTitle}</div>
            <div className="text-[9px] opacity-85 truncate">{companySubtitle}</div>
          </div>
          <div
            className="px-2 py-0.5 text-[10px] font-extrabold tracking-wide text-white shrink-0"
            style={{ backgroundColor: accent }}
          >
            {badgeLabel}
          </div>
        </div>

        {/* Body */}
        {isLandscape ? (
          <div className="p-3.5 flex gap-3.5 flex-1">
            <div className="w-[92px] shrink-0 flex flex-col items-center gap-1.5">
              <div
                className="w-[90px] h-[118px] overflow-hidden bg-canvas"
                style={{ border: `2px solid ${accent}` }}
              >
                {photoNode}
              </div>
              <span
                className="px-2 py-0.5 text-[9px] font-extrabold uppercase"
                style={{ backgroundColor: '#EFF6FF', color: primary }}
              >
                {status}
              </span>
            </div>

            <div className="flex-1 min-w-0 flex flex-col gap-1.5">
              <div>
                <div className="text-[14px] font-extrabold text-ink leading-tight truncate">
                  {holderName}
                </div>
                <div className="text-[11px] font-bold truncate" style={{ color: primary }}>
                  {position}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[10px] mt-0.5">
                <div>
                  <div className="text-[8px] uppercase font-bold text-ink-muted">NIK / ID</div>
                  <div className="font-bold text-ink truncate">{empCode}</div>
                </div>
                <div>
                  <div className="text-[8px] uppercase font-bold text-ink-muted">Department</div>
                  <div className="font-bold text-ink truncate">{deptName}</div>
                </div>
                <div>
                  <div className="text-[8px] uppercase font-bold text-ink-muted">Company</div>
                  <div className="font-bold text-ink truncate">{companyName}</div>
                </div>
                <div>
                  <div className="text-[8px] uppercase font-bold text-ink-muted">Site</div>
                  <div className="font-bold text-ink truncate">{siteName}</div>
                </div>
                {card?.card_type === 'SIMPER' && (card?.sim_polisi_class || card?.sim_polisi_number) && (
                  <div className="col-span-2">
                    <div className="text-[8px] uppercase font-bold text-ink-muted">SIM Polisi</div>
                    <div className="font-bold text-ink truncate">
                      {card.sim_polisi_class} {card.sim_polisi_number}
                    </div>
                  </div>
                )}
                {card?.card_type === 'KIMPER' && card?.sio_certificate_number && (
                  <div className="col-span-2">
                    <div className="text-[8px] uppercase font-bold text-ink-muted">SIO / Certificate</div>
                    <div className="font-bold text-ink truncate">{card.sio_certificate_number}</div>
                  </div>
                )}
              </div>

              <div
                className="mt-auto px-2.5 py-1.5 text-white flex items-center justify-between text-[9px]"
                style={{ backgroundColor: primary }}
              >
                <span>
                  NO: <strong>{cardNumber}</strong>
                </span>
                <span>
                  EXP: <strong>{expiryDate}</strong>
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-3.5 flex flex-col items-center gap-2 flex-1">
            <div
              className="w-[96px] h-[124px] overflow-hidden bg-canvas"
              style={{ border: `2px solid ${accent}` }}
            >
              {photoNode}
            </div>

            <div className="text-center w-full">
              <div className="text-[14px] font-extrabold text-ink leading-tight truncate">
                {holderName}
              </div>
              <div className="text-[11px] font-bold truncate mt-0.5" style={{ color: primary }}>
                {position}
              </div>
              <div className="text-[10px] font-semibold text-ink-secondary bg-canvas px-2 py-0.5 mt-1 truncate">
                {companyName}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 w-full text-[10px] mt-1">
              <div>
                <div className="text-[8px] uppercase font-bold text-ink-muted">NIK / ID</div>
                <div className="font-bold text-ink truncate">{empCode}</div>
              </div>
              <div>
                <div className="text-[8px] uppercase font-bold text-ink-muted">Department</div>
                <div className="font-bold text-ink truncate">{deptName}</div>
              </div>
              <div>
                <div className="text-[8px] uppercase font-bold text-ink-muted">Site</div>
                <div className="font-bold text-ink truncate">{siteName}</div>
              </div>
              <div>
                <div className="text-[8px] uppercase font-bold text-ink-muted">Blood Type</div>
                <div className="font-bold text-ink">{bloodType}</div>
              </div>
            </div>

            {zones.length > 0 && (
              <div className="flex flex-wrap justify-center gap-1 w-full">
                {zones.slice(0, 4).map((z) => (
                  <span
                    key={z}
                    className="px-1.5 py-0.5 text-[8px] font-extrabold"
                    style={{ backgroundColor: '#E0F2FE', color: primary }}
                  >
                    {z}
                  </span>
                ))}
              </div>
            )}

            <div
              className="mt-auto w-full px-2.5 py-1.5 text-white flex items-center justify-between text-[9px]"
              style={{ backgroundColor: primary }}
            >
              <span>{cardNumber}</span>
              <span>
                EXP: <strong>{expiryDate}</strong>
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  const backCard = (
    <div className="flex flex-col items-center gap-1.5">
      <div className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
        Back Side (Authorization &amp; QR)
      </div>
      <div className={`${cardSizeClass} bg-white shadow-md overflow-hidden flex flex-col`}>
        <div
          className="px-3.5 py-2 text-white flex items-center justify-between gap-2"
          style={{ backgroundColor: primary, borderBottom: `4px solid ${accent}` }}
        >
          <div className="min-w-0">
            <div className="text-[10px] font-extrabold tracking-wide">AUTHORIZATION &amp; COMPLIANCE</div>
            <div className="text-[9px] opacity-85">
              {cardNumber} &bull; {empCode}
            </div>
          </div>
          <div
            className="px-2 py-0.5 text-[10px] font-extrabold text-white shrink-0"
            style={{ backgroundColor: accent }}
          >
            {bloodType !== '-' ? bloodType : 'HSE'}
          </div>
        </div>

        <div className="p-3 flex flex-col gap-2 flex-1 text-[10px]">
          <div>
            <div
              className="text-[9px] font-extrabold uppercase pb-0.5 mb-1"
              style={{ color: primary, borderBottom: '1px solid #CBD5E1' }}
            >
              Authorized Units / Equipment / Competencies
            </div>
            {units.length > 0 ? (
              <div className={`grid ${isLandscape ? 'grid-cols-2' : 'grid-cols-1'} gap-1`}>
                {units.slice(0, 6).map((u) => (
                  <div key={u} className="flex items-start gap-1 text-[9px] font-semibold text-ink">
                    <span style={{ color: accent }} className="font-extrabold">
                      ✓
                    </span>
                    <span className="truncate">{u}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-[9px] text-ink-muted">General Authorized Access Only</div>
            )}
          </div>

          <div className="bg-canvas px-2 py-1.5 flex items-center justify-between gap-2 text-[9px]">
            <span className="truncate">
              <strong>Emergency:</strong> {emergency}
            </span>
            <span className="shrink-0">
              <strong>Issued:</strong> {issueDate}
            </span>
          </div>

          {card?.restrictions && (
            <div className="text-[9px] text-danger font-semibold">
              Note: {card.restrictions}
            </div>
          )}

          <div>
            <div
              className="text-[9px] font-extrabold uppercase pb-0.5 mb-1"
              style={{ color: primary, borderBottom: '1px solid #CBD5E1' }}
            >
              Terms &amp; Safety Rules
            </div>
            <ol className="list-decimal pl-3.5 text-[8.5px] text-ink-secondary space-y-0.5 leading-snug">
              {termsList.slice(0, 4).map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ol>
          </div>

          <div className="mt-auto flex items-end justify-between gap-2 pt-1">
            <div className="text-[8.5px] text-ink-secondary flex-1">
              <div>Authorized By:</div>
              <div className="mt-4 pt-0.5 font-bold text-ink" style={{ borderTop: '1px solid #94A3B8' }}>
                {card?.approved_by_name || authorityTitle}
              </div>
              <div className="text-[8px] text-ink-muted truncate">{authorityTitle}</div>
            </div>
            <MiniQrSvg seed={`${cardNumber}|${empCode}|${expiryDate}`} size={52} />
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex flex-wrap items-start justify-center gap-6">
      {(side === 'both' || side === 'front') && frontCard}
      {(side === 'both' || side === 'back') && backCard}
    </div>
  );
}
