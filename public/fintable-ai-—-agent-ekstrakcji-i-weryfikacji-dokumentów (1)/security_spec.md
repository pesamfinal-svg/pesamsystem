# Security Specification & Red-Team Payloads

## 1. Data Invariants
1. Every `contractorTemplates/{templateId}` and `documentAudits/{auditId}` document MUST belong to an authenticated, email-verified user (`request.auth.uid == data.ownerId`).
2. `ownerId` and `createdAt` are immutable after creation; `createdAt` (on create) and `updatedAt` (on create/update) MUST equal `request.time`.
3. Document IDs (`templateId`, `auditId`) MUST match `^[a-zA-Z0-9_\\-]+$` and have length `<= 128`.
4. All strings MUST enforce bounded `.size()`, enums MUST enforce exact allowlists, and `columns` MUST be a bounded list (`<= 24` items) with native map elements rather than raw JSON strings.
5. `list` queries MUST strictly enforce `resource.data.ownerId == request.auth.uid`.

## 2. The "Dirty Dozen" Attack Payloads
1. Unauthenticated read/write to `/contractorTemplates/t1` -> `PERMISSION_DENIED`.
2. Unverified email user attempting to create `/contractorTemplates/t1` -> `PERMISSION_DENIED`.
3. Identity spoofing: User A sets `ownerId: "user_B"` on create -> `PERMISSION_DENIED`.
4. Shadow field injection: Valid payload + `isAdmin: true` -> `PERMISSION_DENIED` (`hasOnly` rejection).
5. Oversized ID poisoning: 200-char document ID or invalid characters (`../x`) -> `PERMISSION_DENIED`.
6. Timestamp tampering: Client sends `createdAt` in the past instead of `request.time` -> `PERMISSION_DENIED`.
7. Owner transfer on update: User A updates `ownerId` to `"user_B"` -> `PERMISSION_DENIED`.
8. Immutable `createdAt` modification on update -> `PERMISSION_DENIED`.
9. Unbounded array DoS: `columns` array with 50 elements (> 24 max) -> `PERMISSION_DENIED`.
10. Type poisoning on update: `sampleCount: "999"` (string instead of int) -> `PERMISSION_DENIED`.
11. Unscoped `list` query by User A attempting to read all documents without `ownerId == uid` filter -> `PERMISSION_DENIED`.
12. Invalid `mathMode` or `documentType` enum value (`"HACKED"`) -> `PERMISSION_DENIED`.
