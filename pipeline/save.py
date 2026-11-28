#!/usr/bin/env python3
"""Saves one slot's record into data/ on main, on top of the newest main, and pushes (GitHub Actions only).

    python3 pipeline/save.py --id 2026-11-28-0800 --msg "video: 2026-11-28-0800 (game)"
    python3 pipeline/save.py --id 2026-11-28-0800 --msg "posted: 2026-11-28-0800" --posted out/2026-11-28-0800/posted.json

What it applies (each read from out/<id>/, so nothing is lost when the checkout is reset):
  record.json   -> data/reels/<id>.json                    (written by daily.py)
  entry.json    -> data/history.json, the entry for <id>    (written by daily.py; test runs have none)
  --posted file -> data/posts/<id>.json and the entry's posted/status   (written by post.py)

Why: two jobs write data/history.json (a make job adds its slot, a post job marks its slot posted), and a post job
checks out main hours before it posts. Editing a stale copy and rebasing clashed (the song test of 2026-11-27 lost
its record to a same-id clash), so each try starts from the newest main, applies the changes again, and pushes.
"""
import argparse, json, os, subprocess, sys, time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def git(*args, check=True):
    return subprocess.run(['git', *args], cwd=ROOT, check=check, capture_output=True, text=True)


def load(path, default):
    return json.load(open(path)) if os.path.exists(path) else default


def dump(obj, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    json.dump(obj, open(path, 'w'), indent=1, ensure_ascii=False)


def apply(sid, posted_path):
    odir = os.path.join(ROOT, 'out', sid)
    rec = load(os.path.join(odir, 'record.json'), None)
    if rec is not None:
        dump(rec, os.path.join(ROOT, 'data', 'reels', f'{sid}.json'))
    hp = os.path.join(ROOT, 'data', 'history.json')
    hist = load(hp, [])
    entry = load(os.path.join(odir, 'entry.json'), None)
    if entry is not None:
        old = next((h for h in hist if h['id'] == sid), None)
        if old is None:
            hist.append(entry)
        else:
            old.update(entry)
    if posted_path:
        # the first post of a platform stays the record: a later run never overwrites it (2026-11-28 a duplicate did)
        pp = os.path.join(ROOT, 'data', 'posts', f'{sid}.json')
        posted = load(pp, {})
        for k, v in load(posted_path, {}).items():
            if not (isinstance(posted.get(k), dict) and posted[k].get('id')):
                posted[k] = v
        dump(posted, pp)
        for h in hist:
            if h['id'] == sid:
                h['posted'] = {k: v.get('url') or ('FAILED: ' + v.get('error', '')) for k, v in posted.items()}
                h['status'] = 'posted' if posted and all(v.get('url') for v in posted.values()) else 'post-failed'
    if entry is not None or posted_path:
        dump(hist, hp)


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--id', required=True); a.add_argument('--msg', required=True); a.add_argument('--posted')
    o = a.parse_args()
    posted = os.path.abspath(o.posted) if o.posted else None
    for n in range(6):
        git('fetch', '-q', 'origin', '+refs/heads/main:refs/remotes/origin/main')
        git('reset', '-q', '--hard', 'origin/main')   # out/ is ignored by git, so the slot's files stay
        apply(o.id, posted)
        git('add', 'data/')
        if git('diff', '--cached', '--quiet', check=False).returncode == 0:
            print('nothing to save')
            return
        git('commit', '-qm', o.msg)
        r = git('push', '-q', 'origin', 'HEAD:main', check=False)
        if r.returncode == 0:
            print(f'saved {o.id}')
            return
        print(f'push {n + 1} refused, trying again on the newest main: {r.stderr.strip()[:200]}', file=sys.stderr)
        time.sleep(5 + 10 * n)
    sys.exit('could not save the record after 6 tries')


if __name__ == '__main__':
    main()
