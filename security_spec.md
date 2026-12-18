# BoardBeacon Security Specification

## 1. Data Invariants
1. **Strict Ownership & Email Verification**: All reads and writes to user data (`/users/{userId}`, `/users/{userId}/private/{docId}`, `/users/{userId}/progress/{docId}`, `/users/{userId}/matches/{matchId}`) require `request.auth != null`, `request.auth.token.email_verified == true`, and `request.auth.uid == userId`.
2. **PII Isolation**: User email addresses are stored exclusively in `/users/{userId}/private/account`, never in `/leaderboard/{userId}` or `/users/{userId}/progress/state`.
3. **Immutable Ownership & Timestamps**: `uid` and `createdAt` cannot be modified after creation; `createdAt` and `updatedAt` must equal `request.time`.
4. **Role Hardening**: `/users/{userId}.role` is strictly fixed to `'player'` on create and immutable on update.
5. **Master Gate**: Subcollections (`private`, `progress`, `matches`) verify parent `/users/{userId}` exists and belongs to `request.auth.uid` on single-document operations (`get`, `create`, `update`, `delete`).
6. **Bounded Strings & Arrays**: Every string and array field enforces explicit `.size()` bounds; no arbitrary ghost fields are permitted (`hasOnly()`).
7. **Secure List Queries**: `matches` list queries require `resource.data.uid == request.auth.uid`; `leaderboard` list queries require `resource.data.isPublic == true`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated Write**: Writing `/users/user123` with `request.auth == null` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: Writing `/users/user123/progress/state` with `email_verified == false` -> `PERMISSION_DENIED`.
3. **Cross-User Read (PII Leak)**: User A reading `/users/userB/private/account` -> `PERMISSION_DENIED`.
4. **Cross-User Write**: User A updating `/users/userB/progress/state` -> `PERMISSION_DENIED`.
5. **Identity Spoofing**: User A creating `/users/userA/matches/m1` with `uid: "userB"` -> `PERMISSION_DENIED`.
6. **Self-Assigned Admin Role**: Creating `/users/userA` with `role: "admin"` -> `PERMISSION_DENIED`.
7. **Shadow / Ghost Field Injection**: Updating `/users/userA/progress/state` with extra key `isAdmin: true` -> `PERMISSION_DENIED`.
8. **ID Poisoning**: Writing `/users/userA/matches/invalid$id!` or a 200-char ID -> `PERMISSION_DENIED`.
9. **Resource Exhaustion (1MB String)**: Writing `/users/userA/progress/state` with `username` length > 32 -> `PERMISSION_DENIED`.
10. **Client Timestamp Forgery**: Creating `/users/userA/matches/m1` with client-supplied `createdAt != request.time` -> `PERMISSION_DENIED`.
11. **Unbounded Array Attack**: Writing `completedChallengeIds` with > 500 elements -> `PERMISSION_DENIED`.
12. **PII Injection on Public Leaderboard**: Writing `/leaderboard/userA` with an `email` field -> `PERMISSION_DENIED`.

## 3. Referral System Invariants
1. **No Code Enumeration**: `/referralCodes/{code}` allows `get` only for verified signed-in users (`allow list: if false`).
2. **Owner-Bound Referral Codes**: Only the verified owner can create, update (`ownerName`, `updatedAt`), or delete their `/referralCodes/{code}` document.
3. **One Referral Per New User**: `/referrals/{referredUid}` is keyed by the new user's UID; `allow delete` is disabled so rewards cannot be reset and re-claimed.
4. **No Self-Referral & Code Cross-Check**: Creating `/referrals/{referredUid}` requires `exists(/referralCodes/{code})`, `get(/referralCodes/{code}).data.ownerUid == incoming().referrerUid`, and `incoming().referrerUid != request.auth.uid`.
5. **Fixed Reward Amounts**: Rules strictly enforce `referrerCoins == 100` and `referredCoins == 50`.
6. **Single Claim Transition**: Only the referrer (`existing().referrerUid == request.auth.uid`) may update `/referrals/{referredUid}`, and only to change `referrerClaimed` from `false` to `true` alongside `updatedAt == request.time`.
7. **Scoped Referral Queries**: `allow list` on `/referrals` requires `resource.data.referrerUid == request.auth.uid || resource.data.referredUid == request.auth.uid`.

