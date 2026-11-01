# Branch history filter for Paseo Git Graph

## Intent

Let users inspect the commit history reachable from one selected branch without
checking out that branch or changing the workspace.

## Goals

- Replace the static HEAD badge with a branch-history selector.
- Offer `All branches`, local branches, and remote branches.
- Load only commits reachable from the selected branch.
- Keep pagination, graph topology, commit details, and patches accurate after a
  selection change.
- Preserve the plugin's read-only behavior.

## Non-goals

- Checking out, creating, deleting, merging, or fetching branches.
- Filtering an already-complete graph in the client.
- Highlighting other branch history while displaying a selected branch.

## Approaches considered

1. **Server-side revision selection (selected):** use `--all` for `All
   branches`, otherwise pass the selected validated ref to `git log`. This
   keeps ancestry and pagination correct.
2. **Load everything, then filter in the client:** this cannot guarantee
   complete results when the graph is paged.
3. **Keep the full graph and emphasize one branch:** this does not satisfy the
   request to show only the selected branch's history.

## Design

The page RPC accepts an optional `ref`:

- omitted or `null`: load all refs, preserving current behavior;
- a local or remote branch ref: load the commits reachable from that ref.

The server validates the ref against the repository's current branch refs
before using it as a `git log` revision. The pagination cursor records the
selection and the repository fingerprint; a cursor from one selection or
repository state cannot be reused for another.

The top bar shows a compact, one-level branch selector. Its items are:

- `All branches`;
- local branches;
- remote branches.

Selecting an item reloads from the first page and closes any open commit detail
or patch. The current local branch remains visually distinguished.

The uncommitted-changes row is shown only for `All branches` or when the
selected branch is the current local branch. Other branch histories contain
only commits reachable from that branch.

## Failure behavior

- A branch that disappeared before the request returns an error and leaves the
  previous graph visible until the user refreshes or selects another branch.
- Invalid or untrusted revision names are rejected rather than passed to Git.
- Repository ref changes continue to invalidate continuation cursors.

## Verification

- Contract tests cover the optional ref input.
- Server tests cover all-branch history, local branch history, remote branch
  history, invalid refs, and selection-bound cursors.
- Client state tests cover selection reset and cursor reuse guards.
- Typecheck and the complete test suite must pass.
- Open the installed plugin in Paseo, switch between `All branches` and a
  non-current branch, and verify the graph, date/time, commit details, and
  sidebar-contained layout.
