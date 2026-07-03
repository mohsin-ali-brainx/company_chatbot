# Git Workflow & Command Reference

A practical git cheat-sheet for the `company-chatbot-ai` workspace. It covers the
everyday flow (branch → commit → push → PR) plus the situations that trip people up
(merge conflicts, rebasing, undoing, stashing).

> **Layout note.** `company-chatbot-frontend/` and `company-chatbot-backend/` are two
> **independent** apps. If you keep them as **separate repos**, run every command from
> inside the app folder you mean to touch. If you keep them as **one repo** rooted at
> `company-chatbot-ai/`, run commands from the root. Pick one model and be consistent —
> the commands below are identical either way; only your working directory changes.

---

## 0. First-time setup

```bash
# Identify yourself (once per machine)
git config --global user.name  "Your Name"
git config --global user.email "you@brainxtech.com"

# Sensible defaults
git config --global init.defaultBranch main
git config --global pull.rebase true          # rebase instead of merge on pull
git config --global push.autoSetupRemote true # `git push` sets upstream automatically
```

### Initialize a new repo

```bash
cd company-chatbot-backend      # or company-chatbot-frontend
git init
git add .
git commit -m "chore: initial commit"
git branch -M main
git remote add origin git@github.com:<org>/company-chatbot-backend.git
git push -u origin main
```

> Confirm `.env` and other secret files are git-ignored **before** the first `git add`.
> Check with `git status` — nothing under `.env*` (except `.env.example`) should appear.

---

## 1. Everyday flow

```bash
git status                      # what's changed / staged / untracked
git pull                        # get latest from remote (rebases, per config above)

# ...make your edits...

git add <file> ...              # stage specific files
git add -A                      # stage everything (new, modified, deleted)
git commit -m "feat: add X"     # commit staged changes
git push                        # publish to remote
```

Quick inspection:

```bash
git diff                        # unstaged changes
git diff --staged               # staged changes (what will commit)
git log --oneline --graph --decorate --all   # visual history
git show <commit>               # full detail of one commit
```

---

## 2. Branches

```bash
git branch                      # list local branches (current has *)
git branch -a                   # include remote-tracking branches

# Create + switch (modern)
git switch -c feature/widget-theming    # create and check out
git switch main                          # switch to existing
git switch -                             # switch to previous branch

# Classic equivalent (still works)
git checkout -b feature/widget-theming
git checkout main
```

**Naming convention:** `feature/…`, `fix/…`, `chore/…`, `refactor/…` (e.g.
`feature/analytics-export`, `fix/sse-abort-leak`).

```bash
# Push a new branch and set its upstream
git push -u origin feature/widget-theming

# Delete a branch
git branch -d feature/widget-theming     # local, safe (only if merged)
git branch -D feature/widget-theming     # local, force
git push origin --delete feature/widget-theming   # remote
```

---

## 3. Keeping a branch up to date

Two ways to fold `main`'s latest into your feature branch. **Rebase** for a clean,
linear history (preferred for un-shared branches); **merge** when the branch is shared
and you don't want to rewrite history.

```bash
# Rebase your branch onto the latest main
git switch feature/widget-theming
git fetch origin
git rebase origin/main
# ...resolve any conflicts (see §5), then:
git push --force-with-lease      # history was rewritten -> force push (safely)
```

```bash
# OR merge main into your branch
git switch feature/widget-theming
git fetch origin
git merge origin/main
git push
```

> Use `--force-with-lease`, never bare `--force` — it refuses to clobber commits
> someone else pushed that you haven't seen.

---

## 4. Merging a finished branch

Prefer merging via a **Pull Request** on GitHub (review + CI). To merge locally:

```bash
git switch main
git pull
git merge --no-ff feature/widget-theming   # keeps a merge commit for traceability
git push
git branch -d feature/widget-theming        # clean up
```

### Pull requests with the `gh` CLI

```bash
gh pr create --base main --head feature/widget-theming \
  --title "Widget theming" --body "Adds per-company theme controls."
gh pr status                     # your PRs and their checks
gh pr checkout <number>          # check out someone's PR locally to review
gh pr merge <number> --squash    # squash-merge and delete the branch
```

