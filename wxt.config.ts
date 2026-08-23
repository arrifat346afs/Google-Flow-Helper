import { defineConfig } from 'wxt';

// See https://wxt.dev/api/config.html
export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    action: { default_title: 'Open Google Flow Helper' },
    permissions: ['storage', 'sidePanel', 'tabs', 'downloads', 'debugger'],
    host_permissions: [
      'https://labs.google/fx/tools/flow',
      'https://labs.google/fx/tools/flow/*',
    ],
  },
});
