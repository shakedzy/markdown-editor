import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { withApp, closeAll, fixture, openFile, menu, waitFor } from '../harness.mjs';

after(closeAll);

/** The PDF page's text column in CSS px: A4 less its margins. */
const PAGE_WIDTH = 697;

// Nowhere for the browser's own line breaking to break.
const PATH = 'repo_key_'.repeat(20);
const row = (cells) => `| ${cells.join(' | ')} |\n`;
const table = (head, body) => row(head) + row(head.map(() => '---')) + row(body);
const COLUMNS = Array.from({ length: 24 }, (_, i) => `value${i}`);
const DOC = [
  table(['Path', 'Note'], [`\`${PATH}\``, 'ok']),
  table(COLUMNS, COLUMNS),
  table(['Name', 'Value'], ['internationalizationsettings', '1']),
].join('\n');

test('PDF export: tables wider than the page are made to fit it', async () => {
  const dir = fixture({ 'a.md': DOC });
  await withApp({}, async ({ app, win }) => {
    const page = await openFile(app, win, `${dir}/a.md`);
    await waitFor(() => page.evaluate(() => document.querySelectorAll('.preview table').length === 3), {
      message: 'preview showing the tables',
    });
    const shown = await page.evaluate(() => [...document.querySelectorAll('.preview table')].map((t) => t.textContent));

    // Take the document the renderer would have printed.
    await app.evaluate(({ ipcMain }) => {
      ipcMain.removeHandler('pdf:export');
      ipcMain.handle('pdf:export', (_e, args) => {
        globalThis.__pdfHtml = args.html;
        return null;
      });
    });
    await menu(app, page, 'exportPdf');
    const html = await waitFor(() => app.evaluate(() => globalThis.__pdfHtml), { message: 'exported document' });

    const tables = await page.evaluate(
      ([source, width]) => {
        const box = document.createElement('div');
        box.className = 'preview';
        box.style.cssText = `position: fixed; top: 0; left: 0; width: ${width}px; padding: 0`;
        box.innerHTML = new DOMParser().parseFromString(source, 'text/html').querySelector('body > .preview').innerHTML;
        document.body.append(box);
        const out = [...box.querySelectorAll('table')].map((t) => ({
          overflow: t.getBoundingClientRect().right - box.getBoundingClientRect().right,
          changed: t.hasAttribute('class') || t.hasAttribute('style') || !!t.querySelector('wbr'),
          text: t.textContent,
        }));
        box.remove();
        return out;
      },
      [html, PAGE_WIDTH],
    );

    for (const [i, t] of tables.entries()) assert.ok(t.overflow <= 1, `table ${i} is ${t.overflow}px too wide`);
    assert.deepEqual(tables.map((t) => t.changed), [true, true, false], 'only the wide tables are touched');
    assert.deepEqual(tables.map((t) => t.text), shown, 'no text added or lost');
  });
});
