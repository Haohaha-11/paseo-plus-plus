Adds double-click renaming for workspaces and agent or terminal tabs, and adds a Copy workspace ID action.

## Capabilities

- Double-click a workspace row in the sidebar to enter Paseo's inline rename field.
- Double-click an agent or terminal tab to open Paseo's rename dialog.
- Right-click or open the kebab menu on any sidebar workspace to copy its workspace ID.
- Run **Copy workspace ID** from the Command Center or `/wsid` from the composer to copy the active workspace ID.

## Limits

Double-click renaming and sidebar menu injection run on desktop and web clients. Command Center and `/wsid` actions are registered through Paseo's plugin client API.
