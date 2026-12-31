# Component catalog

Run `npm run storybook` at the project root and open http://127.0.0.1:6006.
No API, database or external account is needed.

`npm run build:storybook` builds the static catalog; the generated project's `verify` script also runs this build. Use the theme toolbar to switch between the shared light/dark palettes, the preview viewport to check narrow screens, and the Accessibility addon to inspect component states. The build itself does not run accessibility scans. Run npm exec -- playwright test --config playwright.storybook.config.ts after building the catalog for desktop/mobile, light/dark keyboard and axe checks; the packed CLI smoke runs these automatically.

Stories import existing components from `@full-saas/ui` and the app's existing theme. Add stories for new variants and interactions instead of recreating components. Use synthetic data; do not expose secrets or customer records in stories.
