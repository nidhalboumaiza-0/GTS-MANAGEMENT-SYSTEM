# Auth Feature

Handles staff sign-in, sign-out, and forced first-login password updates, logging authentication events to the audit trail.

## Public Entry Points (`index.ts`)
- `LoginForm`, `ChangePasswordForm`, `LogoutButton`
- `loginAction`, `changePasswordAction`, `logoutAction`
- `loginSchema`, `changePasswordSchema`, `LoginInput`, `ChangePasswordInput`

## Tables & RPCs Used
- `profiles` (reads `is_active`, `must_change_password`)
- `complete_password_change(target_user_id)` RPC (called server-side with secret key)
- `log_activity(...)` RPC (`sign_in`, `sign_out`)
