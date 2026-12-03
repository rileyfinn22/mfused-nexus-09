interface AddressFields {
  name?: string | null;
  street?: string | null;
  city?: string | null;
  state?: string | null;
  zip?: string | null;
}

interface PoAddress {
  ship_to_name?: string | null;
  ship_to_street?: string | null;
  ship_to_city?: string | null;
  ship_to_state?: string | null;
  ship_to_zip?: string | null;
}

interface OrderAddress {
  shipping_name?: string | null;
  shipping_street?: string | null;
  shipping_city?: string | null;
  shipping_state?: string | null;
  shipping_zip?: string | null;
}

/** Select a whole destination; never combine a PO-specific address with another location. */
export function poShippingAddress(po?: PoAddress | null, order?: OrderAddress | null): AddressFields {
  const address = {
    name: po?.ship_to_name, street: po?.ship_to_street, city: po?.ship_to_city,
    state: po?.ship_to_state, zip: po?.ship_to_zip,
  };
  if (Object.values(address).some(value => value?.trim())) return address;
  return {
    name: order?.shipping_name, street: order?.shipping_street, city: order?.shipping_city,
    state: order?.shipping_state, zip: order?.shipping_zip,
  };
}