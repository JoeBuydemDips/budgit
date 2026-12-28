# Budgit backlog

## Transactions — next priority

- Verified the packaged Sandbox sample ($700 → $350 → $700). Unique same-month pairs can now be confirmed during import. Verified single-entry confirmation, cross-month linking, relaunch and undo with a $20 assigned refund in a packaged test profile ($680 → $330 → $680). Category totals include assigned credits while dashboard outflows remain gross. Test the optional Capital One checking and credit card sources in manual entry and saved CSV profiles. Known accounts constrain payment direction. Unlabeled entries still require review by amount and date. Confirm transfers manually.
- Verify Settings → Bank sync on macOS with a Sandbox connection. Test relaunch without Terminal, renewal, replacing and removing keys, hourly checks and disconnect. New standalone Sandbox preview has a persistent profile separate from installed budgets. Older temporary profiles are not migrated. Live Capital One connection and repeat sync verified in the isolated preview. Review counts stayed stable and duplicate warnings and payment pairs appeared. Verified a linked payment and a categorized expense in an isolated Live preview. Repeat sync excluded imported entries. Clear selection and Select only this pair let users review a small batch. Before distribution move developer secrets to an authenticated backend.
- Verify Ignore, Restore and Keep my entry across restarts. Check a later bank correction and a removed transaction. Future improvements include handling replaced bank IDs, simultaneous use of multiple accounts of each type and consent expiry reminders. Consider proactive connection warnings outside Transactions. Distinguish temporary outages from sign-in requirements and preserve the existing connection when renewing. Check Plaid pending disconnect notifications before implementing advance reminders. Incremental activity and cursor now persist together. Automatic checks run only when enabled while Budgit is open. Confirm imports manually. Sandbox account selection was confirmed. Verified the saved SparkFun category after relaunch and sync on desktop. Review dropdowns now save per transaction in Sandbox and Live. Verified Sync now and cached counts. Check optional direct refresh on desktop. Verified duplicate matching with a copied bank entry and a manual fixture. Test opt-in merchant learning with a meaningful category and review real duplicate candidates before matching any.
- Bank review now separates direction from purpose for Cash App, Zelle, Venmo, PayPal and ambiguous credits and transfers. Packaged fixtures verified an expense, reimbursement, transfer and income. Test opt-in suggestions with real descriptions that vary between payments. Keep platform-only labels manual. Consider a way to correct purpose after import and handle reimbursements across months.
- Same-month manual and CSV candidates can match within three days after confirmation. Replaced bank IDs and cross-month overlaps remain warnings. Consider an explicit replacement workflow that retains the history of both IDs.
- Preserve local account IDs, import batches and transfer links across exports and reimports. Duplicate review now ignores category edits. Check how to reconcile manual purchases without account labels.
- Verify one primary Add expense action per page in the packaged preview, including empty states. Budget item activity keeps a secondary shortcut naming the item. Check that merchant suggestions preserve the selected item and that assigning existing transactions stays separate.
- Try CSV drop or file selection, profile reuse, remembered merchant corrections and duplicate selection in the packaged preview. Confirm the amount direction for checking and credit statements, including refunds and lump payments. Test month boundaries and review skipped counts.
- Extend CSV review to edit invalid dates and amounts inline. Currently users can acknowledge and skip invalid rows or fix the source file. Add repeatable fixtures for more banks and consider remembering manual entry corrections.

## Dashboard charts and insights

- Verify the compact overage list and Outside the plan filter in the desktop preview. The $1 alert threshold affects display only. Review recovered item mappings before making any changes to historical spending.

- Review the dashboard preview with Kingsley, especially the separation of monthly assignments from category carryover, category drill-downs, same-day comparisons, and the six-month view. Check the new card tints, spending and calendar markers, chart contrast in both themes, and category sorting, expansion, and item navigation at narrow window widths before installation.
- Let users mark fixed commitments and flexible spending before estimating discretionary money or flagging low balances. A large early bill alone should not trigger a warning.
- Decide how to distinguish actual savings transfers and giving from planned amounts, including renamed categories, before adding goal progress or historical savings comparisons.

## AI Coach model picker and pricing

- Design a model picker for OpenAI, Google Gemini, and Anthropic Claude, drawing on the selection experience in Copilot, ChatGPT, and Cursor.
- Help people choose a model for the task at hand. Show concise use cases and make the tradeoffs in cost, speed, and capabilities easy to compare.
- Display API pricing with clear units and input and output rates where applicable. Verify rates against official sources when implementing the picker and show when they were last checked.

## App-wide UI and UX polish

- Verify Budget remembers manual expansion choices separately by month during a session, while dashboard shortcuts only open their category temporarily.
- Review the local category icon and color picker in the packaged preview. Check search, recent icons, keyboard navigation, and placement near window edges. Automatic icons follow names, while manual choices survive renames and budget copies until reset.
- Review the rest of Budgit for confusing steps, inconsistent controls, and layouts that become crowded in smaller windows.
- Prioritize improvements that make everyday budgeting and transaction review easier, with clear labels, accessible controls, and consistent feedback.

## Documentation site and README

- Build a user-facing documentation site with step-by-step instructions for common tasks such as creating and copying a budget, jumping to a saved month, managing categories, and recording expenses.
- Use Playwright where it fits or computer use for native Electron flows to capture screenshots from a sample database. Keep real financial data and credentials out of screenshots and GIFs.
- Simplify the README so readers can quickly see what Budgit does, how to get started, and where to find the guides. Include one or two screenshots or short GIFs that show the app in use.

## ChatGPT integration idea

- After transaction review is reliable, explore a permissioned way for ChatGPT to read selected locally synced data and propose changes for Budgit to review and save locally. Clarify what leaves the device and how approved changes are validated. No implementation decision yet.
