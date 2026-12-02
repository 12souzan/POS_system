# Returning items inside an invoice / purchase (partial returns)

You can now return **some items** (and only some quantity of them) of one invoice — not only the whole order.
Same for a **purchase** (items sent back to the supplier). Open the invoice/purchase → **Return items**.

## What happens when you confirm a return (one database transaction)

1. **The line gets smaller.** For every returned line:
   `qty = qty − returned`, `returnedQty += returned`,
   `discount = discount − discount × returned/oldQty` (line discount shrinks proportionally),
   `total = unitPrice × qty − discount`.
   (Original quantity = `qty + returnedQty`.) Because the line itself is reduced, every report, price log and the
   dashboard automatically count only what was really sold.
2. **Stock follows the goods.**
   Sale: `products.qty += returned` (goods come back). Purchase: `products.qty −= returned`
   (goods go back to the supplier; refused if not enough is in stock, e.g. already sold).
3. **The document total is recalculated.**
   `totalPrice = Σ line totals` · `orderDiscount = oldOrderDiscount × newTotalPrice / oldTotalPrice`
   · `grandTotal = totalPrice − orderDiscount + shipping`.
   So the total always drops by exactly the value of the returned items (after their share of the order discount).
4. **History.** One row per line in `item_returns` (date, product, qty, value, reason, user). It is shown on the invoice
   ("Returned items") and on the invoice page of the app.
5. **Money.** The amounts already paid are **not changed**. If `paid > new total` the invoice is *overpaid*:
   * in the Return dialog you can tick **"Give the money back now"** → a **refund** is recorded as a *negative payment*
     (cash or Whish). It can never be more than the overpaid amount.
   * or skip it: the invoice shows an orange "overpaid by X" box with a **Register refund** form (later).
   * if the customer had **not** paid everything, nothing is refunded: the *due* amount simply gets smaller.
   `paidAmount` / `paymentStatus` are always recalculated from the list of payments (refunds included).
6. **Everything returned?** When no quantity is left on any line, the whole document becomes **returned**
   (total 0, shipping 0), exactly like the old "return whole order" button.

## Example
Invoice: A 2 × 10, B 1 × 30 → items 50, discount 5, shipping 4 → **total 49**, paid 49.
Return 1 × A → items 40, discount 5 × 40/50 = 4 → **new total 40** (drops by 9 = 10 × (1 − 5/50)).
Stock of A +1. Customer overpaid 9 → refund 9 (negative payment) → paid 40, due 0.
If the customer had paid only 20: new total 40, due 20, no refund.

## API
| Method | URL | Body |
|---|---|---|
| POST | `/sales/:id/return-items` | `{ items: [{ itemId, qty }], note?, refund?: { amount, method } }` |
| POST | `/sales/:id/refunds` | `{ amount, method?, note? }` (refund later, ≤ overpaid) |
| POST | `/purchases/:id/return-items`, `/purchases/:id/refunds` | same |

Rules: only *completed* invoices / *received* purchases; qty must be ≤ what is left on the line; a refund payment
cannot be edited (delete it and register again); deleting a document also deletes its return history.

## Files
* `api/src/common/item-returns.ts` — the whole algorithm (`returnItems`)
* `api/src/common/payments.ts` — `addRefund` (negative payment), refunds cannot be edited
* `api/src/database/item-return.entity.ts` — history table `item_returns`
* `api/src/sales/*`, `api/src/purchases/*` — `returnItems`, `refund`, history loaded in `findOne`, history deleted with the document
* `web/src/components/ReturnItemsModal.tsx` — dialog with live preview (same formulas as the server)
* `web/src/components/DocumentDetail.tsx`, `InvoiceView.tsx` — button, returned-items table, refund rows, overpaid box
