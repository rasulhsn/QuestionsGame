// Personalized achievement certificates rendered entirely on a client-side canvas.
import { formatDate, t } from '../i18n/az';
import { slugify } from '../lib/sanitize';
import { downloadBlob } from '../lib/download';

export interface CertificateInput {
  name: string;
  gameTitle: string;
  date: number;
  score: number;
  place: number | null;
  winner: boolean;
  teacherName?: string;
}

const W = 1754;
const H = 1240;
const DISPLAY = '"Manrope Variable", "Segoe UI", sans-serif';
const BODY = '"Nunito Sans Variable", "Segoe UI", sans-serif';

function wheel(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  const cols = ['#7955FF', '#25D9FF', '#FF5277', '#FFCA45', '#20D99A', '#4C8DFF', '#E15BFF', '#FF8A3D'];
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.12, 0, Math.PI * 2);
  ctx.fillStyle = '#D9A520';
  ctx.fill();
  cols.forEach((c, i) => {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r, (i / 8) * Math.PI * 2 - Math.PI / 2, ((i + 1) / 8) * Math.PI * 2 - Math.PI / 2);
    ctx.closePath();
    ctx.fillStyle = c;
    ctx.fill();
  });
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.38, 0, Math.PI * 2);
  ctx.fillStyle = '#111A3A';
  ctx.fill();
  ctx.restore();
}

export async function renderCertificate(c: CertificateInput): Promise<HTMLCanvasElement> {
  await document.fonts?.ready;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  // paper
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#FFFDF6');
  bg.addColorStop(1, '#F6EFD9');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  // borders
  ctx.strokeStyle = '#111A3A';
  ctx.lineWidth = 18;
  ctx.strokeRect(40, 40, W - 80, H - 80);
  ctx.strokeStyle = '#D9A520';
  ctx.lineWidth = 5;
  ctx.strokeRect(72, 72, W - 144, H - 144);
  // corner ornaments
  [
    [72, 72],
    [W - 72, 72],
    [72, H - 72],
    [W - 72, H - 72],
  ].forEach(([x, y]) => {
    ctx.beginPath();
    ctx.arc(x, y, 26, 0, Math.PI * 2);
    ctx.fillStyle = '#7955FF';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, 12, 0, Math.PI * 2);
    ctx.fillStyle = '#FFCA45';
    ctx.fill();
  });
  wheel(ctx, W / 2, 230, 70);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#111A3A';
  ctx.font = `800 40px ${DISPLAY}`;
  ctx.fillText(t.app.name.toLocaleUpperCase('az'), W / 2, 365);
  ctx.font = `900 110px ${DISPLAY}`;
  const title = c.winner ? t.results.certWinnerTitle : t.results.certTitle;
  const grad = ctx.createLinearGradient(W / 2 - 400, 0, W / 2 + 400, 0);
  grad.addColorStop(0, '#5B3BE8');
  grad.addColorStop(1, '#0FA3C7');
  ctx.fillStyle = grad;
  ctx.fillText(title, W / 2, 490);
  ctx.fillStyle = '#3A4470';
  ctx.font = `600 38px ${BODY}`;
  ctx.fillText(t.results.certPresented, W / 2, 575);
  // name
  ctx.fillStyle = '#111A3A';
  let size = 104;
  do {
    ctx.font = `900 ${size}px ${DISPLAY}`;
    size -= 4;
  } while (ctx.measureText(c.name).width > W - 360 && size > 40);
  ctx.fillText(c.name, W / 2, 700);
  ctx.strokeStyle = '#D9A520';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 420, 735);
  ctx.lineTo(W / 2 + 420, 735);
  ctx.stroke();
  ctx.fillStyle = '#3A4470';
  ctx.font = `600 38px ${BODY}`;
  let line = t.results.certFor(c.gameTitle);
  while (ctx.measureText(line).width > W - 300 && line.length > 20) line = line.slice(0, -2);
  ctx.fillText(line, W / 2, 810);
  ctx.fillStyle = '#111A3A';
  ctx.font = `800 46px ${DISPLAY}`;
  const scoreLine = c.place ? `${t.results.certPlace(c.place)}  ·  ${t.results.certScore(c.score)}` : t.results.certScore(c.score);
  ctx.fillText(scoreLine, W / 2, 890);
  // footer
  ctx.font = `600 32px ${BODY}`;
  ctx.fillStyle = '#3A4470';
  ctx.textAlign = 'left';
  ctx.fillText(`${t.results.certDate}: ${formatDate(c.date, false)}`, 190, 1080);
  // signature block: teacher name above the line, role below it
  const sigX = W - 355;
  ctx.textAlign = 'center';
  ctx.fillText(t.results.certSign, sigX, 1080);
  const teacher = (c.teacherName ?? '').trim();
  if (teacher) {
    ctx.fillStyle = '#111A3A';
    let ts = 40;
    do {
      ctx.font = `italic 700 ${ts}px ${BODY}`;
      ts -= 2;
    } while (ctx.measureText(teacher).width > 400 && ts > 18);
    ctx.fillText(teacher, sigX, 1025);
  }
  ctx.beginPath();
  ctx.moveTo(W - 520, 1040);
  ctx.lineTo(W - 190, 1040);
  ctx.strokeStyle = '#3A4470';
  ctx.lineWidth = 2;
  ctx.stroke();
  // medal for winners
  if (c.place && c.place <= 3) {
    const colors = ['#FFCA45', '#C9D1E3', '#E39A5B'];
    ctx.beginPath();
    ctx.arc(W - 260, 250, 85, 0, Math.PI * 2);
    ctx.fillStyle = colors[c.place - 1];
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.fillStyle = '#111A3A';
    ctx.textAlign = 'center';
    ctx.font = `900 84px ${DISPLAY}`;
    ctx.fillText(String(c.place), W - 260, 280);
  }
  return canvas;
}

export async function downloadCertificate(c: CertificateInput): Promise<void> {
  const canvas = await renderCertificate(c);
  const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('png'))), 'image/png'));
  downloadBlob(blob, `sertifikat-${slugify(c.name)}.png`);
}

/** Opens a print view with one certificate per page. */
export async function printCertificates(list: CertificateInput[]): Promise<void> {
  const urls: string[] = [];
  for (const c of list) urls.push((await renderCertificate(c)).toDataURL('image/png'));
  const host = document.createElement('div');
  host.className = 'print-only';
  host.setAttribute('aria-hidden', 'true');
  urls.forEach((u) => {
    const page = document.createElement('div');
    page.className = 'print-page';
    const img = document.createElement('img');
    img.src = u;
    img.style.width = '100%';
    page.appendChild(img);
    host.appendChild(page);
  });
  const style = document.createElement('style');
  style.textContent = '@media print { @page { size: A4 landscape; margin: 0; } body > *:not(.print-only) { display: none !important; } .print-only { display: block !important; } }';
  document.head.appendChild(style);
  document.body.appendChild(host);
  await Promise.all(Array.from(host.querySelectorAll('img')).map((i) => (i.complete ? Promise.resolve() : new Promise((r) => (i.onload = r)))));
  window.print();
  setTimeout(() => {
    host.remove();
    style.remove();
  }, 500);
}
