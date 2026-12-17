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

## Ongoing use

- Enable hourly checks in Transactions → Bank sync → Manage connection to fetch updates while the app is running. The active environment checks on startup if due. The last successful sync time reflects the Plaid fetch, not when the bank last posted a transaction. Background checks never import rows. A completed sync invalidates earlier review batches.
- Use Renew access to update the existing connection. This uses the existing access token without another public token exchange. Disconnect revokes access and removes cached activity but retains imported transactions and saved developer credentials. Creating a new connection can consume another Trial slot.
- Review the month before importing. Pending entries are excluded. Possible duplicates start unchecked. Previously imported bank IDs are skipped. Compare bank corrections manually as Budgit does not overwrite or delete earlier imports. Expense suggestions use remembered merchants and available budget items. Change a suggested item before saving. Rows without a selection stay uncategorized. Select a merchant to review the original bank description. Needs review highlights potential duplicates, transfers, card payments and expenses missing a budget item. Labels are hints and do not change financial totals. Review lump payments separately to avoid counting them twice. Imported activity remains in the ordinary local budget store with the same backup and privacy settings as manual transactions.
