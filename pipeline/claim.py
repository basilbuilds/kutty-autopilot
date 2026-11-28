#!/usr/bin/env python3
"""Claims a slot on main right before posting, so each slot goes out once (GitHub Actions only).

    python3 pipeline/claim.py --id 2026-11-28-2000 --run "$GITHUB_RUN_ID"

Exit 0: this run may post (it now holds the claim, or held it already: a re-run of the same run).
Exit 3: post nothing. The slot is already posted, or another run claimed it within the last 6 hours (a post job
        runs at most 350 minutes, so an older claim belongs to a run that died).
Exit 1: the slot has no history entry, or the claim could not be saved. Post nothing; the run fails and opens an
        issue.

Why: on 2026-11-28 the 20:00 story went out twice on all four platforms. A post.yml run queued at 14:31:59Z waited
for the run ahead of it, and when it started it read data/history.json from the commit it was queued on, from
before the first run saved "posted". The claim reads the newest main at the last moment, and it is a commit pushed
to main: git refuses a push that is not on top of the newest main, so when two runs claim at once, one push fails,
that run tries again on the newest main, sees the other claim, and stops.
"""
import argparse, datetime as dt, json, os, subprocess, sys, time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STALE = dt.timedelta(hours=6)


def git(*args, check=True):
    return subprocess.run(['git', *args], cwd=ROOT, check=check, capture_output=True, text=True)


def load(path, default):
    return json.load(open(path)) if os.path.exists(path) else default


def blocker(sid, run, now):
    """Why this run must not post, or None."""
    posts = load(os.path.join(ROOT, 'data', 'posts', f'{sid}.json'), {})
    done = [k for k, v in posts.items() if isinstance(v, dict) and v.get('id')]
    if done:
        return f'already posted ({", ".join(done)})'
    hist = load(os.path.join(ROOT, 'data', 'history.json'), [])
    entry = next((h for h in hist if h['id'] == sid), None)
    if entry is None:
        print(f'{sid}: no entry in data/history.json, so nothing is posted', file=sys.stderr)
        sys.exit(1)
    if entry.get('status') == 'posted':
        return 'already posted'
    c = entry.get('claim') or {}
    if c and str(c.get('run')) != str(run):
        at = dt.datetime.fromisoformat(c['at'].replace('Z', '+00:00'))
        if now - at < STALE:
            return f'claimed by run {c["run"]} at {c["at"]}'
    return None


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--id', required=True); a.add_argument('--run', required=True)
    o = a.parse_args()
    hp = os.path.join(ROOT, 'data', 'history.json')
    for n in range(6):
        git('fetch', '-q', 'origin', '+refs/heads/main:refs/remotes/origin/main')
        git('reset', '-q', '--hard', 'origin/main')
        now = dt.datetime.now(dt.timezone.utc)
        why = blocker(o.id, o.run, now)
        if why:
            print(f'{o.id}: {why}. Not posting.')
            sys.exit(3)
        hist = load(hp, [])
        entry = next(h for h in hist if h['id'] == o.id)
        if str((entry.get('claim') or {}).get('run')) == str(o.run):
            print(f'{o.id}: this run already holds the claim')
            return
        entry['claim'] = {'run': str(o.run), 'at': now.strftime('%Y-%m-%dT%H:%M:%SZ')}
        json.dump(hist, open(hp, 'w'), indent=1, ensure_ascii=False)
        git('add', 'data/history.json')
        git('commit', '-qm', f'claim: {o.id} (run {o.run})')
        r = git('push', '-q', 'origin', 'HEAD:main', check=False)
        if r.returncode == 0:
            print(f'{o.id}: claimed by run {o.run}')
            return
        print(f'claim push {n + 1} refused, reading the newest main again: {r.stderr.strip()[:200]}', file=sys.stderr)
        time.sleep(3 + 7 * n)
    print('could not save the claim after 6 tries; posting nothing', file=sys.stderr)
    sys.exit(1)


if __name__ == '__main__':
    main()
