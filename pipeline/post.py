#!/usr/bin/env python3
"""Posts one finished video to Kutty Phonics' Instagram, Facebook Page, YouTube channel and Threads, through the
official APIs. Tokens come only from the environment (GitHub Secrets) and are never printed:
    IG_USER_ID, IG_TOKEN              Instagram (system-user token from the Pizazoo Publisher app, graph.facebook.com)
    FB_PAGE_ID, FB_PAGE_TOKEN         the Kutty Phonics Facebook Page
    YT_CLIENT_ID, YT_CLIENT_SECRET, YT_REFRESH_TOKEN   the Kutty Phonics YouTube channel
    TH_USER_ID, TH_TOKEN              Threads @kuttyphonics (60-day token; the Mac's daily run refreshes it)

    python3 pipeline/post.py --dir out/<id> --video-url https://.../<id>.mp4 [--cover-url ...] [--only instagram,youtube]

Reads <dir>/post.json (captions per platform, YouTube title, made_for_kids) and writes <dir>/posted.json with each
platform's id and link. A platform that fails does not stop the others; the exit code is 1 if any failed.

Never posts a video twice (the 20:00 story of 2026-11-28 went out twice; the workflows now claim a slot first with
claim.py). Here, before each platform:
  1. a platform that data/posts/<id>.json on the newest main already has is skipped (a re-run, a second run);
  2. the account's own posts of the last 48 hours are read, and if one has the same caption (YouTube: the same
     title), that post is recorded and nothing is uploaded. If that read fails, posting goes ahead (step 1 and the
     claim still stand).
"""
import argparse, datetime as dt, json, os, subprocess, sys, time, urllib.error, urllib.parse, urllib.request

FBG = 'https://graph.facebook.com/v27.0'
THG = 'https://graph.threads.net/v1.0'
YT = 'https://www.googleapis.com/youtube/v3'


class PostError(Exception):
    pass


def env(k):
    v = os.environ.get(k)
    if not v:
        raise PostError(f'missing secret {k}')
    return v


def req(method, url, params=None, data=None, headers=None, hide=()):
    params = dict(params or {})
    body = data
    if method == 'GET' or data is not None:
        if params:
            url += ('&' if '?' in url else '?') + urllib.parse.urlencode(params)
    else:
        body = urllib.parse.urlencode(params).encode()
    if isinstance(body, (dict, list)):
        body = json.dumps(body).encode()
        headers = {'Content-Type': 'application/json; charset=UTF-8', **(headers or {})}
    r = urllib.request.Request(url, data=body, method=method, headers=headers or {})
    try:
        with urllib.request.urlopen(r, timeout=600) as resp:
            txt = resp.read().decode() or '{}'
            return json.loads(txt), dict(resp.headers)
    except urllib.error.HTTPError as e:
        txt = e.read().decode('utf-8', 'replace')[:400]
        for s in hide:
            txt = txt.replace(s, '<hidden>')
        raise PostError(f'HTTP {e.code} {txt}') from None


def instagram(p, video_url, cover_url):
    uid, tok = env('IG_USER_ID'), env('IG_TOKEN')
    q = {'media_type': 'REELS', 'video_url': video_url, 'caption': p['instagram'], 'share_to_feed': 'true',
         'is_ai_generated': 'true', 'access_token': tok}
    if cover_url:
        q['cover_url'] = cover_url
    c = req('POST', f'{FBG}/{uid}/media', q, hide=[tok])[0]['id']
    t0 = time.time()
    while time.time() - t0 < 900:
        time.sleep(20)
        st = req('GET', f'{FBG}/{c}', {'fields': 'status_code,status', 'access_token': tok}, hide=[tok])[0]
        if st.get('status_code') == 'FINISHED':
            break
        if st.get('status_code') in ('ERROR', 'EXPIRED'):
            raise PostError(f"Instagram container {st.get('status_code')}: {st.get('status', '')}")
    else:
        raise PostError('Instagram container not ready after 15 minutes')
    mid = req('POST', f'{FBG}/{uid}/media_publish', {'creation_id': c, 'access_token': tok}, hide=[tok])[0]['id']
    info = req('GET', f'{FBG}/{mid}', {'fields': 'id,permalink', 'access_token': tok}, hide=[tok])[0]
    return {'id': mid, 'url': info.get('permalink')}


