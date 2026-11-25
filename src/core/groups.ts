import type { Group, GroupRule, Screen } from './types';

export function matchesRule(screen: Screen, rule: GroupRule): boolean {
  if (rule.kinds.length && !rule.kinds.includes(screen.kind)) return false;
  if (rule.tags.length && !rule.tags.some((t) => screen.tags.includes(t))) return false;
  return true;
}

/** Screens belonging to a group, in project order. */
export function groupMembers(screens: Screen[], group: Group): Screen[] {
  if (group.rule) {
    const rule = group.rule;
    return screens.filter((s) => matchesRule(s, rule));
  }
  const ids = new Set(group.screenIds);
  return screens.filter((s) => ids.has(s.id));
}

/** Every tag used in the project, sorted. */
export function allTags(screens: Screen[]): string[] {
  return [...new Set(screens.flatMap((s) => s.tags))].sort((a, b) => a.localeCompare(b));
}
