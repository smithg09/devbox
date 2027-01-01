export const SAMPLE_TS = `interface CartItem {
  name: string;
  price: number;
  quantity: number;
}

const TAX_RATE = 0.08;

/** Adds up the cart and applies tax. */
export function cartTotal(items: CartItem[]): number {
  const subtotal = items.reduce((sum, item) => {
    return sum + item.price * item.quantity;
  }, 0);

  // Round to cents, so the total matches the receipt.
  return Math.round(subtotal * (1 + TAX_RATE) * 100) / 100;
}
`;

export const SAMPLE_JS = `const TAX_RATE = 0.08;

/** Adds up the cart and applies tax. */
export function cartTotal(items) {
  const subtotal = items.reduce((sum, item) => {
    return sum + item.price * item.quantity;
  }, 0);

  // Round to cents, so the total matches the receipt.
  return Math.round(subtotal * (1 + TAX_RATE) * 100) / 100;
}
`;
