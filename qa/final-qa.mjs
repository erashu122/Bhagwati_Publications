import assert from 'node:assert/strict';
import { fork, spawn } from 'node:child_process';
import { createHmac, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const fixtureSecret = 'qa-webhook-fixture-only';

if (process.env.BHAGWATI_QA_CHILD === '1') {
  const originalFetch = globalThis.fetch;
  const links = new Map();
  const payments = new Map();
  process.on('message', ({ token, id, changes, payment }) => {
    if (id) Object.assign(links.get(id), changes);
    if (payment) payments.set(payment.id, payment);
    process.send({ token });
  });
  globalThis.fetch = async (input, init) => {
    const url = new URL(input);
    if (url.hostname === 'api.resend.com') {
      const mail = JSON.parse(init.body);
      const recoveryCode = /[a-f0-9]{64}/u.exec(mail.text)?.[0];
      if (mail.subject.includes('admin recovery') && recoveryCode) process.send({ recoveryCode });
      return Response.json({ id: 'qa-fixture-email' }, { status: 200 });
    }
    assert.equal(url.hostname, 'api.razorpay.com', 'Fixture server disallows unexpected outbound requests');
    if (url.pathname === '/v1/payment_links') {
      if (init.method === 'GET') return Response.json({
        payment_links: [...links.values()].filter(link => link.reference_id === url.searchParams.get('reference_id')),
      });
      const { amount, reference_id } = JSON.parse(init.body);
      const id = 'plink_QA' + (links.size + 1);
      const link = { id, reference_id, amount, amount_paid: 0, currency: 'INR', status: 'created', short_url: 'https://rzp.io/qa' };
      links.set(id, link);
      return Response.json(link);
    }
    if (url.pathname === '/v1/payments/pay_QA' && payments.has('pay_QA')) return Response.json(payments.get('pay_QA'));
    const link = links.get(url.pathname.split('/')[3]);
    if (link) {
      if (url.pathname.endsWith('/cancel')) link.status = 'cancelled';
      return Response.json(link);
    }
    return new Response(null, { status: 404 });
  };
  await import('../backend/dist/backend/src/server.js');
  process.on('disconnect', () => {
    globalThis.fetch = originalFetch;
    process.emit('SIGINT');
  });
} else {
  await main();
}

async function freePort() {
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  await new Promise(resolveClose => server.close(resolveClose));
  return port;
}

async function waitFor(callback, timeout = 14000) {
  const deadline = Date.now() + timeout;
  let lastError;
  do {
    try {
      const value = await callback();
      if (value) return value;
    } catch (error) {
      lastError = error;
    }
    await delay(120);
  } while (Date.now() < deadline);
  throw Error('Timed out' + (lastError ? ' (' + (lastError.cause?.code ?? lastError.message) + ')' : ''));
}

async function main() {
  const results = [];
  async function check(module, test, expected, severity, file, fix, fn) {
    try {
      results.push({ module, test, expected, actual: await fn() || expected, status: 'PASS', severity: 'None', file, fix: 'None' });
    } catch (error) {
      results.push({ module, test, expected, actual: error.message, status: 'FAIL', severity, file, fix });
    }
    console.log(results.at(-1).status + ' ' + module + ' / ' + test);
  }
  function pending(module, test, expected, actual, severity, file, fix, status = 'NOT TESTED') {
    results.push({ module, test, expected, actual, status, severity, file, fix });
  }
  const temp = await mkdtemp(resolve(tmpdir(), 'bp-final-qa-'));
  const port = await freePort();
  const base = 'http://127.0.0.1:' + port;
  const backend = fileURLToPath(new URL('../backend/', import.meta.url));
  const env = {
    ...process.env, NODE_OPTIONS: '', HOST: '127.0.0.1', PORT: String(port), VERCEL: '',
    DATABASE_URL: '', STORE_DATABASE_DIR: resolve(temp, 'db'), SECURE_COOKIES: '',
    CHECKOUT_SHIPPING_INR: '20', RAZORPAY_KEY_ID: 'rzp_test_fixture', RAZORPAY_KEY_SECRET: 'local-fixture',
    RAZORPAY_WEBHOOK_SECRET: fixtureSecret, RESEND_API_KEY: 'local-fixture', CONTACT_EMAIL: 'inbox@example.test',
    ADMIN_RECOVERY_EMAIL: 'owner@example.test',
  };
  const password = 'Fixture-Password1!';
  const credentials = label => ({ fullName: 'QA Fixture', email: label + '@example.test', password });
  const fixtureImage = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jY3kAAAAASUVORK5CYII=', 'base64');
  const fixturePdf = Buffer.from('%PDF-1.4\n% QA fixture payload\n%%EOF\n');
  const address = { fullName: 'QA Fixture', phone: '9876543210', street: 'Fixture Road', city: 'Delhi', state: 'Delhi', pin: '110001' };
  let app;
  let appDone;
  let recoveryCode;
  async function request(path, status, { cookie, body, method, headers } = {}) {
    const raw = Buffer.isBuffer(body);
    const response = await fetch(base + path, {
      method: method ?? (body ? 'POST' : 'GET'),
      headers: { ...(cookie && { Cookie: cookie }), ...(body && { 'X-Store-Request': '1', 'Content-Type': 'application/json' }), ...headers },
      body: raw ? body : body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(8000),
    });
    const data = response.headers.get('content-type')?.includes('application/json') ? await response.json() : await response.text();
    assert.equal(response.status, status, (method ?? (body ? 'POST' : 'GET')) + ' ' + path + ' returned ' + response.status + (data?.error ? ' | ' + data.error : ''));
    const setCookie = response.headers.get('set-cookie');
    return { data, setCookie, cookie: setCookie?.split(';')[0], headers: response.headers };
  }
  const get = (path, status = 200, cookie) => request('/api' + path, status, { cookie });
  const mutate = (path, status, cookie, body, method = 'POST') => request('/api' + path, status, { cookie, body, method });
  const patch = (path, status, cookie, body) => mutate(path, status, cookie, body, 'PATCH');
  const upload = (path, status, cookie, body, type) => request('/api' + path, status, { cookie, method: 'PATCH', body, headers: { 'Content-Type': type } });
  const short = (test, expected, fn) => check('Store API', test, expected, 'Medium', 'backend/src/server.ts and router for endpoint', 'Correct endpoint behavior and preserve the contract.', fn);
  const commerce = (test, expected, fn) => check('Commerce', test, expected, 'High', 'backend/src/server.ts, backend/src/payments.ts, shared/store.ts', 'Reconcile the payment, order and inventory states atomically.', fn);
  async function control(data) {
    const token = randomUUID();
    const confirmed = new Promise(resolveMessage => {
      function match(message) {
        if (message.token !== token) return;
        app.off('message', match);
        resolveMessage();
      }
      app.on('message', match);
    });
    app.send({ ...data, token });
    await Promise.race([confirmed, delay(4000, null, { ref: false }).then(() => { throw Error('Provider fixture did not acknowledge change'); })]);
  }
  async function startApp() {
    app = fork(fileURLToPath(import.meta.url), { cwd: backend, env: { ...env, BHAGWATI_QA_CHILD: '1' }, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
    app.stderr.pipe(process.stderr);
    app.on('message', message => { if (message.recoveryCode) recoveryCode = message.recoveryCode; });
    appDone = once(app, 'exit');
    await waitFor(async () => (await fetch(base + '/api/catalog', { signal: AbortSignal.timeout(1200) })).ok);
  }
  async function stopApp() {
    if (app?.connected) app.disconnect();
    if (appDone) {
      await Promise.race([appDone, delay(5000, null, { ref: false })]);
      if (app.exitCode === null && app.signalCode === null) app.kill();
      await appDone;
    }
  }
  const webhook = (payload, status = 200, signed = true) => {
    const raw = Buffer.from(JSON.stringify(payload));
    const headers = signed ? { 'X-Razorpay-Signature': createHmac('sha256', fixtureSecret).update(raw).digest('hex') } : {};
    return request('/api/payments/razorpay/webhook', status, { method: 'POST', body: raw, headers });
  };
  try {
    const setup = spawn(process.execPath, ['src/operator.ts', '--bootstrap-admin'], { cwd: backend, env, stdio: ['pipe', 'ignore', 'pipe'] });
    setup.stdin.end(password + '\n');
    assert.equal((await once(setup, 'close'))[0], 0, 'Isolated database bootstrap failed');
    await startApp();
    const catalog = async () => (await get('/catalog')).data;
    const initial = await catalog();
    const book = initial.books.find(item => item.format === 'Paperback' && item.price !== null);
    const ebook = initial.books.find(item => item.format === 'eBook' && item.price !== null);
    for (const page of ['/', '/books', '/books/' + book.id, '/author', '/about', '/contact', '/cart', '/checkout', '/login', '/register', '/forgot-password', '/account', '/notifications', '/publisher', '/admin', '/policies/shipping', '/policies/returns', '/policies/privacy', '/robots.txt', '/sitemap.xml']) {
      await check('Routes', 'GET ' + page, 'HTTP 200', 'Medium', 'backend/src/server.ts, frontend/src/App.tsx', 'Correct route or static asset mapping.', async () => { await request(page, 200); });
    }
    await check('SEO', 'Unknown book route in the local production build', 'HTTP 404 with app shell', 'Medium', 'backend/src/server.ts, vercel.json', 'Preserve the client error page and return HTTP 404.', async () => {
      const result = await request('/books/qa-no-such-product', 404);
      assert.match(result.data, /id="root"/);
    });
    await short('Catalog, portrait, cover and unknown API', 'Seed data exists, portrait serves an image and unknown resources return 404', async () => {
      assert.ok(initial.books.length >= 8);
      assert.match((await get('/catalog/author-photo')).headers.get('content-type'), /^image\//);
      await get('/catalog/covers/qa-missing-cover', 404);
      await get('/qa-unknown-api', 404);
    });
    let buyer, other, admin;
    await check('Authentication', 'Registration, login, logout and cookie', 'Validation, 409 duplicate, 401 wrong password and cleared session', 'High', 'backend/src/server.ts, backend/src/security.ts', 'Fix account validation or session handling.', async () => {
      await mutate('/register', 400, null, { ...credentials('invalid'), password: 'short' });
      const registered = await mutate('/register', 201, null, credentials('buyer'));
      assert.match(registered.setCookie, /HttpOnly.*SameSite=Lax/i);
      buyer = registered.cookie;
      other = (await mutate('/register', 201, null, credentials('other'))).cookie;
      await mutate('/register', 409, null, credentials('buyer'));
      await mutate('/login', 401, null, { ...credentials('buyer'), password: 'Wrong1!' });
      const login = await mutate('/login', 200, null, credentials('buyer'));
      assert.ok((await get('/session', 200, login.cookie)).data.customer);
      await mutate('/logout', 200, login.cookie, {});
      assert.equal((await get('/session', 200, login.cookie)).data.customer, null);
      admin = (await mutate('/login', 200, null, { email: 'admin', password })).cookie;
    });
    await check('Security', 'Every admin GET rejects unauthenticated users and customers', '401 without a session, 403 with customer session, 200 with operator', 'High', 'backend/src/server.ts and admin routers', 'Require operator authorization server-side.', async () => {
      for (const path of ['/publisher', '/publisher/overview', '/publisher/catalog', '/publisher/coupons', '/publisher/ebooks', '/publisher/reviews', '/publisher/author-gallery', '/publisher/book-channels', '/publisher/enquiry-settings']) {
        await get(path, 401);
        await get(path, 403, buyer);
        await get(path, 200, admin);
      }
    });
    await check('Security', 'Mutation header and private account access', 'Invalid mutation header returns 403, signed-out private endpoints return 401', 'High', 'backend/src/server.ts', 'Require session and same-origin mutation protection.', async () => {
      for (const path of ['/orders', '/wishlist', '/library', '/coupons']) await get(path, 401);
      await request('/api/profile', 403, { method: 'PATCH', cookie: buyer, body: { fullName: 'QA' }, headers: { 'X-Store-Request': '0' } });
      await request('/api/profile', 403, { method: 'PATCH', cookie: buyer, body: { fullName: 'QA' }, headers: { 'Sec-Fetch-Site': 'cross-site' } });
    });
    await short('Profile, address and UPI preferences', 'Valid changes persist, invalid address and UPI values are rejected', async () => {
      await patch('/profile', 200, buyer, { fullName: 'Updated Fixture', phone: address.phone });
      await patch('/address', 400, buyer, { address: { ...address, pin: '000000' } });
      await patch('/address', 200, buyer, { address });
      await patch('/payment-details', 400, buyer, { upiId: 'invalid' });
      await patch('/payment-details', 200, buyer, { upiId: 'fixture@example' });
      const { customer } = (await get('/session', 200, buyer)).data;
      assert.equal(customer.address.pin, address.pin);
      assert.equal(customer.upiId, 'fixture@example');
      await patch('/address', 200, buyer, { address: null });
      await patch('/payment-details', 200, buyer, { upiId: null });
    });
    await short('Wishlist add, list, remove and account isolation', 'Wishlist change applies only to the active account', async () => {
      await patch('/wishlist/' + book.id, 200, buyer, { saved: true });
      assert.equal((await get('/wishlist', 200, buyer)).data.bookIds.includes(book.id), true);
      assert.equal((await get('/wishlist', 200, other)).data.bookIds.includes(book.id), false);
      await patch('/wishlist/' + book.id, 200, buyer, { saved: false });
    });

    let print;
    let bundle;
    const catalogAdmin = () => get('/publisher/catalog', 200, admin).then(result => result.data);
    const publicBook = id => catalog().then(data => data.books.find(item => item.id === id));
    await short('Category create, edit, duplicate, referential integrity and delete', 'Duplicate and used category rejected, empty category deletes', async () => {
      const fields = { name: 'Local Fixture Category', description: 'QA test' };
      const category = (await mutate('/publisher/catalog/categories', 201, admin, fields)).data;
      await mutate('/publisher/catalog/categories', 409, admin, fields);
      await patch('/publisher/catalog/categories/' + category.id, 200, admin, { ...fields, name: 'QA Edited Category', revision: 1 });
      await mutate('/publisher/catalog/categories/' + category.id, 200, admin, { revision: 2 }, 'DELETE');
      const used = initial.categories.find(entry => entry.id === book.categoryId);
      await mutate('/publisher/catalog/categories/' + used.id, 409, admin, { revision: used.revision }, 'DELETE');
    });
    await short('Book draft, validated image, edit and publication', 'Draft and its image are private; published record has saved price; stale revision rejected', async () => {
      const fields = { title: 'QA Print Fixture', author: 'QA Author', categoryId: book.categoryId, price: 100, stock: 4,
        format: 'Paperback', language: 'English', description: 'Fixture', coverTitle: '', coverSubtitle: '',
        artwork: 'orbit', palette: 'green', featured: false, published: false };
      await mutate('/publisher/catalog/books', 403, buyer, fields);
      await mutate('/publisher/catalog/books', 400, admin, { ...fields, cover: { type: 'image/png', data: 'AAAA' } });
      const id = (await mutate('/publisher/catalog/books', 201, admin, { ...fields, cover: { type: 'image/png', data: fixtureImage.toString('base64') } })).data.id;
      assert.equal(await publicBook(id), undefined);
      await get('/catalog/covers/' + id, 401);
      await get('/catalog/covers/' + id, 403, buyer);
      await get('/catalog/covers/' + id, 200, admin);
      await patch('/publisher/catalog/books/' + id, 200, admin, { ...fields, revision: 1, price: 120 });
      await patch('/publisher/catalog/books/' + id, 409, admin, { ...fields, revision: 1 });
      await patch('/publisher/catalog/books/' + id + '/visibility', 200, admin, { published: true, revision: 2 });
      print = await publicBook(id);
      assert.equal(print.price, 120);
      await get('/catalog/covers/' + id);
    });
    await short('Bundle create and edit', 'Bundle composition is stored and unavailable until digital component has a PDF', async () => {
      const fields = { title: 'QA Mixed Bundle', description: 'Fixture', categoryId: book.categoryId, price: 500, bookIds: [print.id, ebook.id], published: true };
      await mutate('/publisher/catalog/bundles', 400, admin, { ...fields, bookIds: [book.id] });
      const id = (await mutate('/publisher/catalog/bundles', 201, admin, fields)).data.id;
      await patch('/publisher/catalog/bundles/' + id, 200, admin, { ...fields, price: 480, revision: 1 });
      bundle = await publicBook(id);
      assert.equal(bundle.bundle.length, 2);
      assert.equal(bundle.digitalFileMissing, true);
    });
    await short('Content and author profile CRUD', 'Admin updates are visible in the public catalog', async () => {
      const { revision, content } = await catalogAdmin();
      await patch('/publisher/catalog/content', 200, admin, { revision, content: { ...content, heroTitle: 'QA Storefront' } });
      await patch('/publisher/catalog/author', 200, admin, { revision: revision + 1, authorName: 'QA Author Profile', authorBio: 'QA biography' });
      const data = await catalog();
      assert.equal(data.content.heroTitle, 'QA Storefront');
      assert.equal(data.content.authorName, 'QA Author Profile');
    });
    await short('Sale dates and external-only book links', 'Operator can configure the homepage and only valid dates and HTTPS book URLs are stored', async () => {
      const { revision, content } = await catalogAdmin();
      const starts = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
      const ends = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
      const externalBooks = 'QA External Title | QA Publisher | https://publisher.example.test/books/qa-title';
      const next = { ...content, saleTitle: 'QA Upcoming Sale', saleStarts: starts, saleEnds: ends, saleDetails: 'Fixture sale', externalBooks };
      await patch('/publisher/catalog/content', 403, buyer, { revision, content: next });
      await patch('/publisher/catalog/content', 400, admin, { revision, content: { ...next, saleStarts: '2027-02-30' } });
      await patch('/publisher/catalog/content', 400, admin, { revision, content: { ...next, saleEnds: '2000-01-01' } });
      await patch('/publisher/catalog/content', 400, admin, { revision, content: { ...next, externalBooks: 'Title | Publisher | javascript:alert(1)' } });
      await patch('/publisher/catalog/content', 200, admin, { revision, content: next });
      const legacy = { ...content };
      for (const key of ['saleTitle', 'saleStarts', 'saleEnds', 'saleDetails', 'externalBooks']) delete legacy[key];
      await patch('/publisher/catalog/content', 200, admin, { revision: revision + 1, content: legacy });
      const data = await catalog();
      assert.equal(data.content.saleStarts, starts);
      assert.equal(data.content.externalBooks, externalBooks);
      assert.ok(!data.books.some(book => book.title === 'QA External Title'));
    });
    await short('Gallery validation, upload, draft access, publication and delete', 'Draft is private, published image is public, delete removes it', async () => {
      const form = { title: 'QA Launch', caption: '', revealedBy: '', kind: 'launch', eventDate: '', published: false };
      const id = (await mutate('/publisher/author-gallery', 200, admin, form)).data.id;
      await upload('/publisher/author-gallery/' + id + '/image', 400, admin, Buffer.from('bad image'), 'image/png');
      await upload('/publisher/author-gallery/' + id + '/image', 200, admin, fixtureImage, 'image/png');
      await get('/author-gallery/' + id + '/image', 401);
      await mutate('/publisher/author-gallery', 200, admin, { ...form, id, revision: 2, published: true });
      assert.ok((await get('/author-gallery')).data.entries.some(item => item.id === id));
      await get('/author-gallery/' + id + '/image');
      await mutate('/publisher/author-gallery/' + id, 200, admin, {}, 'DELETE');
      await get('/author-gallery/' + id + '/image', 404);
    });
    await short('Book sales links', 'Reject HTTP and return validated HTTPS public records', async () => {
      const fields = { publisher: 'QA', publisherUrl: 'https://example.test/', amazonUrl: '' };
      await patch('/publisher/book-channels/' + book.id, 400, admin, { ...fields, publisherUrl: 'http://example.test/' });
      await patch('/publisher/book-channels/' + book.id, 200, admin, fields);
      assert.ok((await get('/book-channels')).data.channels.some(item => item.bookId === book.id));
    });
    await short('Contact, bulk validation, notification read and email routing', 'Valid enquiry persists and fixtures acknowledge email; unread count clears', async () => {
      const enquiry = { fullName: 'QA Requester', email: 'contact@example.test', message: 'Fixture enquiry' };
      await mutate('/enquiries', 400, null, { ...enquiry, bulkDetails: { quantity: 0, city: 'Delhi' } });
      await patch('/publisher/enquiry-settings', 200, admin, { recipient: 'new-inbox@example.test' });
      await mutate('/enquiries', 201, null, { ...enquiry, bulkDetails: { quantity: 25, city: 'Delhi', neededBy: '' } });
      const item = (await get('/publisher', 200, admin)).data.enquiries[0];
      assert.equal(item.emailStatus, 'accepted');
      assert.equal(item.bulkDetails.quantity, 25);
      await mutate('/publisher/enquiries/' + item.id + '/email', 409, admin, {});
      await patch('/publisher/enquiries/' + item.id + '/read', 200, admin, {});
      const { unreadEnquiries } = (await get('/publisher/overview', 200, admin)).data;
      assert.equal(unreadEnquiries, 0);
      const id = 'announcement:' + randomUUID();
      await mutate('/publisher/notifications', 201, admin, { id, title: 'QA Notice', message: 'Fixture' });
      await mutate('/notifications/read', 200, buyer, { ids: [id] });
      const { notifications } = (await get('/notifications', 200, buyer)).data;
      assert.equal(notifications.find(item => item.id === id).read, true);
    });

    const quote = item => item.format === 'Bundle'
      ? [item.price, item.format, item.revision, item.bundle.map(member => member.id + '/' + member.format).join(',')].join(':')
      : [item.price, item.format].join(':');
    const place = (item, fields = {}) => ({
      requestKey: randomUUID(), cart: { [item.id]: 1 }, quote: { [item.id]: quote(item) },
      address: item.format === 'eBook' ? null : address, paymentMethod: 'cod', total: item.price + (item.format === 'eBook' ? 0 : 20),
      ...fields,
    });
    const checkout = (input, status = 201, cookie = buyer) => mutate('/orders', status, cookie, input).then(result => result.data.order);
    const status = (id, state, expected = 200) => patch('/publisher/orders/' + id, expected, admin, { status: state });
    const invoice = (id, expected = 200, cookie = buyer) => get('/orders/' + id + '/invoice', expected, cookie);
    const current = id => get('/orders', 200, buyer).then(result => result.data.orders.find(order => order.id === id));
    const stock = () => publicBook(print.id).then(item => item.stock);
    await commerce('Missing PDF blocks standalone and bundle checkout', 'HTTP 409 and no purchase for both before upload', async () => {
      assert.equal((await publicBook(ebook.id)).digitalFileMissing, true);
      const ordersBefore = (await get('/orders', 200, buyer)).data.orders.length;
      await checkout(place(ebook, { paymentMethod: 'online' }), 409);
      await checkout(place(bundle, { paymentMethod: 'online' }), 409);
      assert.equal((await get('/orders', 200, buyer)).data.orders.length, ordersBefore);
    });
    await commerce('Upload PDF and restore purchase availability', 'Invalid PDF rejected; valid fixture clears digital availability flag', async () => {
      await upload('/publisher/ebooks/' + ebook.id, 403, buyer, fixturePdf, 'application/pdf');
      await upload('/publisher/ebooks/' + ebook.id, 400, admin, Buffer.from('invalid'), 'application/pdf');
      await upload('/publisher/ebooks/' + ebook.id, 200, admin, fixturePdf, 'application/pdf');
      assert.equal((await publicBook(ebook.id)).digitalFileMissing, false);
      assert.equal((await publicBook(bundle.id)).digitalFileMissing, false);
      await get('/library/' + ebook.id + '/download', 404, buyer);
      await checkout(place(ebook), 400);
    });
    await commerce('Server-side COD totals, coupons, idempotency and ownership', 'Wrong total/coupon rejected, 10% discount + Rs 20 shipping, one order and one stock movement', async () => {
      await mutate('/publisher/coupons', 200, admin, { code: 'QA10', active: true, percent: 10 });
      assert.ok((await get('/coupons', 200, buyer)).data.coupons.some(coupon => coupon.code === 'QA10'));
      const input = place(print, { coupon: { code: 'QA10', percent: 10 }, total: 128, saveAddress: true });
      await checkout({ ...input, total: 1 }, 409);
      await checkout({ ...input, coupon: { code: 'QA10', percent: 99 } }, 409);
      const before = await stock();
      const [a, b] = await Promise.all([checkout(input), checkout(input)]);
      assert.equal(a.id, b.id);
      assert.deepEqual([a.finalTotal, a.discount, a.shippingFee, a.status], [128, 12, 20, 'confirmed']);
      assert.equal(await stock(), before - 1);
      await invoice(a.id);
      await invoice(a.id, 404, other);
      await mutate('/orders/' + a.id + '/cancel-checkout', 404, other, {});
      await status(a.id, 'completed', 409);
      await status(a.id, 'cancelled');
      assert.equal(await stock(), before);
    });
    await commerce('COD shipment and collection', 'Confirmed → shipped → paid → completed; completion before collection rejected', async () => {
      const order = await checkout(place(print));
      await status(order.id, 'shipped');
      await status(order.id, 'completed', 409);
      await patch('/publisher/orders/' + order.id + '/payment', 200, admin, { total: 140, received: true });
      await status(order.id, 'completed');
      assert.equal((await current(order.id)).status, 'completed');
      await invoice(order.id);
      await status(order.id, 'cancelled', 409);
    });
    let onlineOrder;
    let payment;
    let paymentLink;
    let stockBeforePayment;
    await commerce('Payment capture, signature, amount and replay', 'Unsigned and wrong-amount events rejected; exact capture confirms once', async () => {
      stockBeforePayment = await stock();
      onlineOrder = await checkout(place(bundle, { paymentMethod: 'online' }));
      assert.equal(onlineOrder.status, 'awaiting_payment');
      assert.equal(await stock(), stockBeforePayment - 1);
      await invoice(onlineOrder.id, 404);
      await status(onlineOrder.id, 'shipped', 409);
      await mutate('/orders/' + onlineOrder.id + '/payment', 200, buyer, {});
      onlineOrder = await current(onlineOrder.id);
      const amount = onlineOrder.finalTotal * 100;
      payment = { id: 'pay_QA', amount, currency: 'INR', status: 'captured', amount_refunded: 0 };
      paymentLink = { id: onlineOrder.paymentLinkId, amount, currency: 'INR', amount_paid: amount, status: 'paid',
        reference_id: 'BP-' + onlineOrder.id.replaceAll('-', ''), payments: [{ payment_id: payment.id }] };
      await control({ id: paymentLink.id, changes: paymentLink, payment });
      const payload = { event: 'payment_link.paid', payload: { payment_link: { entity: paymentLink }, payment: { entity: payment } } };
      await webhook(payload, 401, false);
      await webhook({ ...payload, payload: { ...payload.payload, payment: { entity: { ...payment, amount: 1 } } } }, 409);
      await webhook(payload);
      const captured = await current(onlineOrder.id);
      assert.equal(captured.status, 'confirmed');
      assert.ok(captured.paidAt);
      await webhook(payload);
      assert.equal((await current(onlineOrder.id)).paidAt, captured.paidAt);
      await invoice(onlineOrder.id);
    });
    await commerce('Paid eBook download and review moderation', 'Only the buyer can download and review; draft review remains private until approved', async () => {
      const file = await get('/library/' + ebook.id + '/download', 200, buyer);
      assert.match(file.headers.get('content-disposition'), /attachment/);
      assert.equal(file.data, fixturePdf.toString());
      await get('/library/' + ebook.id + '/download', 404, other);
      const review = { rating: 5, comment: 'Fixture review' };
      await mutate('/books/' + ebook.id + '/reviews', 403, other, review);
      await mutate('/books/' + ebook.id + '/reviews', 200, buyer, review);
      assert.equal((await get('/books/' + ebook.id + '/reviews')).data.reviews.length, 0);
      const [saved] = (await get('/publisher/reviews', 200, admin)).data.reviews;
      await patch('/publisher/reviews/' + saved.id, 200, admin, { approved: true, ...review });
      assert.equal((await get('/books/' + ebook.id + '/reviews')).data.reviews.length, 1);
    });
    await commerce('Pre-fulfillment full refund and replay', 'Refund cancels order, restores tracked stock once and removes entitlement', async () => {
      await control({ payment: { ...payment, amount_refunded: payment.amount } });
      const event = { event: 'refund.processed', payload: { refund: { entity: { payment_id: payment.id } } } };
      await webhook(event);
      const refunded = await current(onlineOrder.id);
      assert.ok(refunded.refundedAt);
      assert.equal(refunded.status, 'cancelled');
      await webhook(event);
      assert.equal((await current(onlineOrder.id)).refundedAt, refunded.refundedAt);
      assert.equal(await stock(), stockBeforePayment);
      await get('/library/' + ebook.id + '/download', 404, buyer);
      assert.equal((await get('/books/' + ebook.id + '/reviews')).data.reviews.length, 0);
    });
    await commerce('Abandoned and expired payment links', 'Cancellation and signed expiration release tracked stock exactly once', async () => {
      const before = await stock();
      const a = await checkout(place(print, { paymentMethod: 'upi' }));
      await mutate('/orders/' + a.id + '/payment', 200, buyer, {});
      await mutate('/orders/' + a.id + '/cancel-checkout', 200, buyer, {});
      await mutate('/orders/' + a.id + '/cancel-checkout', 200, buyer, {});
      assert.equal(await stock(), before);
      const b = await checkout(place(print, { paymentMethod: 'online' }));
      await mutate('/orders/' + b.id + '/payment', 200, buyer, {});
      const pendingOrder = await current(b.id);
      const link = { id: pendingOrder.paymentLinkId, status: 'expired', amount_paid: 0, currency: 'INR',
        amount: pendingOrder.finalTotal * 100, reference_id: 'BP-' + b.id.replaceAll('-', '') };
      await webhook({ event: 'payment_link.expired', payload: { payment_link: { entity: link } } });
      assert.equal((await current(b.id)).status, 'cancelled');
      assert.equal(await stock(), before);
    });
    await commerce('Legacy manual order verification and payment-link close', 'Submitted order can confirm and open then close an unpaid link', async () => {
      const legacy = await checkout(place(print, { paymentMethod: null, total: undefined }));
      assert.equal(legacy.status, 'submitted');
      const before = await stock();
      await status(legacy.id, 'confirmed');
      assert.equal(await stock(), before - 1);
      await patch('/publisher/orders/' + legacy.id + '/payment', 200, admin, { total: 155, received: false });
      await mutate('/orders/' + legacy.id + '/payment', 200, buyer, {});
      await mutate('/publisher/orders/' + legacy.id + '/close-payment-link', 200, admin, {});
      assert.equal((await current(legacy.id)).paymentLinkId, null);
      await status(legacy.id, 'cancelled');
      assert.equal(await stock(), before);
    });
    await commerce('Last tracked copy with competing checkout accounts', 'One buyer receives 201, the other 409, with stock zero', async () => {
      const updated = (await catalogAdmin()).books.find(item => item.id === print.id);
      const fields = { ...updated, stock: 1, coverTitle: updated.coverTitle, coverSubtitle: updated.coverSubtitle || '' };
      await patch('/publisher/catalog/books/' + print.id, 200, admin, fields);
      const outcomes = await Promise.all([buyer, other].map(cookie => fetch(base + '/api/orders', {
        method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/json', 'X-Store-Request': '1' }, body: JSON.stringify(place(print)),
      })));
      await Promise.all(outcomes.map(response => response.text()));
      assert.deepEqual(outcomes.map(response => response.status).sort(), [201, 409]);
      assert.equal(await stock(), 0);
    });
    await check('Authentication', 'Admin reset validates, revokes the old session and refuses reuse', 'Fixture mail delivers code, code is single-use, old login and session fail, new password works', 'High', 'backend/src/admin-recovery.ts, backend/src/server.ts', 'Repair recovery validation and test a one-time code end to end.', async () => {
      await mutate('/admin/password-reset', 400, null, { code: 'invalid', password, confirmPassword: password });
      await mutate('/admin/recovery-email', 202, null, { email: 'owner@example.test' });
      const code = await waitFor(() => recoveryCode, 4000);
      const newPassword = 'New-Fixture-Password2!';
      const body = { code, password: newPassword, confirmPassword: newPassword };
      await mutate('/admin/password-reset', 200, null, body);
      await mutate('/admin/password-reset', 400, null, body);
      await get('/publisher/overview', 401, admin);
      await mutate('/login', 401, null, { email: 'admin', password });
      await mutate('/login', 200, null, { email: 'admin', password: newPassword });
    });

    await check('Security', 'Shared local sign-in rate limit', 'Excess authentication attempts return HTTP 429', 'High',
      'backend/src/server.ts', 'Rate-limit repeated authentication attempts.', async () => {
        await mutate('/login', 429, null, credentials('buyer'));
      });
    await stopApp();
    await startApp();
    await short('PGlite reopen after graceful server shutdown', 'Catalog and fixture records persist across restart', async () => {
      assert.ok((await catalog()).books.some(item => item.id === print.id));
      assert.ok((await get('/orders', 200, buyer)).data.orders.length > 0);
    });
    for (const [browser, executable] of [
      ['Chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe'],
      ['Edge', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'],
    ]) {
      await check('Browser', browser + ' storefront routes and widths', 'Sampled public pages hydrate, no horizontal scroll on Home or Books at 390, 768, 1024 or 1440 CSS px, no unexpected console or HTTP errors', 'Medium',
        'frontend/src/App.tsx, frontend/src/styles.css, frontend/src/pages', 'Fix the identified route, asset or layout.', () => browserQA({ executable, base, temp, browser, book }));
    }
  } catch (error) {
    pending('Harness', 'Run isolated server', 'Complete test execution', error.message, 'High', 'qa/final-qa.mjs', 'Resolve runner setup and rerun.', 'FAIL');
  } finally {
    await stopApp();
    await rm(temp, { recursive: true, force: true, maxRetries: 3 }).catch(() => {});
  }
  pending('Deployment', 'Real Razorpay sandbox checkout and refund', 'Razorpay test-mode browser, signed provider webhook, and refund end to end', 'Local simulated provider only. No Razorpay test credentials or public staging webhook supplied.', 'High', 'backend/src/payments.ts', 'Provide test keys and webhook secret in an isolated staging environment.');
  pending('Deployment', 'Production live financial operation', 'Approved staging coverage before production activation', 'No live payment, registration, or data writes were performed.', 'High', 'vercel.json, backend/src/payments.ts', 'Complete staged provider verification before enabling online checkout.');
  pending('Deployment', 'Server-rendered product metadata and production soft 404', 'Per-product metadata and HTTP 404 from deployed Vercel routing', 'The local built route now returns 404. Vercel still uses the static rewrite.', 'Medium', 'vercel.json, frontend/src/App.tsx', 'Validate a dedicated Vercel product route on staging and add initial product metadata.');
  pending('Database', 'PostgreSQL migration replay, backup and concurrency', 'Existing data retained, rollback rehearsed and locking verified', 'PGlite only. No isolated PostgreSQL connection or backup fixture supplied.', 'High', 'backend/src/database.ts, backend/src/import-data.ts', 'Run the same contracts and a rollback rehearsal on a staging PostgreSQL copy.');
  pending('Authentication', 'Customer email verification and password reset', 'Customers verify email ownership and can reset a lost password', 'Registration immediately creates a session. Recovery is admin-only.', 'High', 'backend/src/server.ts, frontend/src/pages/Account.tsx', 'Implement and verify customer verification and recovery.', 'FAIL');
  pending('Author', 'Author account, manuscript and royalty workflows', 'Author self-service if accepted by the business', 'Only admin-managed author profile and gallery exist.', 'Medium', 'frontend/src/pages/Author.tsx, backend/src/author-gallery.ts', 'Confirm manuscript intake and the publishing process before building the workflow.');
  pending('Access control', 'Granular staff roles, MFA and audit events', 'Staff capabilities scoped, admin actions attributable', 'Single operator flag. No granular staff-management or audit-log module.', 'High', 'backend/src/security.ts, backend/src/database.ts', 'Add named staff roles, operator MFA and activity history.', 'FAIL');
  pending('Email', 'Real Resend delivery', 'Recovery and enquiry emails received in a staging mailbox', 'Provider response simulated. Local one-time code lifecycle is tested separately.', 'High', 'backend/src/admin-recovery.ts, backend/src/enquiry-email.ts', 'Verify with a staging mailbox, then test expiry, replay and session invalidation.');
  pending('Coverage', 'Exhaustive button and form interaction, device/browser matrix and accessibility', 'All admin and customer states plus Firefox, Safari, actual mobile devices and keyboard/screen-reader coverage', 'Representative browser controls and API scenarios exercised. Full interactive coverage, third-party links and Firefox/Safari/device checks remain open.', 'Medium', 'frontend/src/pages, frontend/src/components, frontend/src/styles.css', 'Complete route and state matrix on supported devices and browsers.');
  pending('Commerce', 'Remaining transition branches and provider reconciliation', 'Legacy/manual orders, linked cancel/expiry reconciliation, shipped/completed refunds, partial refund and timeout/retry', 'Selected COD and simulated online transitions exercised. Broader combinations and permanent reconciliation remain unverified.', 'High', 'backend/src/payments.ts, shared/store.ts', 'Add fixtures for each state and verify the hosted provider.');
  pending('Security', 'Full security assessment and dependency review', 'Dependency, deployment, upload and permission review completed', 'Representative authorization and mutation boundaries tested. Full review outside these runtime checks remains open.', 'High', 'package-lock.json, backend/src/security.ts, vercel.json', 'Run the dependency audit and production security baseline before release.');
  const counts = Object.fromEntries(['PASS', 'FAIL', 'NOT TESTED'].map(status => [status, results.filter(result => result.status === status).length]));
  const report = [
    'BHAGWATI PUBLICATIONS — FINAL QA TEST CASES',
    'Local QA branch. PGlite disposable database. Razorpay and Resend are simulated.',
    JSON.stringify(counts),
    '',
    ...results.flatMap((row, index) => [
      String(index + 1).padStart(3, '0') + ' | ' + row.status + ' | ' + row.module,
      'Test case: ' + row.test, 'Expected: ' + row.expected, 'Actual: ' + row.actual,
      'Issue severity: ' + row.severity, 'Affected file: ' + row.file, 'Recommended fix: ' + row.fix, '',
    ]),
  ].join('\n');
  const output = process.argv[2];
  if (output) await writeFile(output, report, 'utf8');
  console.log(JSON.stringify(counts));
  if (results.some(row => row.status === 'FAIL')) process.exitCode = 1;
}

async function browserQA({ executable, base, temp, browser, book }) {
  const port = await freePort();
  const running = spawn(executable, ['--headless=new', '--disable-background-networking', '--no-first-run',
    '--remote-debugging-port=' + port, '--user-data-dir=' + resolve(temp, browser), 'about:blank'], { stdio: 'ignore', windowsHide: true });
  const done = once(running, 'close');
  let socket;
  try {
    const tab = await waitFor(async () => (await (await fetch('http://127.0.0.1:' + port + '/json/list', { signal: AbortSignal.timeout(900) })).json()).find(item => item.type === 'page'));
    socket = new WebSocket(tab.webSocketDebuggerUrl);
    await once(socket, 'open');
    let id = 0;
    const pending = new Map();
    const errors = [];
    socket.addEventListener('message', event => {
      const message = JSON.parse(event.data);
      const finish = pending.get(message.id);
      if (finish) {
        pending.delete(message.id);
        finish(message);
      }
      if (message.method === 'Runtime.exceptionThrown' || message.method === 'Log.entryAdded' && message.params.entry.level === 'error' && !/404/.test(message.params.entry.text)) {
        errors.push(message.method);
      }
      if (message.method === 'Network.responseReceived' && message.params.response.status >= 400) {
        const { url, status } = message.params.response;
        if (url.startsWith(base) && !url.endsWith('/books/qa-no-such-product')) errors.push(status + ' ' + new URL(url).pathname);
      }
    });
    async function call(method, params = {}) {
      const messageId = ++id;
      const result = await Promise.race([new Promise(resolveReply => {
        pending.set(messageId, resolveReply);
        socket.send(JSON.stringify({ id: messageId, method, params }));
      }), delay(4500, null, { ref: false })]);
      if (!result || result.error) throw Error(method + ' did not succeed');
      return result.result;
    }
    const evaluate = async expression => (await call('Runtime.evaluate', { expression, returnByValue: true })).result.value;
    async function go(path, condition) {
      await call('Page.navigate', { url: base + path });
      await waitFor(() => evaluate('location.pathname === ' + JSON.stringify(path.split('?')[0]) + ' && (' + condition + ')'));
    }
    await call('Runtime.enable');
    await call('Log.enable');
    await call('Network.enable');
    for (const width of [390, 768, 1024, 1440]) {
      await call('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width === 390 });
      await go('/', 'Boolean(document.querySelector(".hero h1"))');
      assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true, 'Home overflows at ' + width);
      if (width === 390) {
        await evaluate('document.querySelector(".menu-toggle").click()');
        assert.equal(await evaluate('document.querySelector(".menu-toggle").getAttribute("aria-expanded")'), 'true');
      }
      await go('/books', 'Boolean(document.querySelector(".catalog .book-card"))');
      assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true, 'Catalog overflows at ' + width);
    }
    await go('/', 'Boolean(document.querySelector("#publishing-update"))');
    assert.equal(await evaluate('document.querySelector("#upcoming-sales h2").textContent'), 'QA Upcoming Sale');
    assert.equal(await evaluate('document.querySelector("#upcoming-sales .eyebrow").textContent'), 'Upcoming sales');
    assert.equal(await evaluate('document.querySelector("#external-books li a").href'), 'https://publisher.example.test/books/qa-title');
    assert.equal(await evaluate('document.querySelector("#external-books button") === null'), true);
    assert.equal(await evaluate('Array.from(document.querySelectorAll(".footer a")).some(link => link.getAttribute("href") === "/author#author-gallery")'), true, "Footer links directly to the gallery");
    assert.equal(await evaluate('!document.querySelector("#home-books").textContent.includes("Catalog listing pending")'), true);
    await go('/books?q=' + encodeURIComponent(book.title.split(' ')[0]) + '&sort=price-asc', 'Boolean(document.querySelector(".catalog .book-card"))');
    await go('/books/' + book.id + '?preview=1', 'Boolean(document.querySelector(".detail h1"))');
    await evaluate('Array.from(document.querySelectorAll(".detail button")).find(button => button.textContent.trim() === "Add to bag").click()');
    await waitFor(() => evaluate('document.querySelector(".bag-link .bag-count")?.textContent === "1"'));
    await go('/cart', 'Boolean(document.querySelector(".bag-cover"))');
    for (const path of ['/author', '/about', '/contact', '/policies/shipping', '/policies/returns', '/policies/privacy', '/login', '/register', '/forgot-password', '/notifications']) {
      await go(path, 'Boolean(document.querySelector("h1"))');
    }
    const formSubmit = (selector, fields) => evaluate(`(() => {
      const form = document.querySelector(${JSON.stringify(selector)});
      for (const [name, value] of Object.entries(${JSON.stringify(fields)})) {
        const field = form.elements.namedItem(name);
        field.value = value;
        field.dispatchEvent(new Event('input', { bubbles: true }));
      }
      if (!form.checkValidity()) return false;
      form.requestSubmit();
      return true;
    })()`);
    await go('/contact', 'Boolean(document.querySelector("textarea[name=message]"))');
    const email = 'browser-' + browser.toLowerCase() + '@example.test';
    assert.equal(await formSubmit('form:has(textarea[name=message])', {
      fullName: 'Browser Fixture', email, message: 'Browser-only local fixture',
    }), true, 'Contact form fields failed browser validation');
    await waitFor(() => evaluate('Boolean(document.querySelector("[role=status] .feedback"))')).catch(async error => {
      const info = await evaluate('location.pathname + " " + (document.querySelector("[role=alert]")?.textContent || "")');
      throw Error('Contact form acknowledgement: ' + error.message + ' at ' + info);
    });
    await go('/register', 'Boolean(document.querySelector("input[name=password]"))');
    const password = 'Browser-Fixture1!';
    await evaluate(`(() => {
      const input = document.querySelector('input[name=password]');
      document.querySelector('button[aria-controls="' + input.id + '"]').click();
    })()`);
    await waitFor(() => evaluate('document.querySelector("input[name=password]")?.type === "text"'))
      .catch(error => { throw Error('Password visibility: ' + error.message); });
    assert.equal(await formSubmit('form:has(input[name=password])', { fullName: 'Browser Fixture', email, password }), true);
    await waitFor(() => evaluate('location.pathname === "/account" && Boolean(document.querySelector(".dashboard-logout"))')).catch(async error => {
      const info = await evaluate('location.pathname + " " + (document.querySelector("[role=alert]")?.textContent || "")');
      throw Error('Authentication redirect: ' + error.message + ' at ' + info);
    });
    await go('/checkout', 'Boolean(document.querySelector("input[value=cod]"))');
    await evaluate('document.querySelector("input[value=cod]").click()');
    assert.equal(await formSubmit('.checkout-form', {
      fullName: 'Browser Fixture', phone: '9876543210', street: 'Fixture Street', city: 'Delhi', state: 'Delhi', pin: '110001',
    }), true);
    await waitFor(() => evaluate('location.pathname === "/account" && location.search.includes("order=") && Boolean(document.querySelector(".order-card"))')).catch(async error => {
      const info = await evaluate('location.pathname + " " + (document.querySelector("[role=alert]")?.textContent || "")');
      throw Error('Checkout completion redirect: ' + error.message + ' at ' + info);
    });
    assert.equal(await evaluate('document.querySelector(".bag-link .bag-count")?.textContent'), '0');
    await evaluate('document.querySelector(".dashboard-logout").click()');
    await waitFor(() => evaluate('!document.querySelector(".dashboard-logout")')).catch(error => { throw Error('Logout: ' + error.message); });
    await go('/login', 'Boolean(document.querySelector("input[name=password]"))');
    assert.equal(await formSubmit('form:has(input[name=password])', { email, password }), true);
    await waitFor(() => evaluate('location.pathname === "/account" && Boolean(document.querySelector(".dashboard-logout"))')).catch(async error => {
      const info = await evaluate('location.pathname + " " + (document.querySelector("[role=alert]")?.textContent || "")');
      throw Error('Authentication redirect: ' + error.message + ' at ' + info);
    });
    await go('/admin', 'document.querySelector("h1")?.textContent === "Publisher access required"');
    await go('/books/qa-no-such-product', 'document.querySelector("h1")?.textContent === "Book not found"');
    await go('/account', 'Boolean(document.querySelector(".dashboard-logout"))');
    await evaluate('document.querySelector(".dashboard-logout").click()');
    await waitFor(() => evaluate('location.pathname === "/login"'));
    await call('Page.navigate', { url: base + '/admin?tab=content' });
    await waitFor(() => evaluate('location.pathname === "/login" && new URLSearchParams(location.search).get("adminTab") === "content" && Boolean(document.querySelector("input[name=password]"))'));
    assert.equal(await formSubmit('form:has(input[name=password])', { email: 'admin', password: 'New-Fixture-Password2!' }), true);
    await waitFor(() => evaluate('location.pathname === "/admin" && location.search === "?tab=content" && Boolean(document.querySelector("textarea[name=externalBooks]"))'));
    assert.deepEqual(errors, [], 'Unexpected browser console or HTTP errors');
    return 'Widths passed, mobile menu expanded, route headings loaded, preview URL opened, cart persisted, and contact, registration, COD checkout and sign-in forms submitted without unexpected console/HTTP errors.';
  } finally {
    socket?.close();
    running.kill();
    await Promise.race([done, delay(3000)]);
  }
}
