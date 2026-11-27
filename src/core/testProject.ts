import { demoProject, emptyProject } from './project';
import type { Project } from './types';

/**
 * For tests: the demo show's screens and settings on their own, with no designs, deliveries,
 * spec sheets or camera, so each test sets up only what it checks and keeps passing when the
 * demo show is re-saved.
 */
export function demoScreens(): Project {
  const demo = demoProject();
  return { ...emptyProject(demo.name), settings: demo.settings, screens: demo.screens };
}
