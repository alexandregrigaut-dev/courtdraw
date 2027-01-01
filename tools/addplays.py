# addplays.py <tree> <tab file> <config json>: writes the plays of one sport into library-plays.txt and play-pages-data.js (again: replaces them)
import sys,json,re; import os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from conv import *
tree,tab,cfg=sys.argv[1:4]; C=json.load(open(cfg)); pl,gi=parse(text(tab)); assert len(pl)==5,len(pl)
q=lambda s:"'"+s.replace('\\','\\\\').replace("'","\\'")+"'"
lines=[];ents=[];free=[]
def swap(v,o,n):
    return [swap(x,o,n) for x in v] if isinstance(v,list) else v.replace(o,n)
for p,c in zip(pl,C['plays']):
    for o,n in c.get('swap',[]):
        was=json.dumps(p); p.update({k:swap(v,o,n) for k,v in p.items()}); assert json.dumps(p)!=was,(p['name'],'not found',o)
    a,b,beats=build(p); p['List text']=c.get('list',p['List text']); name=c.get('name',p['name'])
    lines.append(' | '.join([c['id'],C['sport'],C['court'],name,p['Kind'],p['List text'],a,b]))
    if p['Free'].startswith('yes'): free.append(c['id'])
    x=[f"    id: {q(c['id'])}, sport: {q(C['page'])}"+''.join(f", {k}: {json.dumps(c[k])}" for k in('show','upright','tight','larger') if k in c)+f", slug: {q(c['slug'])}, name: {q(name)}"+(f", beside: {json.dumps(c['beside'])}" if 'beside' in c else '')+(f", holds: {c['holds']}" if 'holds' in c else '')+',']
    f=lambda k,v: x.append(f"    {k}: {q(v)},")
    f('title',p['Page title']+' | CourtDraw'); f('description',p['Google text']); f('h1',p['Heading']); f('when',p['When to use it']); f('key',c.get('key',p['Who is who']))
    soon=c.get('soon',[])
    x.append('    beats: [\n'+',\n'.join('      { '+('soon: true, ' if i in soon else '')+'steps: ['+', '.join(f"{{ do: [{n}], say: {q(s)} }}" for n,s in bt)+'] }' for i,bt in enumerate(beats))+'],')
    x.append('    points: [\n'+',\n'.join('      '+q(s) for s in p['Coaching points'])+'],')
    ms=[m.split(' Better: ') for m in p['Mistakes']]; assert all(len(m)==2 for m in ms),p['Mistakes']
    x.append('    mistakes: [\n'+',\n'.join(f"      {{ wrong: {q(m[0])}, fix: {q(m[1])} }}" for m in ms)+'],')
    f('easier',p['Easier']); f('harder',p['Harder'])
    ids=[d['id'] for d in C['plays'] if d is not c]; rel=c.get('related',ids[:3]); x.append('    related: ['+', '.join(map(q,rel))+'],')
    ents.append('  {\n'+'\n'.join(x)+'\n  },\n')
t=f'{tree}/scripts/library-plays.txt'; s=[l for l in open(t).read().rstrip('\n').split('\n') if l.split(' | ')[0] not in {c['id'] for c in C['plays']}]; open(t,'w').write('\n'.join(s+lines)+'\n')
d=f'{tree}/scripts/play-pages-data.js'; s=open(d).read()
for c in C['plays']: s=re.sub(r"  \{\n    id: '"+c['id']+r"',.*?\n  \},\n",'',s,flags=re.S); s=s.replace(f"'{c['id']}', ",'') if False else s
i=s.index('\n];',s.index('const PLAY_PAGES = ['))+1; s=s[:i]+''.join(ents)+s[i:]
i=s.index('const FREE_MOVES = ['); j=s.index('];',i); blk=s[i:j]; new=[f for f in free if q(f) not in blk]
if new: s=s[:j]+',\n  '+', '.join(map(q,new))+s[j:]
open(d,'w').write(s); print('free',free,'| lines',len(lines))
