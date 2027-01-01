const { chromium } = require('playwright'),
  fs = require('node:fs'),
  assert = require('node:assert/strict');
(async () => {
  const { server } = await import('./preview.mjs');
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const ctx = await b.newContext({
      baseURL: 'http://127.0.0.1:5194',
      viewport: { width: 1366, height: 950 },
    });
    const p = await ctx.newPage(),
      dir = __dirname,
      base = process.env.LOCALAPPDATA + '/DravyaReview/20270101-single';
    const cases = fs.existsSync(base + '/cases.json')
      ? JSON.parse(fs.readFileSync(base + '/cases.json', 'utf8'))
      : {};
    const errors = [],
      screens = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => {
      if (m.type() === 'error' && !m.text().includes('Failed to load resource'))
        errors.push(m.text().slice(0, 150));
    });
    p.setDefaultTimeout(8000);
    let req = ctx.request;
    let csrf = (await (await req.get('/api/v1/auth/csrf')).json()).csrf_token;
    let response = await req.post('/api/v1/auth/login', {
      headers: { 'X-CSRF-Token': csrf },
      data: {
        email: 'owner@example.com',
        password: fs.readFileSync(base + '/review.secret', 'utf8').slice(0, 16) + 'A1!',
      },
    });
    assert(response.ok(), 'fixture login ' + response.status());
    const shot = async (n, fullPage = false) => {
      await p.waitForTimeout(350);
      await p.screenshot({ path: dir + '/' + n + '.png', animations: 'disabled', fullPage });
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, n);
      screens.push(n);
    };
    const visit = async (path) => {
      await p.goto(path);
      await p.waitForTimeout(850);
    };
    const body = async () => p.locator('body').innerText();
    const create = async (title) => {
      let q = await req.post('/api/v1/cases', {
        headers: { 'X-CSRF-Token': (await ctx.cookies()).find((c) => c.name === 'dravya_csrf').value },
        data: { title },
      });
      assert(q.ok());
      return '/cases/' + (await q.json()).id;
    };
    const upload = async (title, file, kind) => {
      const path = await create(title);
      await visit(path + '/documents');
      await p.locator('select').first().selectOption(kind);
      await p
        .locator('input[type=file]')
        .first()
        .setInputFiles(dir + '/' + file);
      await p.getByText('Upload & Process').click();
      return path;
    };
    const path = await upload('Offer review', '01_Offer_With_Lot.pdf', 'offer_letter');
    const confirm = p.getByText('Confirm DOFE Reference', { exact: true });
    await confirm.waitFor();
    await p.reload();
    await confirm.waitFor();
    await confirm.scrollIntoViewIfNeeded();
    await confirm.evaluate((e) => e.closest('section').scrollIntoView({ block: 'center' }));
    await shot('offer-detection', true);
    assert(!(await (await req.get('/api/v1' + path + '/lot-review')).json()).linked);
    await confirm.click();
    await p.getByText('View comparison', { exact: true }).waitFor();
    await p.getByText('View comparison', { exact: true }).click();
    await p.waitForTimeout(950);
    assert((await body()).includes('Matches (6)'));
    await shot('salary-match', true);
    const unknown = await upload('Contract review', '06_Contract_Unknown_Lot.pdf', 'contract');
    await p.getByText(/We could not find this lot number/).waitFor();
    await p.getByText('Edit Lot Number').evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await shot('unknown-lot', true);
    await p.getByText('Edit Lot Number').click();
    await p.getByLabel('Lot number', { exact: true }).fill('987001');
    await p.getByText('Save correction').click();
    await confirm.waitFor();
    await p.getByText('Continue Without DOFE').click();
    await p.waitForURL('**/comparison');
    await p
      .getByText(/Your contract has been processed/)
      .first()
      .waitFor();
    await visit(unknown + '/references');
    const field = p.getByPlaceholder('DOFE Lot Number');
    await field.fill('987005');
    await p.getByText('Search DOFE Records').click();
    await p
      .getByText(/Stored listing found/)
      .first()
      .waitFor();
    assert.equal(await p.getByText('Select This Role for Comparison').count(), 0);
    await shot('incomplete-listing');
    await field.fill('987001');
    await p.getByText('Search DOFE Records').click();
    await p.getByText('Select This Role for Comparison').first().click();
    await p.getByText('Confirm Warehouse Helper').click();
    await p.waitForTimeout(850);
    assert.equal((await (await req.get('/api/v1' + unknown + '/lot-review')).json()).linked.lot_no, '987001');
    for (const [id, tab, name, expected] of [
      ['1', 'comparison', 'offer-only', 'Your offer letter'],
      ['2', 'comparison', 'contract-only', 'Your contract'],
      ['Multiple roles', 'documents', 'role-selection', 'Workshop Helper'],
      ['T19', 'comparison', 'salary-difference', '200 monthly higher'],
      ['Two documents', 'comparison', 'three-sources', '200 monthly lower'],
      ['T19', 'findings', 'findings', '200 monthly higher'],
      ['T19', 'report', 'report-web', 'Contract'],
    ]) {
      await visit(cases[id] + '/' + tab);
      assert((await body()).includes(expected), name);
      if (id === 'Multiple roles') {
        await p
          .getByText(/Workshop Helper ·/)
          .first()
          .evaluate((e) => e.closest('section').scrollIntoView({ block: 'center' }));
        await p
          .getByText(/Vehicle Painter ·/)
          .first()
          .click();
        assert(!(await body()).includes('Provisional comparison'));
      }
      await shot(name, true);
    }
    await p.setViewportSize({ width: 360, height: 800 });
    await visit(cases[1] + '/documents');
    const panel = async () =>
      await p
        .locator('section')
        .filter({ hasText: '#987001' })
        .last()
        .evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await panel();
    await shot('mobile-en', true);
    await p.getByText('नेपाली', { exact: true }).first().click();
    await p.waitForTimeout(700);
    await panel();
    assert((await body()).includes('पुष्टि गर्नुहोस्'));
    await shot('mobile-ne', true);
    await visit(cases['Two documents'] + '/comparison');
    await p
      .getByText('तलब', { exact: true })
      .last()
      .evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await shot('mobile-comparison', true);
    await p.getByText('EN', { exact: true }).first().click();
    await p.waitForTimeout(650);
    assert.deepEqual(errors, []);
    fs.writeFileSync(
      dir + '/browser.json',
      JSON.stringify(
        {
          browser: b.version(),
          desktop: '1366x950',
          mobile: '360x800',
          screens,
          overflow: 0,
          errors,
          checked: [
            'upload',
            'refresh before confirmation',
            'explicit confirmation',
            'salary match',
            'unknown lot',
            'correction',
            'continue without linking',
            'incomplete identity blocked',
            'manual role confirmation',
            'multiple roles',
            'findings',
            'report',
            'T37 EN and NE',
            'T38 mobile',
          ],
        },
        null,
        2,
      ),
    );
    console.log('Browser checks passed', screens.length);
    console.log('errors', errors.slice(0, 4));
  } finally {
    await b.close();
    await server.close();
  }
})().catch((e) => {
  console.error(e.stack.slice(0, 480));
  process.exit(1);
});
