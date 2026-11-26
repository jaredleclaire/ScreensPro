// @ts-check
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import { thirdPartyNotices } from '../build/thirdPartyNotices.mjs';

// The workflow explainer on the home page runs the app's own math (scaling, packing),
// so it imports straight from the app's core folder one level up.
const core = fileURLToPath(new URL('../src/core', import.meta.url));
// The 3D view section mounts the app's own viewer.
const viewer = fileURLToPath(new URL('../src/viewer', import.meta.url));

export default defineConfig({
	site: 'https://screenspro.app',
	vite: {
		resolve: { alias: { '@core': core, '@viewer': viewer } },
		plugins: [
			thirdPartyNotices({
				heading: 'screenspro.app website: open-source packages included in this build, with their licenses.',
				// Loaded from CSS, and copied in by Starlight's search indexer, so not in the bundle.
				include: ['@fontsource/jetbrains-mono', 'pagefind'],
			}),
		],
		server: { fs: { allow: ['..'] } },
	},
	integrations: [
		starlight({
			title: 'ScreensPro',
			description: 'Screen specs and content templates for screen producing teams.',
			logo: { src: './src/assets/mark.svg' },
			favicon: '/favicon.svg',
			customCss: ['@fontsource/jetbrains-mono/400.css', '@fontsource/jetbrains-mono/600.css', './src/styles/docs.css'],
			sidebar: [
				{
					label: 'Start Here',
					items: [
						{ label: 'Overview', slug: 'docs' },
						{ label: 'Getting Started', slug: 'docs/getting-started' },
						{ label: 'The Workflow', slug: 'docs/workflow' },
					],
				},
				{
					label: 'Concepts',
					items: [
						{ label: 'Screens', slug: 'docs/concepts/screens' },
						{ label: 'Scale Modes', slug: 'docs/concepts/scale-modes' },
						{ label: 'Design Rasters', slug: 'docs/concepts/design-rasters' },
						{ label: 'Deliveries', slug: 'docs/concepts/deliveries' },
						{ label: 'Spec Sheets', slug: 'docs/concepts/spec-sheets' },
						{ label: 'Revisions', slug: 'docs/concepts/revisions' },
					],
				},
				{
					label: 'Outputs',
					items: [
						{ label: 'Test Patterns', slug: 'docs/outputs/patterns' },
						{ label: 'Pixel Map', slug: 'docs/outputs/pixel-map' },
						{ label: 'ST Maps', slug: 'docs/outputs/st-maps' },
						{ label: 'After Effects Script', slug: 'docs/outputs/after-effects' },
						{ label: 'Sharing a Spec Sheet', slug: 'docs/outputs/sharing' },
						{ label: '3D Tab and Set Model', slug: 'docs/outputs/set-model' },
						{ label: 'Preparing a Set Model', slug: 'docs/outputs/preparing-a-set-model' },
					],
				},
				{
					label: 'Reference',
					items: [
						{ label: 'Glossary', slug: 'docs/reference/glossary' },
						{ label: 'Project File', slug: 'docs/reference/project-file' },
						{ label: 'License and Privacy', slug: 'docs/reference/license' },
					],
				},
			],
		}),
	],
});
