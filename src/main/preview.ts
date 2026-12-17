// Run before importing electron-store so the standalone Sandbox build never opens live data.
import { app } from 'electron'
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

if (app.isPackaged && existsSync(join(process.resourcesPath, 'sandbox-preview'))) {
  const profile = join(app.getPath('appData'), 'Budgit Sandbox Preview')
  mkdirSync(profile, { recursive: true, mode: 0o700 })
  app.setPath('userData', profile)
  app.setPath('sessionData', profile)
  app.commandLine.appendSwitch('user-data-dir', profile)
}
