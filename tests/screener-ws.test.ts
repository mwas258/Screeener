import test from 'node:test';
import assert from 'node:assert/strict';
import { BinanceDepthFeed, streamName, type WsLike } from '../apps/api/src/services/screener/ws-binance.js';

function setup() {
  let t = 100_000; const sockets: (WsLike & { url: string })[] = []; let snaps = 0;
  const feed = new BinanceDepthFeed(
    (url) => { const w: any = { url, onopen: null, onmessage: null, onclose: null, onerror: null, close() { w.onclose?.(); } }; sockets.push(w); return w; },
    async () => { snaps++; return { lastUpdateId: 100, bids: [['100', '5'], ['99', '5']], asks: [['101', '5'], ['102', '5']] }; },
    { now: () => t },
  );
  return { feed, sockets, tick: (ms: number) => (t += ms), snaps: () => snaps, now: () => t };
}
const ev = (U: number, u: number, E: number, b: any[] = [], a: any[] = []) => JSON.stringify({ stream: 'btcusdt@depth@100ms', data: { e: 'depthUpdate', E, s: 'BTCUSDT', U, u, b, a } });
const flush = () => new Promise((r) => setImmediate(r));

test('stream name is lowercase symbol@depth@100ms', () => assert.equal(streamName('BTC/USDT'), 'btcusdt@depth@100ms'));

test('no book is served until connected and snapshot-synced; then diffs apply in sequence', async () => {
  const s = setup();
  s.feed.watch('BTC/USDT'); s.feed.start();
  assert.equal(s.feed.get('BTC/USDT'), null);
  s.sockets[0].onopen!(); await flush();
  s.sockets[0].onmessage!({ data: ev(101, 102, s.now() - 40, [['100', '7']], [['101', '0']]) });
  const b = s.feed.get('BTC/USDT')!;
  assert.deepEqual(b.bids[0], [100, 7]);
  assert.deepEqual(b.asks[0], [102, 5]); // level removed (qty 0)
  assert.equal(s.feed.status().medianLatencyMs, 40); // measured, not assumed
});

test('a sequence gap marks the book unsynced and forces a re-snapshot; nothing stale is served', async () => {
  const s = setup();
  s.feed.watch('BTC/USDT'); s.feed.start(); s.sockets[0].onopen!(); await flush();
  const before = s.snaps();
  s.sockets[0].onmessage!({ data: ev(150, 151, s.now()) }); // gap: expected 101
  assert.equal(s.feed.get('BTC/USDT'), null);
  await flush();
  assert.ok(s.snaps() > before);
});

test('a crossed book is refused', async () => {
  const s = setup();
  s.feed.watch('BTC/USDT'); s.feed.start(); s.sockets[0].onopen!(); await flush();
  s.sockets[0].onmessage!({ data: ev(101, 101, s.now(), [['105', '1']]) });
  assert.equal(s.feed.get('BTC/USDT'), null);
});

test('books go stale after silence and after disconnect, so callers fall back to REST', async () => {
  const s = setup();
  s.feed.watch('BTC/USDT'); s.feed.start(); s.sockets[0].onopen!(); await flush();
  s.sockets[0].onmessage!({ data: ev(101, 101, s.now()) });
  assert.ok(s.feed.get('BTC/USDT'));
  s.tick(3000);
  assert.equal(s.feed.get('BTC/USDT'), null);
  s.sockets[0].onmessage!({ data: ev(102, 102, s.now()) });
  assert.ok(s.feed.get('BTC/USDT'));
  s.sockets[0].onclose!();
  assert.equal(s.feed.get('BTC/USDT'), null);
  assert.equal(s.feed.status().connected, false);
  s.feed.stop();
});

test('symbol cap and garbage messages are handled', () => {
  const f = new BinanceDepthFeed(() => ({ onopen: null, onmessage: null, onclose: null, onerror: null, close() {} }), async () => ({ lastUpdateId: 1, bids: [], asks: [] }), { maxSymbols: 1 });
  assert.equal(f.watch('BTC/USDT'), true);
  assert.equal(f.watch('ETH/USDT'), false);
  f.onMessage('not json'); f.onMessage('{"data":{"e":"other"}}');
  assert.equal(f.get('BTC/USDT'), null);
});
