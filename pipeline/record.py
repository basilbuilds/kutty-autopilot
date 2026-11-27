#!/usr/bin/env python3
"""usage: record.py <id> <posted.json>: writes what was posted into data/posts/<id>.json and data/history.json."""
import json, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sid, path = sys.argv[1], sys.argv[2]
posted = json.load(open(path)) if os.path.exists(path) else {}
os.makedirs(os.path.join(ROOT, 'data', 'posts'), exist_ok=True)
json.dump(posted, open(os.path.join(ROOT, 'data', 'posts', f'{sid}.json'), 'w'), indent=1, ensure_ascii=False)
hp = os.path.join(ROOT, 'data', 'history.json')
hist = json.load(open(hp)) if os.path.exists(hp) else []
for h in hist:
    if h['id'] == sid:
        h['posted'] = {k: v.get('url') or ('FAILED: ' + v.get('error', '')) for k, v in posted.items()}
        h['status'] = 'posted' if posted and all(v.get('url') for v in posted.values()) else 'post-failed'
json.dump(hist, open(hp, 'w'), indent=1, ensure_ascii=False)
print(json.dumps(posted, indent=1, ensure_ascii=False))
