# Ledger

Open **Ledger** in the sidebar for customer and factory balances. Select a party to view its financial-year statement, print to PDF, or download an Excel-compatible workbook.

## Posting rules

Positive balances are receivable by Maniratna and negative balances are payable to the party. Gold is fine weight in grams. Stone amounts, cash and making charges are separate rupee balances.

- A finalized sales voucher increases the customer's fine-gold and stone receivables. Cancelling it creates a reversing entry.
- A finalized factory return increases the factory's fine-gold and stone receivables.
- A manufacturing purchase decreases the factory's fine-gold balance. An outright purchase decreases its cash balance by the entered purchase value. Both purchase types decrease the stone and making balances by the entered charges.
- Drafts do not post. Manual entries can be reversed with a reason. Corrections remain visible in the statement.

These rules assume that factory returns represent gold recoverable from the factory and manufacturing purchases settle that gold. Confirm these conventions with your accountant before importing historical records. Purchase value excludes stone and making charges.

## Existing vouchers

Enter opening balances as of the day before the first imported transaction. Import only finalized vouchers after that date using the dashboard date range. Existing postings are skipped, so the same range can be imported again. Historical purchases without a settlement type use the type selected in the import dialog. Historical outright purchase values and making charges may be absent and require manual adjustments. Vouchers without a linked party are skipped.

Financial years run from 1 April to 31 March in India time. Previous balances carry forward automatically. Close a year to block new postings dated in that year. Reopen it from the dashboard when corrections are required.

MongoDB transaction support is required for posting and voucher finalization. Back up the database before importing historical transactions.
