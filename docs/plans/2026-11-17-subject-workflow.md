# Subject workflow implementation ledger
Spec: approved conversation plan dated 2026-11-17 (three subject cards, statuses incl no homework, per-subject notes/tags, recent seven teaching records within 30 days, complete controls, system/light/dark theme).
Baseline: 7cb54f8; backup-before-subject-redesign-20261117 pushed before implementation. Baseline suite 120/120.
Tasks: 1 subject data/domain + template/weekly compatibility; 2 recording cards and preview; 3 current/recent AI context and personalized suggestions; 4 theme and responsive UI; 5 regression/review/live verification/deploy.
Pre-flight: 1 -> 2,3 needs shared SubjectCheck optional fields and parent-safe normalization; 1 -> weekly needs cleaning and fingerprint inclusion. 4 theme optional settings must validate old data.
Ruling: use existing SubjectCheck with homeworkStatus and learningNote, reuse details for tags; derive parent-effective records to suppress legacy per-subject checks when new fields exist, leave raw records intact — protects existing history.
Ruling: cloud skill scripts unavailable as filesystem executables; use this checked-in ledger and normal git/test commands. Local AGENTS allows delegation only on explicit user request, so final branch review will be a separate self-review — lacks independent reviewer.
Ruling: implementation and publication already authorized, worktree created without another permission question per developer instructions; source at /workspace/subject-worktree. No user data migration or new cloud storage.
Task 1: complete — three new domain tests RED→GREEN; full suite 123/123 and build passed. Raw legacy fields preserved, effective parent observations suppress obsolete checks and global completion.
