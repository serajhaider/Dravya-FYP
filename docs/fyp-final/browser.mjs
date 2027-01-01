// Start the existing Vite configuration, keeping its actual /api proxy.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const req = createRequire(path.resolve('package.json'));
const { createServer } = await import(pathToFileURL(req.resolve('vite')));
const { chromium } = req('playwright');
const base =
  process.env.LOCALAPPDATA +
  '/DravyaFiveChecks/' +
  (process.env.DRAVYA_RELEASE_CHECK === '1' ? 'release-check/' : '');
const config = JSON.parse(fs.readFileSync(base + 'run.json', 'utf8'));
assert(process.env.CARDS_TEST === config.token);
const server = await createServer({ server: { strictPort: true, host: '127.0.0.1', port: 5187, proxy: { '/api': { target:'http://127.0.0.1:8187' } } }, envFile: false });
assert.equal(server.config.server.proxy['/api'].target, 'http://127.0.0.1:8187');
assert.equal(server.config.server.port, 5187);
await server.listen();
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const ctx = await browser.newContext({
    baseURL: 'http://127.0.0.1:5187',
    viewport: { width: 1366, height: 900 },
  });
  await ctx.route('**/*', (route) =>
    new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort(),
  );
  const p = await ctx.newPage(),
    api = ctx.request,
    errors = [];
  p.on('pageerror', (err) => errors.push(err.message));
  p.setDefaultTimeout(15000);
  await p.goto('/references');
  await p.getByText(/Upcoming Interviews/).first().waitFor();
  const csrf = (await (await api.get('/api/v1/auth/csrf')).json()).csrf_token;
  const res = await api.post('/api/v1/auth/login', {
    headers: { 'X-CSRF-Token': csrf },
    data: {
      email: 'worker@example.com',
      password: fs.readFileSync(base + 'local.secret', 'utf8').slice(0, 16) + 'A1!',
    },
  });
  assert(res.ok());
  const visit = async (url) => {
    await p.goto(url);
    await p.waitForTimeout(650);
  };
  const exact = (s) => p.getByText(s, { exact: true }).first();
  const click = async (s) => exact(s).click();
  const check = async (name) => {
    await p.waitForTimeout(500);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, name);
    assert(!errors.length, errors[0]);
    console.log(name, 'PASS');
  };
  const shot = async (name, loc) => {
    await loc.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await p.waitForTimeout(400);
    await p.screenshot({ path: base + name + '.png', animations: 'disabled' });
  };
  const post = async (path, data) => {
    const token = (await ctx.cookies()).find(c => c.name === 'dravya_csrf');
    const response = await api.post('/api/v1' + path, { headers: { 'X-CSRF-Token': token.value },data });
    assert(response.ok(), path + ' ' + response.status());
    return response.json();
  };
  const get = async (path) => {
    const response = await api.get('/api/v1' + path);
    assert(response.ok(), path + ' ' + response.status());
    return response.json();
  };
  const manual = await post('/cases',{ title:'Unseen control', dofe_lot_no:config.lot });
  const manualPath = '/cases/' + manual.id + '/lot-review';
  assert.equal((await get(manualPath)).status, 'unknown');
  fs.writeFileSync(base + 'insert',config.token);
  await p.waitForTimeout(600);
  assert((await get(manualPath)).unchecked);
  console.log('Unseen to committed listing PASS');
  await visit('/cases/create');
  if (await exact('EN').count()) await click('EN');
  await p.locator('form input').first().fill('Academic sample');
  await p.locator('form button[type=submit]').first().click();
  await p.waitForURL('**/documents');
  const target = new URL(p.url()).pathname.replace('/documents', '');
  const upload = async (kind, file) => {
    await p.locator('select').first().selectOption(kind);
    await p
      .locator('input[type=file]')
      .first()
      .setInputFiles(base + file);
    await click('Upload & Process');
  };
  await upload('offer_letter', 'offer.pdf');
  await p
    .getByText(/Identity checks are pending/)
    .first()
    .waitFor();
  await check('New listing before enrichment');
  assert(!(await get(target + '/lot-review')).linked);
  const second = await post('/cases',{title:'Independent contract'});
  await visit('/cases/'+second.id+'/documents');
  await upload('contract','contract.pdf');
  await p.getByText(/Identity checks are pending/).first().waitFor();
  await visit(target + '/documents');
  await p.getByText(/Identity checks are pending/).first().waitFor();
  fs.writeFileSync(base + 'ready', config.token);
  await exact('Confirm DOFE Reference').waitFor({ timeout: 38000 });
  const initial = await get(target + '/lot-review');
  assert(initial.suggested && !initial.linked);
  assert.equal((await get('/cases/'+second.id+'/lot-review')).suggested, initial.suggested);
  await shot('automatic-role', exact('Confirm DOFE Reference'));
  await click('Confirm DOFE Reference');
  await exact('View comparison').waitFor();
  await click('Add the contract for comparison');
  assert.equal(await p.locator('select').first().inputValue(), 'contract');
  await upload('contract', 'contract.pdf');
  await exact('contract.pdf').waitFor();
  await p.waitForFunction(() => !document.body.innerText.match(/Processing|queued|Extracting document/i));
  await visit(target + '/comparison');
  await p
    .getByText(/200 monthly lower/)
    .first()
    .waitFor();
  await check('Three sources');
  const findings = await get(target + '/findings');
  assert.equal(findings.length,2);
  const conv = await post('/ai/conversations', {mode:'case', case_id:Number(target.split('/').pop())});
  const answer = (await post('/ai/conversations/'+conv.id+'/messages',{content:'How much is the salary difference?'})).assistant_message;
  assert(answer.origin==='local' && answer.content.includes('200 monthly lower'));
  const report = await api.get('/api/v1'+target+'/report/pdf');
  assert(report.ok() && (await report.body()).subarray(0,4).toString()==='%PDF');
  await check('Reopened findings, local AI and private report');
  await p.setViewportSize({ width: 360, height: 800 });
  await visit(target + '/documents');
  await click('Search Again');
  await exact('View comparison').waitFor();
  await check('Mobile retry');
  await visit(target + '/extraction');
  await click('Edit');
  await click('Save');
  await check('Review');
  await visit(target + '/payments');
  const amount = p.locator('input[type=number]').first();
  await amount.fill('35');
  await p.locator('form select').first().selectOption('AED');
  await p.locator('form select').nth(1).selectOption('medical_examination');
  await click('Add Payment');
  const receipt = p.locator('input[type=file]').first();
  await receipt.setInputFiles(base + 'offer.pdf');
  await exact('Replace receipt').waitFor();
  await exact('Ask for an itemised written fee explanation.').waitFor();
  await click('Edit');
  await amount.fill('35.10');
  await click('Save changes');
  await exact('35.10 AED').waitFor();
  await visit(target + '/findings');
  await exact('Ask for an itemised written fee explanation.').waitFor();
  await visit(target + '/payments');
  await exact('35.10 AED').waitFor();
  await check('Corrected medical receipt on payments and findings');
  await click('नेपाली');
  await p.waitForTimeout(600);
  for (const tab of ['documents', 'extraction', 'comparison', 'findings', 'payments', 'report']) {
    await visit(target + '/' + tab);
    if (tab === 'payments') {
      await click('सुधार इतिहास');
      await p.getByText(/रकम · 35.00 → 35.10/).first().waitFor();
    }
    await check('Nepali ' + tab);
    if (tab === 'comparison') await shot('mobile-evidence', p.getByText('तलब', { exact: true }).last());
  }
  const [download] = await Promise.all([
    p.waitForEvent('download'),
    p.locator('a[href*="/report/pdf"]').click(),
  ]);
  await download.saveAs(base + 'ne.pdf');
  assert(fs.statSync(base + 'ne.pdf').size > 3000);
  await click('EN');
  await p.waitForTimeout(500);
  await visit('/references');
  await p.getByText(/Upcoming Interviews/).first().waitFor();
  await check('Public search without an upload');
  await p.setViewportSize({ width: 360, height: 800 });
  await visit('/cases/create');
  await p.locator('form input').first().fill('Mobile contract case');
  await p.locator('form button[type=submit]').first().click();
  await p.waitForURL('**/documents');
  await upload('contract','contract.pdf');
  await exact('Confirm DOFE Reference').waitFor();
  await click('Add the offer letter for comparison');
  assert.equal(await p.locator('select').first().inputValue(), 'offer_letter');
  await check('360px contract only and second upload type');
  await click('नेपाली');
  await p.waitForTimeout(600);
  await visit(new URL(p.url()).pathname.replace('/documents',''));
  await exact('केसको विवरण').waitFor();
  await check('Nepali overview');
  await visit('/cases/create');
  await p.locator('form input').first().fill('Long-case-'.repeat(9));
  await p.locator('input[placeholder*="२४५८९१"]').fill(config.lot);
  await p.locator('form button[type=submit]').first().click();
  await p.waitForURL('**/documents');
  await p.getByText(/Painter/).first().waitFor();
  await check('Private lot only');
  await click('EN');
  console.log('Download PASS', browser.version());
} finally {
  await browser.close();
  await server.close();
}
