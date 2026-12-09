import base64
import hashlib
import html
from pathlib import Path

from app.core.config import get_settings


def _photo_to_data_uri(photo_path: str | None) -> str | None:
    if not photo_path:
        return None
    rel = photo_path.lstrip("/")
    if rel.startswith("uploads/"):
        rel = rel[len("uploads/"):]
    abs_path = (get_settings().upload_path / rel).resolve()
    if not abs_path.exists() or not abs_path.is_file():
        return None
    ext = abs_path.suffix.lower()
    mime = "image/png" if ext == ".png" else ("image/webp" if ext == ".webp" else "image/jpeg")
    b64 = base64.b64encode(abs_path.read_bytes()).decode("ascii")
    return f"data:{mime};base64,{b64}"


def _build_qr_svg(payload_text: str, size: int = 64) -> str:
    """Deterministic crisp 15x15 verification QR-style matrix SVG with 3 finder patterns."""
    digest = hashlib.sha256(payload_text.encode("utf-8")).digest()
    bits = "".join(f"{b:08b}" for b in digest)
    n = 15
    cell = size / n
    rects = []

    def is_finder(r: int, c: int) -> bool:
        for fr, fc in ((0, 0), (0, n - 5), (n - 5, 0)):
            if fr <= r < fr + 5 and fc <= c < fc + 5:
                dr, dc = r - fr, c - fc
                return dr in (0, 4) or dc in (0, 4) or (dr == 2 and dc == 2)
        return False

    def in_finder_zone(r: int, c: int) -> bool:
        for fr, fc in ((0, 0), (0, n - 5), (n - 5, 0)):
            if fr <= r < fr + 6 and fc <= c < fc + 6:
                return True
        return False

    bit_idx = 0
    for r in range(n):
        for c in range(n):
            filled = False
            if in_finder_zone(r, c):
                filled = is_finder(r, c)
            else:
                filled = bits[bit_idx % len(bits)] == "1"
                bit_idx += 1
            if filled:
                rects.append(
                    f'<rect x="{c * cell:.2f}" y="{r * cell:.2f}" width="{cell + 0.15:.2f}" height="{cell + 0.15:.2f}" fill="#0F172A"/>'
                )

    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 {size} {size}" '
        f'style="background:#FFFFFF;padding:3px;box-sizing:content-box;">'
        + "".join(rects)
        + "</svg>"
    )


