'use strict';
// Tiny fake of the parts of the Polar API we call: GET /v1/checkouts/{id}, GET /v1/orders/{id}, GET /v1/orders/?checkout_id=
const http = require('http');
const PRO = '9e6296f7-4b03-4055-99ee-360433bcc62d', VIP = '2b5d7429-855e-4931-bfc1-1651c6b0cc2e';
const IDS = {
  proPaid: '11111111-1111-4111-8111-111111111111',
  vipPaid: '22222222-2222-4222-8222-222222222222',
  open: '33333333-3333-4333-8333-333333333333',
  refunded: '44444444-4444-4444-8444-444444444444',
  otherProduct: '55555555-5555-4555-8555-555555555555',
  proOrder: '66666666-6666-4666-8666-666666666666',   // an ORDER id (receipt)
  unknown: '77777777-7777-4777-8777-777777777777'
};
const checkouts = {
  [IDS.proPaid]: { id: IDS.proPaid, status: 'succeeded', product_id: PRO },
  [IDS.vipPaid]: { id: IDS.vipPaid, status: 'succeeded', product_id: VIP },
  [IDS.open]: { id: IDS.open, status: 'open', product_id: PRO },
  [IDS.refunded]: { id: IDS.refunded, status: 'succeeded', product_id: VIP },
  [IDS.otherProduct]: { id: IDS.otherProduct, status: 'succeeded', product_id: '99999999-9999-4999-8999-999999999999' }
};
const orders = {
  [IDS.proOrder]: { id: IDS.proOrder, status: 'paid', paid: true, product_id: PRO, checkout_id: IDS.proPaid },
  'o-refunded': { id: 'o-refunded', status: 'refunded', paid: true, product_id: VIP, checkout_id: IDS.refunded },
  'o-vip': { id: 'o-vip', status: 'paid', paid: true, product_id: VIP, checkout_id: IDS.vipPaid }
};
function start(port = 0, token = 'polar_oat_test') {
  const calls = [];
  const srv = http.createServer((req, res) => {
    calls.push(req.method + ' ' + req.url);
    const json = (st, b) => { res.statusCode = st; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(b)); };
    if (req.headers.authorization !== 'Bearer ' + token) return json(401, { error: 'Unauthorized' });
    const u = new URL(req.url, 'http://x');
    let m;
    if ((m = u.pathname.match(/^\/v1\/checkouts\/([^/]+)$/))) return checkouts[m[1]] ? json(200, checkouts[m[1]]) : json(404, { error: 'ResourceNotFound' });
    if (u.pathname === '/v1/orders/') {
      const cid = u.searchParams.get('checkout_id');
      return json(200, { items: Object.values(orders).filter(o => o.checkout_id === cid), pagination: { total_count: 0, max_page: 1 } });
    }
    if ((m = u.pathname.match(/^\/v1\/orders\/([^/]+)$/))) return orders[m[1]] ? json(200, orders[m[1]]) : json(404, { error: 'ResourceNotFound' });
    json(404, {});
  });
  return new Promise(r => srv.listen(port, '127.0.0.1', () => r({ srv, port: srv.address().port, calls })));
}
module.exports = { start, IDS, PRO, VIP };
