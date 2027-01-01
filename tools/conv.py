# conv.py <tab xml json> <out prefix> : Thunderhead's form -> library lines and page entries, checked against his own lines
import re,json,html,sys
def text(p):
    s=open(p).read(); j=json.loads(s) if s.lstrip().startswith('{') else None
    x=(j.get('value',j) if j else {}).get('xml') if j else None
    if x is None:
        m=re.search(r'"xml":"((?:[^"\\]|\\.)*)"',s); x=json.loads('"'+m.group(1)+'"')
    cd=[]; x=re.sub(r'<!\[CDATA\[(.*?)\]\]>',lambda m:(cd.append(m.group(1)),f'\x00{len(cd)-1}\x00')[1],x,flags=re.S)
    x=re.sub(r"</(paragraph|listItem|tableCell|tableRow|heading|codeBlock)>","\n",x); x=re.sub(r'<hardBreak[^>]*>','\n',x); x=html.unescape(re.sub(r'<[^>]+>','',x))
    x=re.sub(r'\x00(\d+)\x00',lambda m:'\n'+cd[int(m.group(1))]+'\n',x); return [l.strip() for l in x.split('\n') if l.strip()]
def parse(lines):
    plays=[]; given=[l for l in lines if l.count(' | ')>=6]; cur=None; sec=None
    for l in lines:
        if l in given or l.startswith('For the builder'): sec=None; continue
        m=re.match(r'(\d+)\. (.*)',l)
        if m and m.group(1).isdigit() and re.match(r'(Kind|Free|List text|Page title|Google text|Heading|When to use it|Who is who|Players and places|Movements|Coaching points|Mistakes|Easier|Rule)\b',m.group(2)):
            k,_,v=m.group(2).partition(': '); sec=re.match(r'[A-Za-z ]+',k).group(0).strip(); cur[sec]=v; 
            if sec in('Players and places','Movements','Coaching points','Mistakes'): cur[sec]=[]
            continue
        if m and sec is None or m and sec=='Rule': cur={'name':m.group(2)}; plays.append(cur); sec='top'; continue
        if sec in('Players and places','Movements','Coaching points','Mistakes'): cur[sec].append(l)
        elif l.startswith('Harder: '): cur['Harder']=l[8:]
        elif cur and sec and sec!='top': print('?? extra line in',cur['name'],sec,':',l[:120])
    return plays,given
def build(p):
    pl=[]; 
    for l in p['Players and places']:
        m=re.match(r'(Blue|Red) (\S+?): .*\((\d+), (\d+)\)',l); assert m,l; pl.append(f"{m[1][0].lower()}:{m[2]}:{m[3]},{m[4]}")
    ar=[]; beats=[]
    for l in p['Movements']:
        if l.startswith('Step'): beats.append([]); continue
        m=re.match(r'(Pass|Run|Shot): (.*?) \(([\d, >]+)\)$',l); assert m,l; kind=m[1].lower(); pts=[q.strip().replace(', ',',') for q in m[3].split('>')]; ar.append([kind,pts]); beats[-1].append((len(ar)-1,m[2]))
    at={x.split(':',2)[2]:x[0] for x in pl}; ball=None
    for i,(k,pts) in enumerate(ar):
        team=at.get(pts[0]); 
        if team is None: print('   no start',p['name'],k,pts)
        ar[i]=f"{k}:{team}:{'>'.join(pts)}"
        if k=='run': at[pts[-1]]=team
    return '; '.join(pl),'; '.join(ar),beats
