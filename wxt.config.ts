import { defineConfig } from 'wxt';

// See https://wxt.dev/api/config.html
export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    permissions: ['debugger', 'storage', 'sidePanel', 'scripting'],
    host_permissions: ['https://labs.google/fx/tools/flow/*'],
  },
  chromiumArgs: ['--user-data-dir=./.wxt/chrome-data'],
} as any);
