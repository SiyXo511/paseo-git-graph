# Branch History Filter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a read-only branch selector that displays the history reachable from `All branches`, one local branch, or one remote branch.

**Architecture:** The page RPC carries an optional validated branch ref and binds it into the pagination cursor. The client keeps the selection in panel state, reloads from page one on change, and exposes the available branches through a host modal.

**Tech Stack:** TypeScript, React Native, Zod, Paseo plugin RPC/client API, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-02-branch-history-filter-design.md`

## Global Constraints

- The plugin must remain read-only: no checkout, create, delete, merge, fetch, reset, or push operation from the UI.
- `All branches` must preserve the existing `git log --all` behavior.
- A selected branch must change the Git revision used for the log, not just filter rows in the client.
- Pagination cursors must be bound to both the selected ref and repository fingerprint.
- Typecheck and all tests must pass.

## Review Focus

- A disposed branch must produce a visible error and must not be passed to Git.
- A cursor issued for one branch must never continue another branch's history.
- A remote branch selection must traverse the same commit history as its remote ref.
- Switching away from the current branch must hide the working-tree row.
- A selector opening inside a narrow workspace panel must remain contained and scrollable.

---

### Task 1: Server-side branch selection and cursor binding

**Files:**
- Modify: `shared/git-graph.ts`
- Modify: `server/git-graph.ts`
- Test: `tests/git-graph-contract.test.ts`
- Test: `tests/git-graph-server.test.ts`

**Interfaces:**
- Produces: `graphPageRpc.input` accepts `ref?: string`.
- Produces: `CursorData` becomes `{ offset: number; fingerprint: string; ref: string | null }`.
- Produces: `loadGraphPage({ directory, cursor?, ref?, limit })` validates `ref` against current local/remote refs and logs either `--all` or the selected ref's commit hash.

- [ ] **Step 1: Extend the contract test**

Add assertions that `{ directory, limit: 200, ref: "feature" }` parses with the ref preserved and that `ref: ""` is rejected.

- [ ] **Step 2: Run the contract test and verify it fails**

Run: `npm test -- --reporter=dot tests/git-graph-contract.test.ts`

Expected: FAIL because the RPC schema strips or rejects `ref` according to the current contract.

- [ ] **Step 3: Add `ref` to the RPC input schema**

Use `ref: z.string().min(1).max(255).optional()`.

- [ ] **Step 4: Add server history tests**

Create a repository where `main` and `feature` have branch-only commits. Assert:

- no `ref` returns both branch-only commits;
- `ref: "main"` excludes the feature-only commit;
- `ref: "feature"` excludes the main-only commit;
- `refs/remotes/origin/feature` can be selected as `origin/feature`;
- `ref: "missing"` returns an empty page with an error.

- [ ] **Step 5: Run the server tests and verify the new cases fail**

Run: `npm test -- --reporter=dot tests/git-graph-server.test.ts`

Expected: FAIL because `loadGraphPage` ignores `ref` and still uses `--all`.

- [ ] **Step 6: Implement validated revision selection**

Read branch refs first. When `input.ref` is present, find an exact local or remote ref name, reject when absent, and pass that ref's 40-character commit hash to `git log`. Pass `--all` when `input.ref` is absent.

- [ ] **Step 7: Bind the selection into the cursor**

Store `ref: input.ref ?? null` in `encodeCursor`, require and return `ref` from `decodeCursor`, and reject a cursor whose stored selection differs from the current request.

- [ ] **Step 8: Add a cursor-crossing test**

Request one commit from `feature`, then reuse its cursor with `ref: "main"`. Expected: an empty page whose error mentions a changed branch or selection.

- [ ] **Step 9: Run focused and complete verification**

Run: `npm test -- --reporter=dot tests/git-graph-contract.test.ts tests/git-graph-server.test.ts`

Run: `npm run typecheck`

Expected: all focused tests and typecheck pass.

- [ ] **Step 10: Commit Task 1**

```bash
git add shared/git-graph.ts server/git-graph.ts tests/git-graph-contract.test.ts tests/git-graph-server.test.ts
git commit -m "feat: filter graph history by branch"
```

### Task 2: Branch selector and panel state

**Files:**
- Create: `client/branch-options.ts`
- Create: `client/branch-picker.tsx`
- Test: `tests/branch-options.test.ts`
- Modify: `client/git-graph-panel.tsx`
- Modify: `client/graph-rows.ts`

**Interfaces:**
- Produces: `buildBranchOptions(refs: GitRef[]): { local: BranchOption[]; remote: BranchOption[] }`.
- Produces: `BranchOption = { label: string; value: string; kind: "local" | "remote"; current: boolean }`.
- Produces: `BranchPicker` props `{ refs, selectedRef, currentBranch, open, onOpenChange, onSelect, theme }`.
- Consumes: Task 1's optional `ref` RPC input.

- [ ] **Step 1: Write failing branch-option tests**

Assert that tags are omitted, local and remote branches are available as exact full ref values, the current local branch is marked, and each group is alphabetically sorted.

- [ ] **Step 2: Run the branch-option test and verify it fails**

Run: `npm test -- --reporter=dot tests/branch-options.test.ts`

Expected: FAIL because `buildBranchOptions` does not exist.

- [ ] **Step 3: Implement `buildBranchOptions`**

Filter `refs` to `local` and `remote`, map their `name` to `value`, and sort by `label.localeCompare`.

- [ ] **Step 4: Build the branch picker**

Use the host `Modal`, `ScrollView`, and React Native pressable rows. Always include `All branches`; render `LOCAL` and `REMOTE` sections; show a check mark for the selected item and a subtle `current` marker for HEAD's branch. Close before invoking `onSelect`.

- [ ] **Step 5: Extend client rows for working-tree visibility**

Add a `showWorkingTree` argument to `toDisplayRows`, defaulting to `true`. Add a test proving that a dirty working tree is omitted when it is false.

- [ ] **Step 6: Run the row test and verify it fails**

Run: `npm test -- --reporter=dot tests/graph-rows.test.ts`

Expected: FAIL because `toDisplayRows` always prepends a dirty working tree.

- [ ] **Step 7: Implement working-tree visibility**

Return the commit rows immediately when `workingTree` is null or `showWorkingTree` is false.

- [ ] **Step 8: Wire selection into the panel**

Keep `selectedRef: string | null` in state and render the picker in the top toolbar. On selection, increment the request generation, close commit/patch detail, set the ref, and request page one with that exact ref. Refresh and load-more must use the same selected ref. Reset to `All branches` when the workspace directory changes.

- [ ] **Step 9: Apply working-tree semantics**

Call `toDisplayRows` with `showWorkingTree = selectedRef === null || selectedRef === state.head.branch`. Keep the picker visible when a reload fails so the user can choose another history.

- [ ] **Step 10: Run client verification**

Run: `npm test -- --reporter=dot tests/branch-options.test.ts tests/graph-rows.test.ts tests/graph-paging.test.ts`

Run: `npm run typecheck`

Expected: all tests and typecheck pass.

- [ ] **Step 11: Commit Task 2**

```bash
git add client/branch-options.ts client/branch-picker.tsx client/git-graph-panel.tsx client/graph-rows.ts tests/branch-options.test.ts tests/graph-rows.test.ts
git commit -m "feat: add read-only branch history picker"
```

### Task 3: End-to-end verification and release state

**Files:**
- Modify: `README.md` if the user-facing feature list needs the branch selector.
- Modify: `docs/implementation/2026-10-18-connected-git-lanes.md` with a short implementation note.

**Interfaces:**
- Consumes: Task 1 and Task 2 behavior only.

- [ ] **Step 1: Run complete verification**

Run: `npm run typecheck`

Run: `npm test -- --reporter=dot`

Expected: typecheck exits 0 and all test files pass.

- [ ] **Step 2: Reload the installed plugin**

Run: `/Applications/Paseo.app/Contents/Resources/bin/paseo plugin reload paseo-git-graph`

Expected: reload succeeds.

- [ ] **Step 3: Verify in Paseo**

Open Git Graph in a repository with multiple branches. Confirm that the picker offers `All branches`, local branches, and remote branches; switch to a branch with branch-only commits; verify the excluded commits disappear; open a commit and a patch; reopen the sidebar and resize it to confirm the selector remains contained.

- [ ] **Step 4: Capture a current screenshot**

Save the actual Paseo view under `assets/` only if it is suitable for the public README; otherwise keep a temporary verification screenshot.

- [ ] **Step 5: Commit final documentation or release-state changes**

```bash
git add README.md docs/implementation/2026-10-18-connected-git-lanes.md assets
git commit -m "docs: describe branch history filtering"
```
