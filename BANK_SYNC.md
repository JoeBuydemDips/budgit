# Personal bank sync

This is a single-user macOS integration for one Capital One connection with up to one checking account and one credit card. Manual entry and CSV work without it. Sync runs when requested, uses available posted USD activity for the selected month and requests 90 days of initial history.

## Sandbox

1. Create a [Plaid developer account](https://dashboard.plaid.com/signup). Use the [Keys page](https://dashboard.plaid.com/developers/keys) to locate the client ID and Sandbox secret. Keep both private.
2. Open Settings → Bank sync → Sandbox. Enter the Plaid client ID and Sandbox secret in the masked fields and select Save credentials. The saved values are never sent back to the settings form. Replace credentials to rotate them or remove them to pause sync without revoking the connection.
3. Open Transactions → Bank sync. Launch Plaid Link using simulated credentials and select one checking account and one credit card. Return to Budgit, check the connection and check the selected month.
4. The standalone Sandbox preview keeps a separate profile across restarts. Live mode and imports are disabled. Reopen the same app to continue. Old temporary previews do not transfer their settings.

## Live use

Only after testing, obtain Plaid Transactions and Capital One OAuth access, configure the use case in the Plaid Dashboard and review plan terms. In a personal packaged installation choose Live in Settings and enter the Production credentials. Saving them does not link an account. Open Transactions → Bank sync and choose Capital One in the external browser. Development launch variables remain supported. A custom user-data directory forces Sandbox.

Budgit encrypts credentials, connection tokens, and cached activity using Electron safeStorage in separate environment-specific files. Never distribute developer credentials with the app. A shared release requires an authenticated backend.

## Sync and review

- On Transactions, **Sync now** checks Plaid and opens a review for the selected month. The review count reads the local snapshot. Click it to review without another network request. The last check and the bank update time reported by Plaid can differ.
- For an additional request to the bank, open Bank sync or Capital One → Manage connection → Request bank refresh after a successful check. Check plan pricing first. Budgit skips direct refresh for card-only selections and falls back to available activity when unsupported. After a successful request and sync, Budgit suppresses repeat requests for five minutes. Check again with Sync now for delayed updates.
- In Live review, expand a possible duplicate and select the matching manual or CSV entry. Check its description carefully. Matching requires the same budget month, date, signed cents and compatible account. It attaches the bank reference while keeping the entry and totals intact. A payment transfer still needs separate review. To reuse an expense category, expand the selected expense and tick Remember before importing.

## Review decisions

Changing an expense category in review saves that choice immediately for the individual bank transaction. Reopening review, restarting and syncing retain the choice. Sandbox and Live use separate encrypted settings. The choice does not affect your budget before import or create a merchant rule. If the chosen item becomes unavailable, select another active item. Disconnect clears these review choices.

- Uncheck an entry to leave it for later. Expand its description and choose **Ignore** to exclude it from the monthly queue and future checks. Expand **Ignored** and select **Restore** to return it to review. Restore never imports automatically. Sandbox stores its own decisions separately.
- Deleting a linked transaction also ignores its bank entry. Restoring a posted entry returns the bank data to review. It cannot recover local edits or links. This applies to deletions made after the update.
- When a saved transaction differs, compare the date, amount and status in **Bank changes**. Choose **Keep my entry** to acknowledge the bank version without changing your budget. Use **Resolved → Reopen** to revisit a saved entry. Edit the transaction in Transactions to change your records.
- Decisions follow the bank transaction ID. Later differences in posted date, amount or status can reopen review. Entries with a new ID may need duplicate matching. Removed entries cannot be imported while absent from the feed.

## Card payments

In Sandbox, open Transactions → Bank sync → Try a sample card payment. The local example starts with $700 of outflows. Confirm the $350 payment to see $350 of purchases remain. This example makes no bank request and saves nothing.

Live review offers a checkbox when two new payment entries in the selected month uniquely match across checking and credit, have opposite amounts in exact cents and post within seven days. Both entries must be selected. Confirm to link them on import. The individual purchases still count. Use Transactions to undo the link or review ambiguous, separate or cross-month payments.

## Ongoing use

- Enable hourly checks in Transactions → Bank sync → Manage connection to fetch updates while the app is running. The active environment checks on startup if due. The last successful sync time reflects the Plaid fetch, not when the bank last posted a transaction. Background checks never import rows. A completed sync invalidates earlier review batches.
- Use Renew access to update the existing connection. This uses the existing access token without another public token exchange. Disconnect revokes access and removes cached activity but retains imported transactions and saved developer credentials. Creating a new connection can consume another Trial slot.
- Review the month before importing. Pending entries are excluded. Possible duplicates start unchecked. Previously imported bank IDs are skipped. Compare bank corrections manually as Budgit does not overwrite or delete earlier imports. Expense suggestions use remembered merchants and available budget items. Change a suggested item before saving. Rows without a selection stay uncategorized. Select a merchant to review the original bank description. Needs review highlights potential duplicates, transfers, card payments and expenses missing a budget item. Labels are hints and do not change financial totals. Review any remaining unlinked payments in Transactions. Imported activity remains in the ordinary local budget store with the same backup and privacy settings as manual transactions.