---

## 5. Merge conflicts

A conflict happens when the same lines changed on both sides. Git pauses and marks the
files. Resolve them, then continue.

```bash
git status                       # lists files "both modified"
```

Open each conflicted file — you'll see markers:

```text
<<<<<<< HEAD
your current branch's version
=======
the incoming version (from main / the branch you merged)
>>>>>>> origin/main
```

Edit the file to the correct final result, **delete all three markers**
(`<<<<<<<`, `=======`, `>>>>>>>`), then:

```bash
git add <resolved-file>          # mark it resolved

# If you were MERGING:
git merge --continue             # (or: git commit)

# If you were REBASING:
git rebase --continue            # repeat per commit that conflicts

# Bail out and return to the pre-op state:
git merge --abort
git rebase --abort
```

Helpful during conflicts:

```bash
git diff                                 # see remaining conflict hunks
git checkout --ours   <file>             # take your side wholesale
git checkout --theirs <file>             # take incoming side wholesale
git mergetool                            # open your configured merge tool
```

> Tip: conflicts are much smaller and rarer if you rebase/merge `main` into your branch
> **often** (§3) rather than letting it drift for days.

---

## 6. Stashing (park work without committing)

```bash
git stash push -m "wip: settings form"   # shelve tracked changes
git stash -u                              # also include untracked files
git stash list                            # see stashes
git stash pop                             # re-apply most recent and drop it
git stash apply stash@{1}                 # re-apply a specific one, keep it
git stash drop stash@{0}                  # delete one
git stash clear                           # delete all
```

Useful when you need to `git pull` or switch branches but aren't ready to commit.

---

## 7. Undoing things

```bash
# Unstage a file (keep the edits)
git restore --staged <file>

# Discard uncommitted changes to a file (DESTRUCTIVE)
git restore <file>

# Amend the last commit (message and/or newly staged files)
git commit --amend -m "better message"          # only before pushing!

# Undo the last commit but KEEP the changes staged
git reset --soft HEAD~1

# Undo the last commit and UNSTAGE the changes (keep them in the working tree)
git reset --mixed HEAD~1          # (default)

# Nuke the last commit AND its changes (DESTRUCTIVE)
git reset --hard HEAD~1

# Safely undo a pushed commit by adding an inverse commit
git revert <commit>               # good for shared/main branches
```

`git reflog` is your safety net — it records where `HEAD` has been, so you can recover
"lost" commits after a bad reset:

```bash
git reflog
git reset --hard <sha-from-reflog>
```

---

## 8. Syncing with the remote

```bash
git fetch origin                 # download refs, don't touch your files
git pull                         # fetch + integrate (rebase, per config)
git pull --no-rebase             # force a merge-style pull this once
git remote -v                    # list configured remotes
git remote set-url origin <url>  # change the remote URL
```

---

## 9. Handy extras

```bash
git blame <file>                 # who last changed each line
git log -p <file>                # history of one file with diffs
git log --oneline --author="Mohsin"     # filter by author
git clean -nd                    # PREVIEW deleting untracked files/dirs
git clean -fd                    # actually delete them (DESTRUCTIVE)
git tag -a v1.0.0 -m "Release 1.0.0" && git push origin v1.0.0
git cherry-pick <commit>         # copy a single commit onto the current branch
```

---

## Commit message convention

Use [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(<optional scope>): <short summary>

<optional body — the why, not the what>
```

Types: `feat`, `fix`, `chore`, `refactor`, `docs`, `test`, `perf`, `style`, `ci`.

Examples:

```
feat(chat): stream assistant tokens over SSE
fix(auth): clear stale token on 401 from /auth/me
docs: add git workflow reference
```

---

## Golden rules

1. **Never commit secrets.** `.env` files are git-ignored — keep it that way; commit
   only `.env.example`.
2. **Pull before you push.** Avoids avoidable conflicts.
3. **Force-push only with `--force-with-lease`,** and only on your own branches.
4. **`--hard` reset and `clean -fd` are irreversible** for uncommitted work — preview
   first (`git clean -nd`).
5. **Small, focused commits** with clear messages beat one giant "misc changes" commit.