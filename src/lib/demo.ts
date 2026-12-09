// What a /demo visitor may not do (migration 049).
//
// The database refuses these for demo users: require_permission() checks the
// first group, and the project-opening Actions start with assert_not_demo().
// The app hides the buttons for them too, so a visitor never presses something
// that can only answer with an error. Before this list existed, "Open the
// logbook" on the project overview was the first thing a visitor tried, and
// the demo looked broken.
//
// Keep it in step with require_permission() in migration 049: a key missing
// here only shows a button that fails; a key added here only hides one.

import type { AuthUser } from './types'

export const DEMO_BLOCKED_ACTIONS: ReadonlySet<string> = new Set([
  // Checked by require_permission() for demo users.
  'action_invite_member',
  'action_change_member_role',
  'action_remove_member',
  'action_create_project',
  'action_open_logbook',
  'action_set_project_vessel',
  'action_set_project_asset',
  'action_set_vessel_model',
  'action_create_finance_account',
  'action_import_transactions',
  'action_allocate_transaction',
  'action_remove_allocation',
  'action_attach_receipt',
  'action_request_release',
  // Start with assert_not_demo().
  'action_open_in_use',
  'action_open_tech_log',
])

/** True when this user is a demo visitor and the demo refuses the action. */
export const demoBlocks = (user: Pick<AuthUser, 'isDemo'> | null | undefined, actionKey: string) =>
  user?.isDemo === true && DEMO_BLOCKED_ACTIONS.has(actionKey)
