---
name: feedback_drafts_all_categories
description: All expense categories should support Save as Draft, not just Material entries
type: feedback
---

When adding functionality to one category/type, apply it consistently to ALL categories unless there's an explicit business reason not to. Don't create arbitrary restrictions based on technical implementation details (e.g., only Material had isDraft in the DB schema, so drafts were limited to Material only).

**Why:** The user pointed out that limiting "Save as Draft" to Material entries made no sense from a business perspective. Users should be able to save any expense as a draft regardless of category.

**How to apply:** When building features that span multiple entry types or categories, always ask "does this make sense to limit to one type?" If the answer is "only because the schema doesn't support it yet," then update the schema rather than shipping the limitation.
