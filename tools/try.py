import sys; import os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from conv import *
P=sys.argv[1]; pl,gi=parse(text(P)); print(len(pl),'plays',len(gi),'lines')
for p,g in zip(pl,gi):
    a,b,bt=build(p); f=g.split(' | '); f=f[-7:] if len(f)>7 else f
    print(p['name'],'|',p['Kind'],'|',p['Free'][:3],'| places',a==f[5].strip(),'arrows',b==f[6].strip().rstrip(']>'),'words',p['List text']==f[4], 'name',p['name']==f[2], 'title',len(p['Page title']),'google',len(p['Google text']), 'beats',len(bt))
    if b!=f[6].strip(): 
        x=b.split('; ');y=f[6].split('; '); print('   ',[(i,j) for i,j in zip(x,y) if i!=j][:4],len(x),len(y))