def facebook(p, mp4):
    pid, tok = env('FB_PAGE_ID'), env('FB_PAGE_TOKEN')
    vid = req('POST', f'{FBG}/{pid}/video_reels', {'upload_phase': 'start', 'access_token': tok}, hide=[tok])[0]['video_id']
    size = os.path.getsize(mp4)
    with open(mp4, 'rb') as f:
        r = req('POST', f'https://rupload.facebook.com/video-upload/v27.0/{vid}', data=f.read(),
                headers={'Authorization': f'OAuth {tok}', 'offset': '0', 'file_size': str(size),
                         'Content-Type': 'application/octet-stream'}, hide=[tok])[0]
    if not r.get('success'):
        raise PostError(f'Facebook upload failed: {r}')
    r = req('POST', f'{FBG}/{pid}/video_reels', {'upload_phase': 'finish', 'video_id': vid, 'video_state': 'PUBLISHED',
                                                 'description': p['facebook'], 'is_ai_generated': 'true', 'access_token': tok}, hide=[tok])[0]
    if not r.get('success'):
        raise PostError(f'Facebook publish failed: {r}')
    link, t0 = '', time.time()
    while time.time() - t0 < 900:
        time.sleep(15)
        info = req('GET', f'{FBG}/{vid}', {'fields': 'status,permalink_url', 'access_token': tok}, hide=[tok])[0]
        st = info.get('status') or {}
        if st.get('video_status') == 'error':
            raise PostError(f'Facebook processing error: {st}')
        link = info.get('permalink_url') or link
        if (st.get('publishing_phase') or {}).get('status') == 'complete' or st.get('video_status') == 'ready':
            break
    if link.startswith('/'):
        link = 'https://www.facebook.com' + link
    return {'id': vid, 'url': link or f'https://www.facebook.com/reel/{vid}'}


def youtube(p, mp4):
    cid, cs, rt = env('YT_CLIENT_ID'), env('YT_CLIENT_SECRET'), env('YT_REFRESH_TOKEN')
    tok = req('POST', 'https://oauth2.googleapis.com/token', {'client_id': cid, 'client_secret': cs, 'refresh_token': rt,
                                                             'grant_type': 'refresh_token'}, hide=[cs, rt])[0]['access_token']
    auth = {'Authorization': 'Bearer ' + tok}
    size = os.path.getsize(mp4)
    meta = {'snippet': {'title': p['youtube_title'][:100], 'description': p['youtube_description'][:4900], 'categoryId': '27'},
            'status': {'privacyStatus': 'public', 'selfDeclaredMadeForKids': bool(p.get('made_for_kids')),
                       'containsSyntheticMedia': True, 'embeddable': True}}
    _, h = req('POST', 'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', data=meta,
               headers={**auth, 'X-Upload-Content-Type': 'video/mp4', 'X-Upload-Content-Length': str(size)}, hide=[tok])
    loc = h.get('Location') or h.get('location')
    if not loc:
        raise PostError('YouTube gave no upload address')
    with open(mp4, 'rb') as f:
        v = req('PUT', loc, data=f.read(), headers={**auth, 'Content-Type': 'video/mp4', 'Content-Length': str(size)}, hide=[tok])[0]
    vid = v.get('id')
    if not vid:
        raise PostError(f'YouTube upload ended without an id: {str(v)[:200]}')
    t0 = time.time(); st = {}
    while time.time() - t0 < 900:
        r = req('GET', f'{YT}/videos', {'part': 'status', 'id': vid}, headers=auth, hide=[tok])[0]
        st = ((r.get('items') or [{}])[0]).get('status', {})
        if st.get('uploadStatus') in ('processed', 'rejected', 'failed', 'deleted'):
            break
        time.sleep(15)
    if st.get('uploadStatus') != 'processed':
        raise PostError(f'YouTube video {vid} not processed: {st}')
    return {'id': vid, 'url': f'https://youtube.com/shorts/{vid}', 'privacy': st.get('privacyStatus'), 'made_for_kids': st.get('madeForKids')}


