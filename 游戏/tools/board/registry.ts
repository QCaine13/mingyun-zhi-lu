// Registries of the coordination board ("看板"): agents, roles, task statuses, write channels.
// Plain data with zh labels; the store, the MCP server, the CLI and the web page (package B)
// build their checks and labels from these arrays. Append new entries at the end (ids are stored in files).

/** Roles decide what an actor may do (enforced in store.ts). */
export const ROLES = [
  { id: 'director', label: '总监' },
  { id: 'worker', label: '执行' },
  { id: 'owner', label: '负责人' },
] as const;
export type RoleId = (typeof ROLES)[number]['id'];

/**
 * Every identity that can write to the board. The env QIMINGXING_BOARD_AGENT picks one per process.
 * Adding a tool = one line here (role worker); schemas, permissions, labels and the guide all derive from it.
 */
export const AGENTS = [
  { id: 'claude', label: 'Claude', role: 'worker' },
  { id: 'codex', label: 'Codex', role: 'worker' },
  { id: 'antigravity', label: '总监·Antigravity', role: 'director' },
  { id: 'owner', label: '负责人', role: 'owner' },
  { id: 'devin', label: 'Devin', role: 'worker' },
] as const satisfies readonly { id: string; label: string; role: RoleId }[];
export type AgentId = (typeof AGENTS)[number]['id'];

/** Task lifecycle. `active` = counts for the ownership-collision check. `done` = terminal. */
export const STATUSES = [
  { id: 'draft', label: '草稿', active: false, done: false },
  { id: 'assigned', label: '已派发', active: true, done: false },
  { id: 'in_progress', label: '进行中', active: true, done: false },
  { id: 'handed_back', label: '已交回', active: false, done: false },
  { id: 'rework', label: '返工', active: true, done: false },
  { id: 'accepted', label: '已验收', active: false, done: true },
  { id: 'cancelled', label: '已取消', active: false, done: true },
] as const;
export type StatusId = (typeof STATUSES)[number]['id'];

/** Where a write came from. Owner writes are only accepted from `web`. */
export const CHANNELS = [
  { id: 'mcp', label: 'MCP' },
  { id: 'cli', label: '命令行' },
  { id: 'web', label: '网页' },
] as const;
export type ChannelId = (typeof CHANNELS)[number]['id'];

/** Shown next to the status while a task has an unanswered question. */
export const WAITING_LABEL = '等答复';

export const ids = <R extends { readonly id: string }>(reg: readonly R[]): R['id'][] => reg.map((r) => r.id);
export const isAgentId = (v: unknown): v is AgentId => typeof v === 'string' && AGENTS.some((a) => a.id === v);
export const isStatusId = (v: unknown): v is StatusId => typeof v === 'string' && STATUSES.some((s) => s.id === v);
export const roleOf = (a: AgentId): RoleId => AGENTS.find((x) => x.id === a)!.role;
export const agentLabel = (a: string | null | undefined): string => AGENTS.find((x) => x.id === a)?.label ?? (a || '—');
export const statusInfo = (s: StatusId) => STATUSES.find((x) => x.id === s)!;
