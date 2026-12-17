# Personal bank sync

This is a single-user macOS integration for one Capital One connection with up to one checking account and one credit card. Manual entry and CSV work without it. Sync runs when requested, uses available posted USD activity for the selected month and requests 90 days of initial history.

## Sandbox

1. Create a [Plaid developer account](https://dashboard.plaid.com/signup). Use the [Keys page](https://dashboard.plaid.com/developers/keys) to locate the client ID and Sandbox secret. Keep both private.
2. Launch the packaged executable from an environment with PLAID_CLIENT_ID and PLAID_SANDBOX_SECRET set privately. The local Plaid Sandbox preview launcher prompts for these with input hidden. No credentials belong in project files, screenshots, chat or version control.
3. Open Transactions → Bank sync. Confirm Sandbox, then launch Plaid Link. Use simulated credentials and select a checking account and credit card. Return to Budgit, check the connection and check the selected month. If data is still preparing, try again later.
4. Sandbox permits preview only. Use Disconnect before closing a temporary preview because its local profile is discarded on exit.

## Live use

Only after testing, obtain Plaid Transactions and Capital One OAuth access, configure the use case in the Plaid Dashboard and review plan terms. Use a personal packaged installation with BUDGIT_PLAID_ENV set to production, PLAID_CLIENT_ID and PLAID_PRODUCTION_SECRET supplied privately at launch. A custom user-data directory forces Sandbox. Never distribute developer credentials with the app. A distributed version requires an authenticated backend.

Choose Capital One in the external browser. Budgit stores the access token separately from budgets using Electron safeStorage. Disconnect revokes access and retains imported rows. Disconnect before deleting the profile. If access expires, disconnect and reconnect. No background jobs or webhooks are enabled.

Review the month before importing. Pending entries are excluded. Possible duplicates start unchecked. Previously imported bank IDs are skipped. Compare bank corrections manually as Budgit does not overwrite or delete earlier imports. New entries are uncategorized. Review lump payments separately to avoid counting them as spending twice. Imported activity remains in the ordinary local budget store and is subject to the same backup and privacy settings as manual transactions.
