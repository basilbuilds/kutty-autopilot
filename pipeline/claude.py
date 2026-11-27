"""Asks Claude Code (headless, `claude -p`) and returns its answer, or the JSON object in it.

Uses the Claude subscription through CLAUDE_CODE_OAUTH_TOKEN (made once with `claude setup-token`), so there is no
per-token bill; every call's token count goes to the run log. Claude gets no tools except Read (to look at stills).
"""
import json, os, re, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LOG = []


def ask(prompt, *, read=False, model=None, timeout=900):
    cmd = ['claude', '-p', '--output-format', 'json', '--max-turns', '30' if read else '3']
    cmd += ['--allowedTools', 'Read'] if read else ['--disallowedTools', 'Bash,Edit,Write,WebFetch,WebSearch,Read,Glob,Grep']
    if model:
        cmd += ['--model', model]
    # Claude sees only its own login: the voice keys and posting tokens are taken out of its environment
    env = {k: v for k, v in os.environ.items() if not re.search(r'API_KEY|_TOKEN|SECRET|^IG_|^FB_|^YT_|^TH_', k)}
    if os.environ.get('CLAUDE_CODE_OAUTH_TOKEN'):
        env['CLAUDE_CODE_OAUTH_TOKEN'] = os.environ['CLAUDE_CODE_OAUTH_TOKEN']
    r = subprocess.run(cmd, input=prompt, capture_output=True, text=True, cwd=ROOT, timeout=timeout, env=env)
    if r.returncode != 0:
        raise RuntimeError(f'claude failed ({r.returncode}): {(r.stderr or r.stdout)[-500:]}')
    try:
        out = json.loads(r.stdout)
    except json.JSONDecodeError:
        raise RuntimeError(f'claude gave no JSON envelope: {r.stdout[-300:]}')
    u = out.get('usage') or {}
    LOG.append({'in': u.get('input_tokens'), 'cache_read': u.get('cache_read_input_tokens'), 'out': u.get('output_tokens'),
                'cost_equiv_usd': out.get('total_cost_usd'), 'turns': out.get('num_turns')})
    print(f"  claude: {LOG[-1]}", file=sys.stderr)
    if out.get('is_error'):
        raise RuntimeError(f"claude error: {str(out.get('result'))[:300]}")
    return out.get('result', '')


def ask_json(prompt, **kw):
    text = ask(prompt, **kw)
    m = re.search(r'```(?:json)?\s*(\{.*\})\s*```', text, re.S) or re.search(r'(\{.*\})', text, re.S)
    if not m:
        raise RuntimeError(f'no JSON object in the answer: {text[:300]}')
    return json.loads(m.group(1))


def read(path):
    return open(os.path.join(ROOT, path), encoding='utf-8').read()
