# WorkSpace Pro API

Base path: `/api`. Authenticated endpoints need `Authorization: Bearer <accessToken>`. Errors have the shape
`{ "error": { "message": string, "code": string, "details"?: [{ field, message }] } }`.

Common codes: `VALIDATION_ERROR` (400), `UNAUTHORIZED` / `TOKEN_INVALID` (401), `FORBIDDEN` / `ACCOUNT_BLOCKED` / `EMAIL_NOT_VERIFIED` (403),
`NOT_FOUND` (404), `CONFLICT` (409), `PLAN_LIMIT` / `PLAN_FEATURE` (402), `RATE_LIMITED` (429), `PAYMENTS_DISABLED` / `PLAN_NOT_SYNCED` (503).

Workspace roles: **V**iewer < **M**ember < **A**dmin < **O**wner. Non-members receive 404.

## Auth & account
| Method | Path | Notes |
|---|---|---|
| GET | `/health` | DB connectivity check |
| GET | `/config` | Public: Google client ID, Razorpay key ID, payments enabled |
| POST | `/auth/signup` | `{ name, email, password }` → `{ accessToken, user }` + refresh cookie |
| POST | `/auth/login` | `{ email, password }` |
| POST | `/auth/google` | `{ credential }` (Google ID token) |
| POST | `/auth/refresh` | Uses httpOnly cookie; rotates it |
| POST | `/auth/logout` | Revokes the refresh session |
| GET | `/auth/me` | Current user + effective plan |
| POST | `/auth/verify-email` | `{ token }` |
| POST | `/auth/resend-verification` | Auth |
| POST | `/auth/forgot-password` | `{ email }` (always 200) |
| POST | `/auth/reset-password` | `{ token, password }` — revokes all sessions |
| PATCH | `/users/me` | `{ name?, bio?, avatarUrl? }` |
| POST | `/users/me/password` | `{ currentPassword?, newPassword }` — signs out other devices |
| GET / DELETE | `/users/me/sessions[/:id]` | Signed-in devices |

## Workspaces
| Method | Path | Role |
|---|---|---|
| GET / POST | `/workspaces` | Own list / create (plan limit) |
| GET / PATCH / DELETE | `/workspaces/:id` | V / A / O |
| GET | `/workspaces/:id/members` | V |
| PATCH / DELETE | `/workspaces/:id/members/:memberId` | A (only O manages admins; O untouchable) |
| POST | `/workspaces/:id/leave` | V (not O) |
| GET / POST | `/workspaces/:id/invitations` | A — `{ email, role }` (seat limit) |
| DELETE | `/workspaces/:id/invitations/:invitationId` | A |
| GET / POST | `/workspaces/:id/projects` | V / M (project limit) |
| GET | `/workspaces/:id/activity?projectId&cursor` | V |
| GET | `/workspaces/:id/analytics` | V — `advanced` is null on Free |
| GET / POST | `/workspaces/:id/chat` | V — paid plans only |

## Invitations (invitee)
| Method | Path |
|---|---|
| GET | `/invitations` — pending invitations for my email |
| GET | `/invitations/token/:token` |
| POST | `/invitations/:id/accept` · `/invitations/:id/reject` |
| POST | `/invitations/token/:token/accept` · `/reject` |

## Projects, tasks, comments, attachments
| Method | Path | Role |
|---|---|---|
| GET / PATCH / DELETE | `/projects/:id` | V / M / A |
| GET / POST | `/projects/:id/tasks?assigneeId&priority&search` | V / M |
| GET | `/tasks/mine` | Open tasks assigned to me |
| GET / PATCH / DELETE | `/tasks/:id` | V / M / M |
| POST | `/tasks/:id/move` | M — `{ status, index }` (server computes position) |
| POST | `/tasks/:id/comments` | M — `{ body }` |
| DELETE | `/tasks/:id/comments/:commentId` | author or A |
| POST | `/tasks/:id/attachments` | M — multipart field `file`, ≤10 MB, storage quota |
| GET | `/attachments/:id/download` | V |
| DELETE | `/attachments/:id` | uploader or A |

## Notifications & personal analytics
`GET /notifications[?unread=true]`, `POST /notifications/:id/read`, `POST /notifications/read-all`, `DELETE /notifications/:id`, `GET /analytics/me`.

## Billing
| Method | Path | Notes |
|---|---|---|
| GET | `/billing/plans` | Public plan catalogue |
| GET | `/billing/overview` | Plan, usage, subscription, recent payments |
| POST | `/billing/checkout` | `{ planCode, billingCycle }` → Razorpay subscription for Checkout |
| POST | `/billing/verify` | Checkout response → signature + Razorpay re-fetch → activation |
| POST | `/billing/change-plan` | Upgrade → `{ action: "CHECKOUT", checkout }`; downgrade → `{ action: "SCHEDULED" }` |
| POST | `/billing/cancel` | `{ immediately }` |
| POST | `/billing/cancel-scheduled-change` | Undo a scheduled downgrade |
| GET | `/billing/payments`, `/billing/invoices`, `/billing/invoices/:id/pdf` | History and PDF invoices |
| POST | `/webhooks/razorpay` | Raw body, `X-Razorpay-Signature`, idempotent on `X-Razorpay-Event-Id` |

## Admin (global ADMIN role)
`GET /admin/analytics` · `GET /admin/users?search&status&plan&role&verified&page` · `GET /admin/users/:id` ·
`POST /admin/users/:id/block|unblock` · `GET /admin/subscriptions?status&plan&search` · `GET /admin/transactions?status&search` ·
`GET /admin/plans` · `PATCH /admin/plans/:id` · `POST /admin/plans/sync` · `GET /admin/workspaces?search` ·
`GET /admin/activity?workspaceId&action` · `GET /admin/reports?type=users|transactions|subscriptions|workspaces&from&to` (CSV)

## Socket.IO
Connect with `auth: { token: <accessToken> }`. Client → server: `workspace:join` (ack, membership checked), `workspace:leave`,
`chat:send { workspaceId, body }` (ack), `chat:typing { workspaceId }`.
Server → client: `notification:new`, `invitation:new`, `workspace:updated|deleted|removed`, `member:added|updated|removed`,
`project:created|updated|deleted`, `task:created|updated|deleted`, `comment:created|deleted`, `attachment:created|deleted`,
`activity:new`, `chat:message`, `chat:typing`.
