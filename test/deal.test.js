import test from 'node:test';
import assert from 'node:assert/strict';
import { bestDay, timeFacing, payFacing, priceAt, toggleOffer, totalOff, leftAfter } from '../src/deal.js';

test('17 January is the best day and faces you fully', () => {
  assert.equal(bestDay(), 17);
  assert.equal(timeFacing(17), 1);
  assert.ok(timeFacing(8) < 0.2);
});
test('when the forecast is wrong, the best day moves to 24-26 January', () => {
  assert.ok(priceAt(17, true) > priceAt(17));
  assert.equal(bestDay(START_LATE, true), 26);
});
const START_LATE = 17;
test('ICICI plus the coupon fills the pay coin', () => {
  let r = toggleOffer(new Set(), 'icici');
  r = toggleOffer(r.on, 'coupon');
  assert.equal(totalOff(r.on), 2500);
  assert.equal(payFacing(r.on), 1);
});
test('ICICI replaces the gift card, and blocks it afterwards', () => {
  let r = toggleOffer(new Set(['gift']), 'icici');
  assert.deepEqual([...r.on], ['icici']);
  assert.equal(r.removed, 'gift');
  r = toggleOffer(r.on, 'gift');
  assert.equal(r.ok, false);
});
test('SBI is always refused, and offers can be removed', () => {
  assert.equal(toggleOffer(new Set(), 'sbi').ok, false);
  assert.equal(toggleOffer(new Set(['icici']), 'icici').on.size, 0);
});
test('the wallet keeps 8,500 more on the best day than on day one', () => {
  assert.equal(leftAfter(8), 6010);
  assert.equal(leftAfter(17, new Set(['icici', 'coupon'])), 14510);
  assert.equal(leftAfter(26, new Set(['icici', 'coupon']), true), 12510);
});
