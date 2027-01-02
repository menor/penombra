---
name: yo-implement
description: "Implement a piece of work based on a spec or set of tickets, on its own branch from main, ending in a draft pull request."
disable-model-invocation: true
---

Implement the work described by the user in the spec or tickets.

If the user passes a ticket reference, fetch it from the issue tracker and state its title before starting. If the reference is ambiguous, ask.

Work in the ticket's own git worktree. Other sessions share the main checkout, so never switch its branch. If you are already in the ticket's worktree, stay there. If `git worktree list` shows one, enter it. Otherwise create it from the repo root:

```bash
branch=$(gh issue develop <N> --base main | grep -oE '[^/]+$')
git fetch origin
git worktree add .claude/worktrees/<N> "$branch"
```

Use another base only when the user names one, or when the ticket depends on a branch that has not merged yet. If the branch already exists, skip `gh issue develop` and add the worktree from it.

Enter the worktree: call the EnterWorktree tool with its `path` if you have that tool, or `cd` into it. Run `pnpm install`. Edit only files under the worktree. Never work on `main` (`docs/adr/0001-github-flow-squash-merge.md`).

Take the test seams from the ticket or from its parent spec's testing decisions. They count as agreed: do not ask the user to confirm them again. Call the Skill tool with "mattpocock-skills:tdd" at those seams.

If the spec agrees no seam for this work, such as tooling or config, write no unit tests. Verify with recorded evidence instead: commands, their output and timings. Name that evidence in the pull request.

Run typechecking regularly, single test files regularly, and the full check (`pnpm check`) once at the end.

Run `pnpm check` alone: never beside an image build, `pnpm stack:up`, a catalogue import or another test run. If a test times out, wait until the machine is idle, then run `pnpm check` again. If it fails again, treat it as a real failure and look for a bug in the change.

Commit your work following `.agents/skills/yo-commit/SKILL.md`.

Then call the Skill tool with "mattpocock-skills:code-review", with the base branch as the fixed point. It reviews committed work only, which is why the commit comes first. Fix what it finds and commit the fixes the same way.

Finish by opening a draft pull request following `.agents/skills/yo-pr/SKILL.md`. Report its link. Also give the command that removes the worktree after the merge: `git worktree remove .claude/worktrees/<N>`.

If a criterion can only pass after the merge, name it and give `gh issue reopen <N>`, to run right after the merge. When the user reports the merge, run it yourself if the ticket is closed, then check the criterion. Close the ticket once it passes.
