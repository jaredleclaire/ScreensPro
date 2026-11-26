// @ts-check
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

// The workflow explainer on the home page runs the app's own math (scaling, packing),
// so it imports straight from the app's core folder one level up.
const core = fileURLToPath(new URL('../src/core', import.meta.url));
// The 3D view section mounts the app's own viewer.
const viewer = fileURLToPath(new URL('../src/viewer', import.meta.url));

export default defineConfig({
	site: 'https://screenspro.app',
	vite: {
		resolve: { alias: { '@core': core, '@viewer': viewer } },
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
					label: 'Start here',
					items: [
						{ label: 'Overview', slug: 'docs' },
						{ label: 'Getting started', slug: 'docs/getting-started' },
						{ label: 'The workflow', slug: 'docs/workflow' },
					],
				},
				{
					label: 'Concepts',
					items: [
						{ label: 'Screens', slug: 'docs/concepts/screens' },
						{ label: 'Scale modes', slug: 'docs/concepts/scale-modes' },
						{ label: 'Design rasters', slug: 'docs/concepts/design-rasters' },
						{ label: 'Deliveries', slug: 'docs/concepts/deliveries' },
						{ label: 'Spec sheets', slug: 'docs/concepts/spec-sheets' },
						{ label: 'Revisions', slug: 'docs/concepts/revisions' },
					],
				},
				{
					label: 'Outputs',
					items: [
						{ label: 'Test patterns', slug: 'docs/outputs/patterns' },
						{ label: 'Pixel map', slug: 'docs/outputs/pixel-map' },
						{ label: 'ST maps', slug: 'docs/outputs/st-maps' },
						{ label: 'After Effects script', slug: 'docs/outputs/after-effects' },
						{ label: 'Sharing a spec sheet', slug: 'docs/outputs/sharing' },
						{ label: '3D view and set model', slug: 'docs/outputs/set-model' },
					],
				},
				{
					label: 'Reference',
					items: [
						{ label: 'Glossary', slug: 'docs/reference/glossary' },
						{ label: 'Project file', slug: 'docs/reference/project-file' },
					],
				},
			],
		}),
	],
});
