---
paths:
  - ".pipeline/state/**"
---

# Rules: Branch & PR conventions

All code-bearing work follows this branch-name format:

```
<type>/<issue-number>-<short-kebab-description>
```

## Branch prefix per label

`<type>` comes from the issue's kind label:

| Kind label | Branch prefix | Example |
|---|---|---|
| `Epic` | `feature/` | `feature/66-photos-epic` |
| `Task` | `feature/` | `feature/123-nutrition-plan-publish` |
| `Bug` | `fix/` | `fix/124-plan-detail-crash-on-empty-week` |
| `Chore` | `chore/` | `chore/127-bump-expo-sdk` |

Older branches use `refactor/` and `docs/`; the CI filters still accept
them, but new branches use the four rows above.

## Where the branch is rooted

Depends on whether the issue is part of an epic — see
[`epic-branch.md`](epic-branch.md) for the full model.

| Issue kind | Branched off | PR base |
|---|---|---|
| Standalone issue (no parent epic) | `develop` | `develop` |
| Epic issue (parent of sub-issues) | `develop` | `develop` *(opens at end of epic)* |
| Task of an epic | `feature/<epic-N>-<short>` (the epic branch) | the same epic branch |
| Release roll-up (rare) | `develop` | `main` |

## Format rules

- Short description is kebab-case, ≤60 chars, derived from the issue title.
- The issue number is **mandatory** — it's how `pr-reviewer`,
  `qa-tester`, and `notion-docs` correlate work across the lifecycle.
- The session that owns the issue creates the branch as its first step,
  in its own worktree: off `origin/develop` for standalone work, off
  `origin/<epic-branch>` for an epic task (the task session's brief
  names the epic branch). The app may cut the worktree from another
  base, so the session always creates the branch explicitly
  (`git switch -c <branch> origin/<base>`). Dev agents work on that
  branch; they don't create their own.
- Without an issue (ad-hoc spike), use `spike/<date>-<desc>` and don't
  open a PR.
- The epic branch itself is created by the epic coordinator at epic
  kickoff (not by a task session) and pushed to `origin` immediately
  so every task session can branch off `origin/<epic-branch>`.

## Validation by pr-reviewer

`pr-reviewer` validates **branch format** AND **base branch** on first
PR creation (PRs into `develop`). For task PRs into an epic branch,
which `pr-reviewer` does not see, the task session checks both before
`gh pr create`:

- Branch-name mismatch → rename the branch before opening the PR.
- Wrong base (e.g. a task PR opened against `develop` when an epic
  branch exists) → fix the base before merging.

<a id="parallel-sub-agents-one-branch-each"></a>

## Parallel sub-agents — one branch each

Parallel work runs as parallel **sessions**, one per issue or epic
task, each in its own app worktree on its own branch (an epic:
coordinator + one task session per task, see
`.claude/skills/ship-epic/SKILL.md` → "Session layout"). Never share a
checkout — commits will interleave, one will stomp the other's
`git add`, and PRs will mix unrelated diffs.

### Worktree pattern

The app creates the session's worktree when the session starts
(`use_worktree: true`). The session creates **no second worktree** —
no `.worktrees/<N>-<short>`, and no work in the main checkout. In that
worktree it creates its branch from the right base:

**Standalone issue** (no parent epic):
```
git fetch origin
git switch -c feature/123-nutrition-plan-publish origin/develop
```

**Task of epic #66** (epic branch already pushed as
`feature/66-photos-epic`):
```
git fetch origin feature/66-photos-epic
git switch -c feature/142-mobile-profile-photos origin/feature/66-photos-epic
```

The session's dev agents work in that worktree. The session pushes the
branch and opens the PR against the correct base. The app owns the
worktree and cleans it up; the session does not remove it.

### Serial dispatch

Dev agents a session runs one after another (backend finishes → web
starts) reuse that session's own working tree and branch — for a task
session, its app worktree. They never use the shared main checkout.
Each re-pulls the branch before editing.

Two dev agents writing code at the same time inside one session would
share a tree; don't do that — give the second piece its own session.

### Cross-package PRs stay on one branch

A single GitHub issue requiring backend + web + mobile changes ends up
on **one branch with one PR** — its session runs the dev agents
sequentially on that branch (see [#serial-dispatch](#serial-dispatch)).
Parallel sessions are for *different issues*, never for splitting one
issue across packages.

## One-branch-per-PR enforcement

`pr-reviewer` enforces one-branch-per-PR. If it sees commits on the
branch that don't match the PR's issue number (e.g. another sub-agent's
stray commit), it refuses to merge and returns BLOCKED with "branch
contains unrelated commits".

## Smells that break isolation

- Two sub-agents both running `git checkout <same branch>` in the same
  working tree — one of them is about to lose work.
- A sub-agent running `git stash` to make room for a parallel task —
  stash is a band-aid; the correct answer is a worktree.
- A branch with commits authored by more than one sub-agent covering
  more than one issue number — split it before opening the PR.