def threads(p, video_url):
    uid, tok = env('TH_USER_ID'), env('TH_TOKEN')
    c = req('POST', f'{THG}/{uid}/threads', {'media_type': 'VIDEO', 'video_url': video_url, 'text': p['threads'][:500],
                                             'access_token': tok}, hide=[tok])[0]['id']
    t0 = time.time(); st = {}
    while time.time() - t0 < 900:
        time.sleep(10)
        st = req('GET', f'{THG}/{c}', {'fields': 'status,error_message', 'access_token': tok}, hide=[tok])[0]
        if st.get('status') in ('FINISHED', 'ERROR', 'EXPIRED'):
            break
    if st.get('status') != 'FINISHED':
        raise PostError(f'Threads container not ready: {st}')
    pid = req('POST', f'{THG}/{uid}/threads_publish', {'creation_id': c, 'access_token': tok}, hide=[tok])[0]['id']
    info = req('GET', f'{THG}/{pid}', {'fields': 'permalink', 'access_token': tok}, hide=[tok])[0]
    return {'id': pid, 'url': info.get('permalink', '')}


ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RECENT = dt.timedelta(hours=48)


def on_main(sid):
    """data/posts/<sid>.json on the newest main: the platforms already posted, {} if none or unreadable."""
    try:
        subprocess.run(['git', 'fetch', '-q', 'origin', '+refs/heads/main:refs/remotes/origin/main'], cwd=ROOT,
                       check=True, capture_output=True, timeout=120)
        r = subprocess.run(['git', 'show', f'origin/main:data/posts/{sid}.json'], cwd=ROOT, capture_output=True, text=True)
        rec = json.loads(r.stdout) if r.returncode == 0 else {}
    except Exception as e:
        print(f'could not read data/posts/{sid}.json on main: {e}', file=sys.stderr)
        return {}
    return {k: v for k, v in rec.items() if isinstance(v, dict) and v.get('id')}


def _when(s):
    s = s.replace('Z', '+00:00')
    if len(s) > 5 and s[-5] in '+-' and s[-3] != ':':
        s = s[:-2] + ':' + s[-2:]   # 2026-11-28T14:31:46+0000 -> +00:00
    return dt.datetime.fromisoformat(s)


def _same(a, b):
    # Threads turns the first hashtag into a topic and drops its '#', so '#' marks are ignored
    norm = lambda s: ' '.join((s or '').replace('#', '').split())
    return norm(a) == norm(b)


