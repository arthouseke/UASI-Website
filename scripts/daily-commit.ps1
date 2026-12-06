# daily-commit.ps1 - Arthouse daily repo sync.
#
# Commits any working-tree changes and pushes them to origin/master.
# Runs via Task Scheduler ("ArthouseDailySync"); safe to run manually anytime.
#
# - Everything is staged EXCEPT the tracked graphify-out/ knowledge-graph
#   output (massive regenerated churn); that stays local-only by design.
# - A fast-forward pull is attempted first so we never clobber remote work.
# - Logs one line per run to %USERPROFILE%\arthouse-daily-commit.log (outside
#   the repo so the log never becomes part of a commit).
#
# NOTE: keep this file ASCII-only. Windows PowerShell 5.1 mis-decodes non-ASCII
# bytes (e.g. em-dashes) in UTF-8-no-BOM files and parses them as smart quotes.

$ErrorActionPreference = 'Continue'
$env:GIT_TERMINAL_PROMPT = '0'

# Derived from this script's own location (scripts/ -> repo root) so the task
# survives a machine move, a rename, or a different Windows account. A hardcoded
# absolute path is what silently broke this after the 2026-12 reformat.
$Repo = Split-Path -Parent $PSScriptRoot
$Log  = Join-Path $env:USERPROFILE 'arthouse-daily-commit.log'
$Stamp = Get-Date -Format 'yyyy-MM-dd HH:mm:ss'

function LogLine([string]$msg) {
  ("[$Stamp] $msg") | Out-File -FilePath $Log -Append -Encoding utf8
}

if (-not (Test-Path (Join-Path $Repo '.git'))) {
  LogLine "ABORT: $Repo is not a git repository"
  exit 1
}

# 1. Sync remote if it moved (fast-forward only).
& git -C $Repo pull --ff-only origin master 2>&1 | Out-Null
if ($LASTEXITCODE -ne 0) {
  LogLine "pull --ff-only failed (exit $LASTEXITCODE) - continuing with local state"
}

# 2. Stage everything except graphify-out.
& git -C $Repo add -A -- . ':(exclude)graphify-out' 2>&1 | Out-Null

# 3. Nothing staged? Nothing to do.
& git -C $Repo diff --cached --quiet
if ($LASTEXITCODE -eq 0) {
  LogLine 'no changes to commit - skipped'
  exit 0
}

# 4. Commit.
$Day = Get-Date -Format 'yyyy-MM-dd'
$Msg = "chore: daily snapshot $Day"
& git -C $Repo commit -m $Msg 2>&1 | Out-Null
if ($LASTEXITCODE -ne 0) {
  LogLine "commit failed (exit $LASTEXITCODE)"
  exit 0
}

# 5. Push.
& git -C $Repo push origin master 2>&1 | Out-Null
if ($LASTEXITCODE -eq 0) {
  LogLine "committed + pushed: $Msg"
} else {
  LogLine "commit ok but push failed (exit $LASTEXITCODE) - run manually later"
}
exit 0