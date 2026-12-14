---
name: yo-implement
description: "Implement a piece of work based on a spec or set of tickets, on its own branch from main, ending in a draft pull request."
disable-model-invocation: true
---

Implement the work described by the user in the spec or tickets.

If the user passes a ticket reference, fetch it from the issue tracker and state its title before starting. If the reference is ambiguous, ask.

Start on the ticket's branch. If it is already checked out, stay on it. Otherwise run `git checkout main && git pull`, then `gh issue develop <N> --checkout --base main`. Use another base only when the user names one, or when the ticket depends on a branch that has not merged yet. Never work on `main` (`docs/adr/0001-github-flow-squash-merge.md`).

Take the test seams from the ticket or from its parent spec's testing decisions. They count as agreed: do not ask the user to confirm them again. Call the Skill tool with "mattpocock-skills:tdd" at those seams.

If the spec agrees no seam for this work, such as tooling or config, write no unit tests. Verify with recorded evidence instead: commands, their output and timings. Name that evidence in the pull request.

Run typechecking regularly, single test files regularly, and the full test suite once at the end.

Commit your work following `.agents/skills/yo-commit/SKILL.md`.

Then call the Skill tool with "mattpocock-skills:code-review", with the base branch as the fixed point. It reviews committed work only, which is why the commit comes first. Fix what it finds and commit the fixes the same way.

Finish by opening a draft pull request following `.agents/skills/yo-pr/SKILL.md`. Report its link.
