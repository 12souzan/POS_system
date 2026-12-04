# Mobile support

Every page now works on a phone. Laptop and desktop look the same as before.

## One component for every list: `src/components/ResponsiveTable.tsx`
- **768px and wider, and always when printing:** a normal table.
- **Phones:** each row becomes a card with a title, a few "LABEL / value" pairs, status pills in the corner and the row's buttons in a bar at the bottom.
- **Used by:** Invoices, Purchases, Due purchases, Products, Customers, Suppliers, Categories, Brands, Units, Users, Proposals, Reports (all tabs), invoice/purchase detail (items, returns, payments, with payment editing inside the card), customer statement, customer price log (with history), product detail, new purchase, proposal form and the return-items window.
- **Choosing where a column goes on the card:** add `card` to the column:
  `title`, `subtitle`, `leading` (photo), `badge` (corner), `field` (default), `full` (full width) or `hidden`.
  In `src/lib/resources.tsx` the same `card` key works on fields and `extraColumns`; `summary` gives the totals box shown on phones.

## Point of sale on a phone
- Products and cart are two screens. A bar fixed at the bottom shows the item count and total, with **View cart →** or **Pay & complete**.
- Products already in the cart show a **×2** badge.
- Quantity has big **− / +** buttons. Number fields open the number keyboard.
- The search box doesn't pop the keyboard up on its own (it still auto-focuses on a computer).

## Other phone fixes
- Full-width search and main buttons on list pages, wrapping toolbars and a pager that fits.
- Report tabs scroll sideways. Stats show 2 per row, and date pickers fit the screen.
- Pop-up windows have a close button that stays visible while you scroll.
- The printable invoice, proposal and roles table fit or scroll inside the page instead of making it wider.
- `h-dvh` layout and `viewportFit: cover` so nothing hides behind the phone's browser bar or the iPhone home bar.
