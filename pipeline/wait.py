#!/usr/bin/env python3
"""Sleeps until the slot's time (id YYYY-MM-DD-HHMM, India time). Returns at once if the time has passed."""
import datetime as dt, sys, time
from zoneinfo import ZoneInfo
d, hm = sys.argv[1][:10], sys.argv[1][11:15]
at = dt.datetime.fromisoformat(f'{d}T{hm[:2]}:{hm[2:]}:00').replace(tzinfo=ZoneInfo('Asia/Kolkata'))
left = (at - dt.datetime.now(dt.timezone.utc)).total_seconds()
print(f'slot {at.isoformat()}: {max(0, left) / 60:.0f} minutes to wait')
if left > 0:
    time.sleep(min(left, 6900))
