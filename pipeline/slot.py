#!/usr/bin/env python3
"""Which slot should this run make? Prints "<id> <kind>" (id = YYYY-MM-DD-HHMM in India time) or nothing.

    python3 pipeline/slot.py            the next slot starting within its lead time (lead_hours in brand.json,
                                        default 3; the story has 5: GitHub renders it on the CPU) or up to 90 minutes late
                                        that has no entry in data/history.json yet
    python3 pipeline/slot.py --any      the next slot without an entry, however far ahead (manual runs)
    python3 pipeline/slot.py --ready [ID]   a slot whose video was made outside the daily run (its entry has
                                        "status": "ready"), due within 5.5 hours or up to 3 hours late; with ID, that
                                        slot if it is ready, whatever its time (post.yml)

GitHub runs the workflow every 30 minutes but delays or drops scheduled runs, so every slot gets several chances;
a run with nothing to do stops here.
"""
import datetime as dt, json, os, sys
from zoneinfo import ZoneInfo

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def slots(now, days=2):
    brand = json.load(open(os.path.join(ROOT, 'brand', 'brand.json')))
    tz = ZoneInfo(brand['timezone'])
    local = now.astimezone(tz)
    for d in range(-1, days):
        day = (local + dt.timedelta(days=d)).date()
        for s in brand['slots']:
            h, m = map(int, s['time'].split(':'))
            at = dt.datetime(day.year, day.month, day.day, h, m, tzinfo=tz)
            yield at, f'{day.isoformat()}-{h:02d}{m:02d}', s['type'], s.get('lead_hours', 3)


def taken():
    p = os.path.join(ROOT, 'data', 'history.json')
    return {h['id'] for h in json.load(open(p))} if os.path.exists(p) else set()


def ready(now, want=None):
    p = os.path.join(ROOT, 'data', 'history.json')
    hist = json.load(open(p)) if os.path.exists(p) else []
    tz = ZoneInfo(json.load(open(os.path.join(ROOT, 'brand', 'brand.json')))['timezone'])
    for h in sorted(hist, key=lambda h: h['id']):
        if h.get('status') != 'ready':
            continue
        if want:
            if h['id'] == want:
                return h['id']
            continue
        d, hm = h['id'][:10], h['id'][11:15]
        at = dt.datetime.fromisoformat(f'{d}T{hm[:2]}:{hm[2:]}:00').replace(tzinfo=tz)
        if -3 <= (at - now).total_seconds() / 3600 <= 5.5:
            return h['id']
    return None


def main():
    now = dt.datetime.now(dt.timezone.utc)
    if '--ready' in sys.argv:
        rest = sys.argv[sys.argv.index('--ready') + 1:]
        sid = ready(now, rest[0] if rest else None)
        if sid:
            print(sid)
        return
    done = taken()
    anyslot = '--any' in sys.argv
    for at, sid, kind, lead in sorted(slots(now)):
        if sid in done:
            continue
        ahead = (at - now).total_seconds() / 3600
        if anyslot and ahead > -1.5:
            print(sid, kind); return
        if -1.5 <= ahead <= lead:
            print(sid, kind); return


if __name__ == '__main__':
    main()
