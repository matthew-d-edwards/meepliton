---
name: git-workflow
description: Git and GitHub workflow for Meepliton — branching, commits, PRs, resolving conflicts. Load when helping with git tasks, especially for non-developer contributors.
user-invocable: false
---

Key conventions below (this is the full guide — no separate file).

## Branch names

| Purpose | Pattern |
|---|---|
| New game | `add-{gameid}-game` |
| Bug fix | `fix-{description}` |
| Improvement | `update-{description}` |
| Docs only | `docs-{description}` |
| Claude work | `claude/{description}-{sessionId}` |

**Never push directly to `main`.** Always branch → PR → merge.

## Daily loop

```bash
git checkout main && git pull          # start fresh
git checkout -b your-branch-name      # new branch
# ... make changes ...
git add {specific files}              # stage (not git add -A)
git commit -m "type: description"     # commit
git push -u origin your-branch-name  # push
# open PR on GitHub
```

## Commit message types

`feat` · `fix` · `refactor` · `test` · `docs` · `chore` · `design`

## PR workflow

```bash
gh pr create --title "Add Sushi Go game" --base main
gh pr checks --watch          # watch CI
gh pr merge --squash          # merge when green
```

## Recovery

```bash
# Undo last commit (keep changes)
git reset --soft HEAD~1

# Discard unstaged changes to a file
git checkout -- {file}

# See what changed
git diff
git log --oneline -10
```

## Session owner: briefing and launching agents

- **Set `model` on every Agent call** — never let it inherit the top model. Tiers (no product names here): *strongest* only for engine-core design and hidden-information/undo/determinism work; *strong reviewer* for architecture/security reviews and turning designs into implementation plans; *mid* for building from plans (UI, tests, docs, accessibility, example games, devops); *cheapest* for mechanical runs (replays, screenshots, checklists).
- **Put in every brief:** the session branch name, the exact commit trailers to copy verbatim, and "worktree agents: fetch and merge the session branch first".
- **Commit trailers:** every commit carries the required trailers; verify with `git log -n 5 --format=%B`.
- **Reports:** require the three-way split (run on real stack / unit-tested only / unverified).
