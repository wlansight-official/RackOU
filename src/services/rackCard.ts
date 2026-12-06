import { APP_CONFIG } from '../config/appConfig';
import { getPart } from '../data/catalog';
import type { CableLink, GradeLetter, RackUnitInstance } from '../data/types';

export interface RackCardPayload {
  title: string;
  subtitle: string;
  rackHeightU: number;
  units: readonly RackUnitInstance[];
  cables: readonly CableLink[];
  totalWatts: number;
  tempC: number;
  bolts: number;
  grade: GradeLetter;
}

export function renderRackCardToCanvas(canvas: HTMLCanvasElement, payload: RackCardPayload): void {
  const W = 600;
  const H = 900;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Brand navy backdrop
  ctx.fillStyle = '#041014';
  ctx.fillRect(0, 0, W, H);

  // Subtle pixel dot grid
  ctx.fillStyle = 'rgba(0, 231, 252, 0.08)';
  for (let y = 16; y < H; y += 16) {
    for (let x = 16; x < W; x += 16) {
      ctx.fillRect(x, y, 2, 2);
    }
  }

  // Outer cyan/amber pixel border
  ctx.strokeStyle = '#00E7FC';
  ctx.lineWidth = 6;
  ctx.strokeRect(16, 16, W - 32, H - 32);

  // Top hazard stripe
  for (let x = 24; x < W - 24; x += 24) {
    ctx.fillStyle = ((x / 24) % 2 === 0) ? '#FCA835' : '#0E0F0E';
    ctx.fillRect(x, 24, 24, 10);
  }

  // Header
  ctx.fillStyle = '#FDFDFD';
  ctx.font = 'bold 34px monospace';
  ctx.fillText(APP_CONFIG.appName, 40, 82);

  ctx.fillStyle = '#00E7FC';
  ctx.font = 'bold 18px monospace';
  ctx.fillText(payload.title.toUpperCase().slice(0, 34), 40, 112);

  ctx.fillStyle = '#9AA39C';
  ctx.font = '14px monospace';
  ctx.fillText(payload.subtitle, 40, 134);

  // Grade badge top-right
  ctx.fillStyle = '#FCA835';
  ctx.fillRect(W - 118, 48, 76, 76);
  ctx.fillStyle = '#041014';
  ctx.font = 'bold 46px monospace';
  ctx.fillText(payload.grade, W - 94, 102);

  // Rack chassis frame
  const rackX = 48;
  const rackY = 160;
  const rackW = W - 96;
  const rackH = 560;

  ctx.fillStyle = '#0E0F0E';
  ctx.fillRect(rackX, rackY, rackW, rackH);
  ctx.strokeStyle = '#3A413C';
  ctx.lineWidth = 4;
  ctx.strokeRect(rackX, rackY, rackW, rackH);

  // Draw units proportional to rackHeightU
  const displayU = Math.max(6, Math.min(26, payload.rackHeightU));
  const pad = 12;
  const slotH = Math.floor((rackH - pad * 2) / displayU);

  for (let u = 1; u <= displayU; u += 1) {
    const y = rackY + rackH - pad - u * slotH;
    ctx.fillStyle = '#181A19';
    ctx.fillRect(rackX + 10, y + 1, rackW - 20, Math.max(8, slotH - 2));
    ctx.fillStyle = '#6B746E';
    ctx.font = '11px monospace';
    ctx.fillText(`U${u}`, rackX + 16, y + Math.max(10, slotH - 4));
  }

  for (const unit of payload.units) {
    if (unit.rackId !== 'A') continue;
    const part = getPart(unit.partId);
    const y = rackY + rackH - pad - (unit.startU + unit.heightU - 1) * slotH;
    const h = unit.heightU * slotH - 2;
    ctx.fillStyle = part.bodyColor;
    ctx.fillRect(rackX + 46, y + 1, rackW - 60, Math.max(10, h));
    ctx.fillStyle = part.textColor;
    ctx.font = 'bold 13px monospace';
    ctx.fillText(part.shortLabel, rackX + 58, y + Math.min(h - 4, 16));

    // LED dot
    ctx.fillStyle = '#3DFF86';
    ctx.fillRect(rackX + rackW - 34, y + 5, 8, 8);
  }

  // Telemetry footer strip
  const footY = 744;
  const cards = [
    { lbl: 'POWER', val: `${payload.totalWatts}W`, col: '#FFB000' },
    { lbl: 'TEMP', val: `${payload.tempC}C`, col: '#3DFF86' },
    { lbl: 'BOLTS', val: `${payload.bolts}/5`, col: '#FFD23F' },
  ];
  cards.forEach((c, idx) => {
    const cx = 48 + idx * 172;
    ctx.fillStyle = '#121922';
    ctx.fillRect(cx, footY, 160, 76);
    ctx.strokeStyle = '#343A36';
    ctx.lineWidth = 2;
    ctx.strokeRect(cx, footY, 160, 76);
    ctx.fillStyle = '#9AA39C';
    ctx.font = 'bold 13px monospace';
    ctx.fillText(c.lbl, cx + 14, footY + 26);
    ctx.fillStyle = c.col;
    ctx.font = 'bold 26px monospace';
    ctx.fillText(c.val, cx + 14, footY + 58);
  });

  // Watermark
  ctx.fillStyle = '#00E7FC';
  ctx.font = 'bold 13px monospace';
  ctx.fillText(`${APP_CONFIG.appName} · ${APP_CONFIG.studioName} · RACK CARD`, 48, H - 36);
}

export function downloadRackCardPng(payload: RackCardPayload): string {
  const canvas = document.createElement('canvas');
  renderRackCardToCanvas(canvas, payload);
  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  const safeName = payload.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'rack';
  link.download = `rackou-${safeName}.png`;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return dataUrl;
}
