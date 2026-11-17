# Subject workflow implementation ledger
Spec: approved conversation plan dated 2026-11-17 (three subject cards, statuses incl no homework, per-subject notes/tags, recent seven teaching records within 30 days, complete controls, system/light/dark theme).
Baseline: 7cb54f8; backup-before-subject-redesign-20261117 pushed before implementation. Baseline suite 120/120.
Tasks: 1 subject data/domain + template/weekly compatibility; 2 recording cards and preview; 3 current/recent AI context and personalized suggestions; 4 theme and responsive UI; 5 regression/review/live verification/deploy.
Pre-flight: 1 -> 2,3 needs shared SubjectCheck optional fields and parent-safe normalization; 1 -> weekly needs cleaning and fingerprint inclusion. 4 theme optional settings must validate old data.
Ruling: use existing SubjectCheck with homeworkStatus and learningNote, reuse details for tags; derive parent-effective records to suppress legacy per-subject checks when new fields exist, leave raw records intact — protects existing history.
Ruling: cloud skill scripts unavailable as filesystem executables; use this checked-in ledger and normal git/test commands. Local AGENTS allows delegation only on explicit user request, so final branch review will be a separate self-review — lacks independent reviewer.
Ruling: implementation and publication already authorized, worktree created without another permission question per developer instructions; source at /workspace/subject-worktree. No user data migration or new cloud storage.
Task 1: complete — three new domain tests RED→GREEN; full suite 123/123 and build passed. Raw legacy fields preserved, effective parent observations suppress obsolete checks and global completion.
Task 2: complete — two new UI tests RED→GREEN, full suite 125/125. Build initially caught a union-array includes type error; fixed readonly string[] annotation. Final build rerun required before commit. Subject jump navigation and desktop preview introduced; layout styles follow Task 4.
Task 3: complete — full suite 128/128, build passed. Added recent source filtering and strict server validation, source disclosure, new subject AI fields, canonical fact coverage. Existing test confirmed mode/student/date isolation. Extra tests now cover basic-completion contradiction and theme validation.
Ruling: bound daily JSON payload increased from 24KiB to 64KiB because three 1000-char Chinese notes plus current text/recent context exceed 24KiB; client strips duplicate draft metadata. No unbounded requests.
Task 4: complete — theme settings validation RED→GREEN; system/media/explicit theme DOM test passed, full subject controls, dark surface tokens, first-paint script. Tests caught duplicate export during integration; corrected before the final suite. Final build passed.
Task 5: final suite 144/144 and Worker build passed. Five-student real-App DOM acceptance checks selection→generation→copy(no send)→manual send→next→home. Existing Playwright selectors updated for new UI; not executed (managed browser unavailable), so mobile widths/keyboard/screenshots remain unverified.
Final review: self-review per local AGENTS delegation constraint. Checked diff across data/API/UI/theme/source isolation; no Critical issues remaining after fixes.
Final: fixed legacy checks resurfacing after selecting subject tags — new marker + regression RED→GREEN.
Final: fixed raw-record preview omitting new subject notes — DOM regression RED→GREEN.
Final: fixed generic all-homework-completed claim alongside school/unknown statuses — fact regression RED→GREEN.
Final: fixed unbounded recent record summaries — size/privacy regression RED→GREEN; bounded excerpts preserve a link to full source.
Final: fixed contradictory explicit status/note without teacher hint — warning regression RED→GREEN; never silently erase inputs.
Ruling: recent source excerpts are capped (300-char text, 200-char general event, 120-char per-subject note, bounded tags) to remain within 64KiB — full source accessible by date; excerpt may omit secondary detail, so history only reduces repetition and never supplies today's facts.
Ruling: keep existing local-storage model and owner-private Sites audience; no cloud synchronization or new environment variables. Broader multi-institution permissions remain outside this incremental update.
Final: minor (deferred): browser-based contrast, soft keyboard and 360/390/430 visual checks cannot be performed in current managed environment; actual mobile visual acceptance remains open.

Final integration regression: only one verified subject must not become all homework complete — RED→GREEN; merged suite 144/144.

真实Qwen首轮两组新学科样例均返回AI，学校状态未误推断完成；发现具体笔记重复与双句号。补齐标点回归RED→GREEN，并强化保留事件原句及与当天困难对应的具体建议规则，144项测试和Worker构建通过。最终线上复测见交付消息。

最终重试策略回归：参考草稿只带观察事实，不携带固定模板建议；明确传入必须保留的学科事件原句，重试仍要求针对当天困难的行动建议。新增测试RED→GREEN，全套144项及生产构建通过。

最终原句覆盖修复：允许已记录字符顺序不变、只增加已知衔接内容的表达，拒绝新增数字、否定、范围及未知强调词，计算有界；避免尾部重复补记。首次文案仅漏观察时，其通过检查的行动建议可保留到重试结果。三项新增回归RED→GREEN，144项测试及Worker构建通过。字符校验仍不能替代老师的语义核对。
