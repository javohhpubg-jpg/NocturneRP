# Security Specification & Hardened Firestore Audit

## 1. Data Invariants
1. **Strict Ownership**: Every `Character`, `UserPersona`, `ChatSession`, and `ChatMessage` document belongs exclusively to a single verified user (`ownerId == request.auth.uid`, with `request.auth.token.email_verified == true`).
2. **Master Gate on Messages**: A `ChatMessage` in `/chats/{chatId}/messages/{messageId}` cannot exist or be read/written unless the parent `/chats/{chatId}` document exists and has `ownerId == request.auth.uid`, and `message.chatId == chatId`.
3. **Referential Integrity on Chats**: A `ChatSession` cannot be created unless its referenced `/characters/{characterId}` exists and is owned by `request.auth.uid`.
4. **Immutability**: `id`, `ownerId`, and `createdAt` (and `characterId`/`chatId`/`role` where applicable) are immutable after creation.
5. **Temporal Integrity**: `createdAt` on create and `updatedAt` on create/update must strictly equal `request.time`.
6. **Bounded Payloads**: Every string and array enforces strict `.size()` bounds and allowlist checks to prevent shadow fields and resource exhaustion.

## 2. The "Dirty Dozen" Adversarial Payloads
1. Unauthenticated read or write on `/characters/{id}` -> `PERMISSION_DENIED`
2. Cross-user read/list/update/delete on another user's `/characters/{id}` -> `PERMISSION_DENIED`
3. Identity spoofing: creating a character with `ownerId: "victim-uid"` -> `PERMISSION_DENIED`
4. Shadow field injection: creating a userPersona with an extra `isAdmin: true` or `verified: true` field -> `PERMISSION_DENIED`
5. ID poisoning: creating a document with a >128-char ID or invalid characters (`../hack`) -> `PERMISSION_DENIED`
6. Unverified email write: authenticated token with `email_verified: false` -> `PERMISSION_DENIED`
7. Client timestamp spoofing: creating a doc with `createdAt: Timestamp(2020-01-01)` instead of `request.time` -> `PERMISSION_DENIED`
8. Immutable field tampering: updating `ownerId` or `createdAt` on an existing character -> `PERMISSION_DENIED`
9. Orphaned chat creation: creating `/chats/{id}` referencing a non-existent or unowned `characterId` -> `PERMISSION_DENIED`
10. Message Master Gate bypass: writing to `/chats/{otherUserChatId}/messages/{msgId}` -> `PERMISSION_DENIED`
11. Value poisoning: setting `temperature: 99` or `tags: ["InvalidTag"]` or `role: "system"` -> `PERMISSION_DENIED`
12. Blanket list query without `ownerId == uid` filter -> `PERMISSION_DENIED`