def render_permit_card_html(card: dict) -> str:
    e = html.escape
    tpl = card.get("template") or {}
    orientation = (tpl.get("orientation") or "PORTRAIT").upper()
    primary = tpl.get("primary_color") or "#1E3A8A"
    accent = tpl.get("accent_color") or "#0284C7"
    badge_label = tpl.get("badge_label") or card.get("card_type", "PERMIT CARD").replace("_", " ")
    company_title = tpl.get("company_title") or "PT MINING OPERATIONS INDONESIA"
    company_subtitle = tpl.get("company_subtitle") or "Health, Safety & Environment (HSE)"
    authority_title = tpl.get("authority_title") or "Kepala Teknik Tambang (KTT) / HSE Manager"
    back_terms = tpl.get("back_terms") or (
        "1. This card must be worn visibly at all times inside operational areas.\n"
        "2. Strictly non-transferable and remains property of the Company.\n"
        "3. Report immediately to HSE / Security if lost or damaged."
    )

    photo_uri = _photo_to_data_uri(card.get("photo_path"))
    initials = "".join(p[0].upper() for p in str(card.get("holder_name") or "U").split()[:2]) or "U"
    qr_svg = _build_qr_svg(
        f"{card.get('card_number')}|{card.get('employee_code')}|{card.get('card_type')}|{card.get('expiry_date')}",
        size=58,
    )

    units = card.get("authorized_units") or []
    zones = card.get("access_zones") or []

    units_html = (
        "".join(
            f"<div class='unit-row'><span class='chk'>✓</span><span>{e(u)}</span></div>"
            for u in units[:8]
        )
        if units
        else "<div class='muted-note'>Standard General Access Only</div>"
    )
    zones_html = (
        "".join(f"<span class='zone-pill'>{e(z)}</span>" for z in zones[:6])
        if zones
        else "<span class='zone-pill'>GENERAL SITE</span>"
    )
    terms_lines = "".join(
        f"<li>{e(line.lstrip('0123456789.-• '))}</li>"
        for line in back_terms.splitlines()
        if line.strip()
    )

    is_landscape = orientation == "LANDSCAPE"
    card_w = "85.6mm" if is_landscape else "54mm"
    card_h = "54mm" if is_landscape else "85.6mm"

    photo_block = (
        f"<img src='{photo_uri}' alt='Holder Photo' class='photo-img' />"
        if photo_uri
        else f"<div class='photo-placeholder'>{e(initials)}</div>"
    )

    extra_cred_front = ""
    if card.get("card_type") == "SIMPER" and (card.get("sim_polisi_class") or card.get("sim_polisi_number")):
        extra_cred_front = (
            f"<div class='kv'><span>SIM Polisi</span><strong>{e(card.get('sim_polisi_class') or '')} "
            f"{e(card.get('sim_polisi_number') or '')}</strong></div>"
        )
    elif card.get("card_type") == "KIMPER" and card.get("sio_certificate_number"):
        extra_cred_front = f"<div class='kv'><span>SIO / Cert</span><strong>{e(card['sio_certificate_number'])}</strong></div>"

    if is_landscape:
        front_body = f"""
        <div class="land-body">
          <div class="land-left">
            {photo_block}
            <div class="status-tag">{e(card.get('status', 'ISSUED'))}</div>
          </div>
          <div class="land-right">
            <div class="holder-name">{e(card['holder_name'])}</div>
            <div class="holder-pos">{e(card['position_title'])}</div>
            <div class="kv-grid">
              <div class="kv"><span>NIK / ID</span><strong>{e(card['employee_code'])}</strong></div>
              <div class="kv"><span>Department</span><strong>{e(card.get('department_name') or '-')}</strong></div>
              <div class="kv"><span>Company</span><strong>{e(card['company_name'])}</strong></div>
              <div class="kv"><span>Site</span><strong>{e(card.get('site_name') or '-')}</strong></div>
              {extra_cred_front}
            </div>
            <div class="valid-strip">
              <div><span>CARD NO.</span><strong>{e(card['card_number'])}</strong></div>
              <div><span>VALID UNTIL</span><strong>{card['expiry_date']}</strong></div>
            </div>
          </div>
        </div>
        """
    else:
        front_body = f"""
        <div class="port-body">
          <div class="port-photo-wrap">{photo_block}</div>
          <div class="holder-name center">{e(card['holder_name'])}</div>
          <div class="holder-pos center">{e(card['position_title'])}</div>
          <div class="company-chip">{e(card['company_name'])}</div>
          <div class="kv-grid port">
            <div class="kv"><span>NIK / ID</span><strong>{e(card['employee_code'])}</strong></div>
            <div class="kv"><span>Dept</span><strong>{e(card.get('department_name') or '-')}</strong></div>
            <div class="kv"><span>Site</span><strong>{e(card.get('site_name') or '-')}</strong></div>
            <div class="kv"><span>Blood</span><strong>{e(card.get('blood_type') or '-')}</strong></div>
            {extra_cred_front}
          </div>
          <div class="zones-row">{zones_html}</div>
          <div class="valid-strip">
            <div><span>NO: {e(card['card_number'])}</span></div>
            <div><span>EXP: <strong>{card['expiry_date']}</strong></span></div>
          </div>
        </div>
        """

    return f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>{e(card['card_number'])} — {e(card['holder_name'])}</title>
  <style>
    * {{ box-sizing: border-box; }}
    body {{
      font-family: 'Segoe UI', Arial, sans-serif;
      background: #E2E8F0;
      color: #0F172A;
      margin: 0;
      padding: 24px;
    }}
    .toolbar {{
      max-width: 720px;
      margin: 0 auto 20px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: #FFFFFF;
      padding: 12px 18px;
      box-shadow: 0 4px 16px rgba(15,23,42,0.08);
    }}
    .toolbar-title {{ font-weight: 700; font-size: 14px; color: #1E3A8A; }}
    .toolbar-sub {{ font-size: 12px; color: #64748B; }}
    .btn {{
      background: {primary};
      color: #FFFFFF;
      border: 0;
      padding: 9px 18px;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
    }}
    .sheet {{
      max-width: 720px;
      margin: 0 auto;
      display: flex;
      flex-wrap: wrap;
      gap: 24px;
      justify-content: center;
    }}
    .card-col {{ display: flex; flex-direction: column; align-items: center; gap: 6px; }}
    .side-label {{ font-size: 11px; font-weight: 700; color: #475569; text-transform: uppercase; letter-spacing: 0.5px; }}
    .id-card {{
      width: {card_w};
      height: {card_h};
      background: #FFFFFF;
      box-shadow: 0 8px 24px rgba(15,23,42,0.16);
      overflow: hidden;
      display: flex;
      flex-direction: column;
      position: relative;
      border: 0.3mm dashed #CBD5E1;
    }}
    .card-header {{
      background: {primary};
      color: #FFFFFF;
      padding: 2.5mm 3mm;
      border-bottom: 1.2mm solid {accent};
      display: flex;
      justify-content: space-between;
      align-items: center;
    }}
    .co-title {{ font-size: 7.5pt; font-weight: 800; letter-spacing: 0.2px; line-height: 1.15; }}
    .co-sub {{ font-size: 5.5pt; opacity: 0.88; margin-top: 0.5mm; }}
    .type-badge {{
      background: {accent};
      color: #FFFFFF;
      font-size: 6.2pt;
      font-weight: 800;
      padding: 1mm 2mm;
      letter-spacing: 0.4px;
      white-space: nowrap;
    }}
    .port-body {{
      padding: 2.5mm 3mm;
      display: flex;
      flex-direction: column;
      flex: 1;
      gap: 1.4mm;
    }}
    .port-photo-wrap {{
      width: 22mm;
      height: 27mm;
      margin: 0 auto;
      border: 0.6mm solid {accent};
      overflow: hidden;
      background: #F1F5F9;
    }}
    .land-body {{
      padding: 2.5mm 3mm;
      display: flex;
      gap: 3mm;
      flex: 1;
    }}
    .land-left {{
      width: 23mm;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 1.5mm;
    }}
    .land-left .photo-img, .land-left .photo-placeholder {{
      width: 22mm;
      height: 29mm;
      border: 0.6mm solid {accent};
    }}
    .land-right {{
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 1.2mm;
      min-width: 0;
    }}
    .photo-img {{ width: 100%; height: 100%; object-fit: cover; display: block; }}
    .photo-placeholder {{
      width: 100%; height: 100%;
      display: flex; align-items: center; justify-content: center;
      background: #E0F2FE; color: {primary}; font-size: 16pt; font-weight: 800;
    }}
    .status-tag {{
      background: #EFF6FF; color: {primary};
      font-size: 5.8pt; font-weight: 800; padding: 0.6mm 2mm;
    }}
    .holder-name {{ font-size: 9pt; font-weight: 800; color: #0F172A; line-height: 1.15; }}
    .holder-pos {{ font-size: 6.5pt; font-weight: 600; color: {primary}; line-height: 1.15; }}
    .center {{ text-align: center; }}
    .company-chip {{
      text-align: center;
      font-size: 6pt;
      font-weight: 700;
      color: #475569;
      background: #F1F5F9;
      padding: 0.7mm 1.5mm;
    }}
    .kv-grid {{
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 1mm 2mm;
      margin-top: 0.5mm;
    }}
    .kv span {{ display: block; font-size: 5pt; color: #64748B; text-transform: uppercase; font-weight: 700; }}
    .kv strong {{ display: block; font-size: 6.3pt; color: #0F172A; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }}
    .zones-row {{ display: flex; flex-wrap: wrap; gap: 1mm; justify-content: center; margin-top: 0.5mm; }}
    .zone-pill {{
      background: #E0F2FE; color: {primary};
      font-size: 5pt; font-weight: 800; padding: 0.4mm 1.3mm;
    }}
    .valid-strip {{
      margin-top: auto;
      background: {primary};
      color: #FFFFFF;
      padding: 1.4mm 2.2mm;
      display: flex;
      justify-content: space-between;
      font-size: 5.8pt;
    }}
    .valid-strip span {{ opacity: 0.85; margin-right: 1mm; }}
    .valid-strip strong {{ font-weight: 800; }}
    .back-body {{
      padding: 2.5mm 3mm;
      display: flex;
      flex-direction: column;
      flex: 1;
      gap: 1.6mm;
    }}
    .back-sec-title {{
      font-size: 6pt;
      font-weight: 800;
      color: {primary};
      text-transform: uppercase;
      border-bottom: 0.3mm solid #CBD5E1;
      padding-bottom: 0.5mm;
      margin-bottom: 0.8mm;
    }}
    .unit-list {{ display: grid; grid-template-columns: {"1fr 1fr" if is_landscape else "1fr"}; gap: 0.7mm 2mm; }}
    .unit-row {{ font-size: 5.8pt; display: flex; align-items: center; gap: 1mm; color: #0F172A; font-weight: 600; }}
    .chk {{ color: {accent}; font-weight: 900; }}
    .muted-note {{ font-size: 5.8pt; color: #64748B; }}
    .back-meta {{ display: flex; justify-content: space-between; gap: 2mm; background: #F8FAFC; padding: 1.2mm 1.8mm; font-size: 5.6pt; }}
    .terms {{ margin: 0; padding-left: 3mm; font-size: 5.2pt; color: #475569; line-height: 1.35; }}
    .back-footer {{
      margin-top: auto;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 2mm;
    }}
    .sig-box {{ flex: 1; font-size: 5.3pt; color: #475569; }}
    .sig-line {{ border-top: 0.3mm solid #64748B; margin-top: 5mm; padding-top: 0.6mm; font-weight: 700; color: #0F172A; }}
    @media print {{
      body {{ background: #FFFFFF; padding: 6mm; }}
      .toolbar, .side-label {{ display: none; }}
      .id-card {{ box-shadow: none; -webkit-print-color-adjust: exact; print-color-adjust: exact; }}
    }}
  </style>
</head>
<body>
  <div class="toolbar">
    <div>
      <div class="toolbar-title">{e(card['card_number'])} — {e(card['holder_name'])} ({e(badge_label)})</div>
      <div class="toolbar-sub">CR80 Standard Size ({card_w} × {card_h}) • Front &amp; Back Ready for Card Printer or PDF</div>
    </div>
    <button class="btn" onclick="window.print()">Print / Save PDF</button>
  </div>

  <div class="sheet">
    <!-- FRONT SIDE -->
    <div class="card-col">
      <div class="side-label">Front Side (Tampak Depan)</div>
      <div class="id-card">
        <div class="card-header">
          <div>
            <div class="co-title">{e(company_title)}</div>
            <div class="co-sub">{e(company_subtitle)}</div>
          </div>
          <div class="type-badge">{e(badge_label)}</div>
        </div>
        {front_body}
      </div>
    </div>

    <!-- BACK SIDE -->
    <div class="card-col">
      <div class="side-label">Back Side (Tampak Belakang)</div>
      <div class="id-card">
        <div class="card-header">
          <div>
            <div class="co-title">AUTHORIZATION &amp; COMPLIANCE</div>
            <div class="co-sub">{e(card['card_number'])} • {e(card['employee_code'])}</div>
          </div>
          <div class="type-badge">{e(card.get('blood_type') or 'HSE')}</div>
        </div>
        <div class="back-body">
          <div>
            <div class="back-sec-title">Authorized Vehicles / Equipment / Competencies</div>
            <div class="unit-list">{units_html}</div>
          </div>

          <div class="back-meta">
            <div><strong>Emergency:</strong> {e(card.get('emergency_contact') or 'Site HSE Hotline 112')}</div>
            <div><strong>Issued:</strong> {card['issue_date']}</div>
          </div>

          {f"<div class='muted-note'><strong>Restrictions:</strong> {e(card['restrictions'])}</div>" if card.get('restrictions') else ""}

          <div>
            <div class="back-sec-title">Terms &amp; Safety Rules</div>
            <ol class="terms">{terms_lines}</ol>
          </div>

          <div class="back-footer">
            <div class="sig-box">
              <div>Authorized By / Disetujui Oleh:</div>
              <div class="sig-line">{e(card.get('approved_by_name') or authority_title)}</div>
              <div>{e(authority_title)}</div>
            </div>
            <div>{qr_svg}</div>
          </div>
        </div>
      </div>
    </div>
  </div>
</body>
</html>"""
