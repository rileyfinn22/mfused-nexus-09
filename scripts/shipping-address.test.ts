import { describe, expect, it } from 'vitest';
import { poShippingAddress } from '../src/lib/shippingAddress';

describe('saved order shipping destination', () => {
  const order = {
    shipping_name: 'Receiving Team', shipping_street: '12411 S 265 W, STE C',
    shipping_city: 'Draper', shipping_state: 'UT', shipping_zip: '84020',
  };
  it('uses the entire saved order destination when a PO has no destination', () => {
    expect(poShippingAddress({}, order)).toEqual({
      name: 'Receiving Team', street: '12411 S 265 W, STE C', city: 'Draper', state: 'UT', zip: '84020',
    });
  });
  it('does not fill a deliberately different PO destination with pieces of the order address', () => {
    expect(poShippingAddress({ ship_to_street: '169 South St', ship_to_city: 'South Hero', ship_to_state: 'VT' }, order)).toEqual({
      name: undefined, street: '169 South St', city: 'South Hero', state: 'VT', zip: undefined,
    });
  });
});