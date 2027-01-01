# strip.py <tree> <config…>: takes the plays of a sport out again (for one commit per sport)
import sys,json,re
t=sys.argv[1]
for c in sys.argv[2:]:
    ids=[p['id'] for p in json.load(open(c))['plays']]
    f=t+'/scripts/library-plays.txt'; L=open(f).read().split('\n'); open(f,'w').write('\n'.join(l for l in L if l.split(' | ')[0] not in ids))
    f=t+'/scripts/play-pages-data.js'; s=open(f).read()
    for i in ids: s=re.sub(r"  \{\n    id: '"+i+r"',.*?\n  \},\n",'',s,flags=re.S); s=re.sub(r",?\s*'"+i+"'(?=[,\n\\]])(?!, sport)",'',s)
    open(f,'w').write(s)
