import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { creditPaymentShareMessage } from '../shared/creditSharing.js';
globalThis.localStorage = { getItem: () => 'ar' };
globalThis.fetch = async url => new Response(await readFile(new URL(url)));
const { default: i18n } = await import('../src/i18n/index.js');
const { createCreditStatementPDF } = await import('../src/composent/Usercridit/creditStatementPDF.js');
for (const language of ['ar', 'fr']) for (const kind of ['payment','statement']) test(language + ' ' + kind + ' PDF keeps the negative balance and explains the customer advance', async () => {
  const options = { t: i18n.getFixedT(language), rtl: language === 'ar', locale: language === 'ar' ? 'ar-MA' : 'fr-MA' };
  const data = { kind, historical: true, reference: 'RC-ADVANCE-100', date: '2026-12-15T10:00:00Z', customer: { name: 'فاطمة Fatima', phone: '0612345678' }, actor: { name: 'صاحب المحل', role: 'admin' }, total: 200, paidBefore: 0, paid: 300, amount: 300, remainingBefore: 200, remaining: -100, lines: [{ id: 'line', nom: 'قميص Shirt', Quantite: 1, prix: 200, Paiement: 0, Date: '2026-12-14' }] };
  const document = await createCreditStatementPDF(data, {}, options);
  const pdf = await getDocument({ data: new Uint8Array(document.output('arraybuffer')), useSystemFonts: true }).promise;
  let text = '', printedText = '';
  for (let pageNumber=1; pageNumber<=pdf.numPages; pageNumber++) {
    const page = await pdf.getPage(pageNumber), content = await page.getTextContent();
    text += content.items.map(item => item.str || '').join(' ');
    const operators = await page.getOperatorList();
    for (const [index, operation] of operators.fnArray.entries()) if (operation === OPS.showText) printedText += operators.argsArray[index][0].map(glyph => glyph?.unicode || '').join('') + ' ';
    for (const item of content.items.filter(item => item.str?.trim())) assert.ok(item.transform[4] >= -2 && item.transform[4] + item.width <= page.view[2] + 2, 'Amount or note must fit within the page');
  }
  // Text extraction can return RTL logical order; check the glyph order that
  // the PDF actually prints so the minus stays before the number.
  assert.match(printedText, /-100[,.]00/);
  assert.match(text, /300[,.]00/);
  if (language === 'fr') assert.match(text, /Avoir du client/);
  if (kind === 'payment') {
    const message = creditPaymentShareMessage(data, options);
    assert.ok(message.includes(options.t('creditDocuments.advanceNote', { amount: new Intl.NumberFormat(options.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(100) + ' ' + options.t('fesla.currency') })));
  }
  await pdf.cleanup?.();
});
