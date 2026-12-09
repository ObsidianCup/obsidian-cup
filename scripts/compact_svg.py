# Usage: python3 scripts/compact_svg.py assets/lineart/*.svg   (safe to run again; drawings look identical)
# Make the line drawings lighter: absolute M/L/C/Z paths -> relative commands, compact numbers.
import re, sys
def num(v):
    s=('%.2f'%v).rstrip('0').rstrip('.')
    if s=='-0': s='0'
    if s.startswith('0.'): s=s[1:]
    elif s.startswith('-0.'): s='-'+s[2:]
    return s
def join(nums):
    out=''
    for n in nums:
        t=num(n)
        if out and not t.startswith('-') and not (t.startswith('.') and '.' in out.split(' ')[-1].split('-')[-1] and False):
            out+=' '
        out+=t
    return out
def conv(d):
    toks=re.findall(r'[MLCZmlcz]|-?\d*\.?\d+(?:e-?\d+)?',d)
    i=0; cx=cy=sx=sy=0; res=[]; cmd=None
    while i<len(toks):
        t=toks[i]
        if t.isalpha(): cmd=t; i+=1
        if cmd in 'Zz':
            res.append('z'); cx,cy=sx,sy; continue
        n={'M':2,'L':2,'C':6}[cmd.upper()]
        vals=[float(x) for x in toks[i:i+n]]; i+=n
        rel=cmd.islower()
        if cmd.upper()=='M':
            x,y=(cx+vals[0],cy+vals[1]) if rel else vals
            res.append('m'+join([x-cx,y-cy])); cx,cy=x,y; sx,sy=x,y
            cmd='l' if rel else 'L'
        elif cmd.upper()=='L':
            x,y=(cx+vals[0],cy+vals[1]) if rel else vals
            res.append('l'+join([x-cx,y-cy])); cx,cy=x,y
        else:
            pts=vals if not rel else [cx+vals[0],cy+vals[1],cx+vals[2],cy+vals[3],cx+vals[4],cy+vals[5]]
            res.append('c'+join([pts[0]-cx,pts[1]-cy,pts[2]-cx,pts[3]-cy,pts[4]-cx,pts[5]-cy])); cx,cy=pts[4],pts[5]
    # drop repeated command letters
    out=''; last=''
    for r in res:
        c=r[0]
        if c==last and c in 'lc':
            body=r[1:]; out+=('' if body.startswith('-') else ' ')+body
        else: out+=r
        last=c
    return out
for f in sys.argv[1:]:
    s=open(f).read(); n0=len(s)
    s=re.sub(r' d="([^"]+)"', lambda m: ' d="'+conv(m.group(1))+'"', s)
    open(f,'w').write(s); print(f, n0//1024,'KB ->', len(s)//1024,'KB')
