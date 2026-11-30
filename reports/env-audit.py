import re, io, os, sys
sys.stdout.reconfigure(encoding='utf-8')
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

declared = set()
if os.path.exists('.env.example'):
    for line in io.open('.env.example', encoding='utf-8', errors='replace'):
        m = re.match(r'^\s*([A-Z][A-Z0-9_]+)\s*[=:]', line)
        if m:
            declared.add(m.group(1))

dirs = ['rust-sidecar/src', 'rust-autonomous-sidecar/src', 'rust-prediction-sidecar/src',
        'rust-sidecar-core/src', 'rust-media-sidecar/src', 'rust-llm-sidecar/src',
        'rust-game-dev-sidecar/src', 'rust-dev-core-gateway/src', 'server',
        'landing-next/src', 'shared-modules', 'byebut-lab/src']

used = {}
nfiles = 0
for d in dirs:
    if not os.path.isdir(d):
        continue
    for root, subdirs, files in os.walk(d):
        subdirs[:] = [s for s in subdirs if s not in ('node_modules', '.git', 'target', '_attic', 'dist', '.next')]
        for f in files:
            if not f.endswith(('.rs', '.ts', '.tsx', '.js', '.py', '.mjs', '.cjs')):
                continue
            p = os.path.join(root, f)
            try:
                txt = io.open(p, encoding='utf-8', errors='replace').read()
            except Exception:
                continue
            nfiles += 1
            for m in re.finditer(r'["\']([A-Z][A-Z0-9_]{2,})["\']', txt):
                v = m.group(1)
                ls = txt.rfind('\n', 0, m.start()) + 1
                le = txt.find('\n', m.end())
                if le < 0:
                    le = len(txt)
                line = txt[ls:le]
                if re.search(r'env::var|process\.env|os\.environ|getenv|env\(', line):
                    used.setdefault(v, set()).add(p)

missing = {k: v for k, v in used.items()
           if k not in declared and not k.startswith(('TEST_', '_'))}
print('files:', nfiles, 'used:', len(used), 'declared:', len(declared), 'missing:', len(missing))
for k in sorted(missing):
    print(k)
