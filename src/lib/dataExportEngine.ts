import type { Language } from '@/types/app';

const FORMULA_TRIGGER_RE = /^[=+\-@\t\r]/;

/**
 * Neutralizes CSV formula injection (CWE-1236) and applies RFC 4180 escaping.
 */
export function neutralizeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  if (FORMULA_TRIGGER_RE.test(str.trimStart())) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsvString(
  headers: readonly string[],
  rows: ReadonlyArray<ReadonlyArray<unknown>>
): string {
  const headerLine = headers.map(neutralizeCsvCell).join(',');
  const dataLines = rows.map((row) => row.map(neutralizeCsvCell).join(','));
  // Prepend UTF-8 BOM so Arabic renders cleanly in Microsoft Excel
  return `\uFEFF${[headerLine, ...dataLines].join('\r\n')}`;
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface PdfReportSection {
  heading: string;
  columns: string[];
  rows: string[][];
}

/**
 * Hidden iframe print flow (AUD-030):
 * Avoids window.open(..., 'noopener') returning null and avoids popup blockers on mobile/desktop.
 */
export function openPrintablePdfReport(
  title: string,
  language: Language,
  generatedAt: string,
  sections: PdfReportSection[]
): void {
  const dir = language === 'ar' ? 'rtl' : 'ltr';
  const sectionHtml = sections
    .map(
      (sec) => `
      <section style="margin-bottom:24px;">
        <h2 style="font-size:16px;border-bottom:1px solid #cbd5e1;padding-bottom:6px;margin-bottom:10px;">
          ${escapeHtml(sec.heading)}
        </h2>
        <table style="width:100%;border-collapse:collapse;font-size:12px;">
          <thead>
            <tr>
              ${sec.columns
                .map(
                  (col) =>
                    `<th style="text-align:start;border-bottom:2px solid #94a3b8;padding:6px;">${escapeHtml(
                      col
                    )}</th>`
                )
                .join('')}
            </tr>
          </thead>
          <tbody>
            ${sec.rows
              .map(
                (r) => `
              <tr>
                ${r
                  .map(
                    (cell) =>
                      `<td style="border-bottom:1px solid #e2e8f0;padding:6px;">${escapeHtml(
                        cell
                      )}</td>`
                  )
                  .join('')}
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </section>`
    )
    .join('');

  const html = `<!doctype html>
<html lang="${language}" dir="${dir}">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; padding: 32px; line-height: 1.5; }
    h1 { margin: 0 0 4px 0; font-size: 22px; }
    .meta { color: #64748b; font-size: 12px; margin-bottom: 24px; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  <h1>${escapeHtml(title)}</h1>
  <p class="meta">DUOVOLT — ${escapeHtml(generatedAt)}</p>
  ${sectionHtml}
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');

  const cleanup = () => {
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  };

  iframe.onload = () => {
    const frameWin = iframe.contentWindow;
    if (!frameWin) {
      cleanup();
      return;
    }
    frameWin.addEventListener('afterprint', cleanup, { once: true });
    frameWin.focus();
    frameWin.print();
    // Safety cleanup fallback if browser doesn't fire afterprint
    window.setTimeout(cleanup, 60_000);
  };

  iframe.srcdoc = html;
  document.body.appendChild(iframe);
}