def already_on(plat, p):
    """The account's post from the last 48 hours with this video's caption (YouTube: title), or None."""
    since = dt.datetime.now(dt.timezone.utc) - RECENT
    if plat == 'instagram':
        uid, tok = env('IG_USER_ID'), env('IG_TOKEN')
        items = req('GET', f'{FBG}/{uid}/media', {'fields': 'id,caption,timestamp,permalink', 'limit': 15,
                                                 'access_token': tok}, hide=[tok])[0].get('data', [])
        hits = [(m['id'], m.get('permalink'), m.get('timestamp')) for m in items if _same(m.get('caption'), p['instagram'])]
    elif plat == 'facebook':
        pid, tok = env('FB_PAGE_ID'), env('FB_PAGE_TOKEN')
        items = req('GET', f'{FBG}/{pid}/video_reels', {'fields': 'id,description,created_time,permalink_url', 'limit': 15,
                                                       'access_token': tok}, hide=[tok])[0].get('data', [])
        hits = [(m['id'], m.get('permalink_url') or f"https://www.facebook.com/reel/{m['id']}", m.get('created_time'))
                for m in items if _same(m.get('description'), p['facebook'])]
    elif plat == 'threads':
        uid, tok = env('TH_USER_ID'), env('TH_TOKEN')
        items = req('GET', f'{THG}/{uid}/threads', {'fields': 'id,text,timestamp,permalink', 'limit': 15,
                                                    'access_token': tok}, hide=[tok])[0].get('data', [])
        hits = [(m['id'], m.get('permalink'), m.get('timestamp')) for m in items if _same(m.get('text'), p['threads'][:500])]
    else:
        auth = {'Authorization': 'Bearer ' + yt_token()}
        ch = req('GET', f'{YT}/channels', {'part': 'contentDetails', 'mine': 'true'}, headers=auth)[0]['items'][0]
        up = ch['contentDetails']['relatedPlaylists']['uploads']
        items = req('GET', f'{YT}/playlistItems', {'part': 'snippet', 'playlistId': up, 'maxResults': 15}, headers=auth)[0].get('items', [])
        hits = [(s['resourceId']['videoId'], f"https://youtube.com/shorts/{s['resourceId']['videoId']}", s.get('publishedAt'))
                for s in (i['snippet'] for i in items) if _same(s.get('title'), p['youtube_title'][:100])]
    for mid, url, at in hits:
        if at and _when(at) >= since:
            if plat == 'facebook' and url.startswith('/'):
                url = 'https://www.facebook.com' + url
            return {'id': mid, 'url': url, 'note': f'already on {plat} since {at}; not posted again'}
    return None


_yt = {}


def yt_token():
    if 'tok' not in _yt:
        cs, rt = env('YT_CLIENT_SECRET'), env('YT_REFRESH_TOKEN')
        _yt['tok'] = req('POST', 'https://oauth2.googleapis.com/token', {'client_id': env('YT_CLIENT_ID'), 'client_secret': cs,
                                                                        'refresh_token': rt, 'grant_type': 'refresh_token'},
                         hide=[cs, rt])[0]['access_token']
    return _yt['tok']


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--dir', required=True); a.add_argument('--video-url', required=True); a.add_argument('--cover-url')
    a.add_argument('--only', default='instagram,facebook,youtube,threads')
    a.add_argument('--id', help='slot id (default: the name of --dir)')
    o = a.parse_args()
    sid = o.id or os.path.basename(os.path.normpath(o.dir))
    p = json.load(open(os.path.join(o.dir, 'post.json')))
    mp4 = os.path.join(o.dir, 'video.mp4')
    done_path = os.path.join(o.dir, 'posted.json')
    done = json.load(open(done_path)) if os.path.exists(done_path) else {}
    failed = False
    for plat in o.only.split(','):
        if not done.get(plat, {}).get('id'):
            prev = on_main(sid).get(plat)
            if prev:
                done[plat] = prev
        if done.get(plat, {}).get('id'):
            print(f'{plat}: already posted {done[plat]["url"]}')
            json.dump(done, open(done_path, 'w'), indent=1, ensure_ascii=False)
            continue
        try:
            hit = already_on(plat, p)
        except Exception as e:   # PostError or a changed response: the claim and data/posts still guard
            hit = None
            print(f'{plat}: could not read the account\'s recent posts ({str(e)[:200]}); posting', file=sys.stderr)
        if hit:
            done[plat] = {**hit, 'at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())}
            print(f'{plat}: {hit["note"]}: {hit["url"]}')
            json.dump(done, open(done_path, 'w'), indent=1, ensure_ascii=False)
            continue
        try:
            res = {'instagram': lambda: instagram(p, o.video_url, o.cover_url), 'facebook': lambda: facebook(p, mp4),
                   'youtube': lambda: youtube(p, mp4), 'threads': lambda: threads(p, o.video_url)}[plat]()
            res['at'] = time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())
            done[plat] = res
            print(f'{plat}: {res["url"]}')
        except PostError as e:
            failed = True
            done[plat] = {'error': str(e)[:300], 'at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())}
            print(f'{plat}: FAILED {e}', file=sys.stderr)
        json.dump(done, open(done_path, 'w'), indent=1, ensure_ascii=False)
    sys.exit(1 if failed else 0)


if __name__ == '__main__':
    main()
