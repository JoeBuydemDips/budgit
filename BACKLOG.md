# Budgit backlog

## Dashboard charts and insights

- Decide what the dashboard should help someone answer at a glance, such as how much is left to assign, where spending is going, and which categories need attention.
- Rework the charts around those everyday questions. Use plain-language takeaways, familiar comparisons such as planned versus spent, and clear labels so users can understand the numbers without reading a complex chart.

## AI Coach model picker and pricing

- Design a model picker for OpenAI, Google Gemini, and Anthropic Claude, drawing on the selection experience in Copilot, ChatGPT, and Cursor.
- Help people choose a model for the task at hand. Show concise use cases and make the tradeoffs in cost, speed, and capabilities easy to compare.
- Display API pricing with clear units and input and output rates where applicable. Verify rates against official sources when implementing the picker and show when they were last checked.

## App-wide UI and UX polish

- Review the rest of Budgit for confusing steps, inconsistent controls, and layouts that become crowded in smaller windows.
- Prioritize improvements that make everyday budgeting and transaction review easier, with clear labels, accessible controls, and consistent feedback.

## Documentation site and README

- Build a user-facing documentation site with step-by-step instructions for common tasks such as creating and copying a budget, jumping to a saved month, managing categories, and recording expenses.
- Use Playwright where it fits or computer use for native Electron flows to capture screenshots from a sample database. Keep real financial data and credentials out of screenshots and GIFs.
- Simplify the README so readers can quickly see what Budgit does, how to get started, and where to find the guides. Include one or two screenshots or short GIFs that show the app in use.
