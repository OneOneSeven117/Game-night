"""Builds reel-to-reel/data.json. Sources: CMU Movie Summary Corpus (CC BY-SA), prust/wikipedia-movie-data (MIT), Cast Duel hits.
usage: build_reel.py <cmu dir> <wikipedia-movie-data dir> <cast-duel/titles.json> <out.json>"""
import json,re,collections,unicodedata,math,sys
cmu,wiki,duel,out=sys.argv[1:5]
ROM={'ii':'2','iii':'3','iv':'4','vi':'6','vii':'7','viii':'8'}
def toks(s):
    s=unicodedata.normalize('NFD',s).lower().replace('&',' and ').translate(str.maketrans('øłđı','oldi')).replace('æ','ae').replace('ß','ss')
    s=re.sub(r"[\u0300-\u036f'’.`]",'',s)
    return [ROM.get(t,t) for t in re.sub(r'[^a-z0-9]+',' ',s).split()]
nk=lambda s:''.join(toks(s))
tk=lambda s:''.join(t for t in toks(s) if t not in('the','a','an'))
GEN=['Action','Adventure','Animation','Comedy','Crime','Drama','Family','Fantasy','Horror','Musical','Mystery','Romance','Sci-Fi','Superhero','Thriller','War','Western']
GW={'Sci-Fi':['science fiction'],'Animation':['animat'],'Romance':['romance','romantic'],'War':['war film','war'],'Musical':['musical'],'Family':['family','children']}
def gen(gs):
    gs=[g.lower() for g in gs]; r=set()
    for i,g in enumerate(GEN):
        for w in GW.get(g,[g.lower()]):
            if any((x==w or x==w+' film') if w=='war' else w in x for x in gs): r.add(i)
    return r
RENAME={'Ellen Page':'Elliot Page','Thandie Newton':'Thandiwe Newton','Cat Stevens':'Yusuf Islam'}
films=[]  # title, year, cast names, genres, base score, hit
D=json.load(open(duel)); alias={}
for i,a in enumerate(D['actors']):
    v=a.split('|')
    for x in v[1:]:
        if len(x.split())>1: alias.setdefault(nk(x),set()).add(v[0])
# --- CMU
M=[l.rstrip('\n').split('\t') for l in open(cmu+'/movie.metadata.tsv',encoding='utf8')]
rows=[l.rstrip('\n').split('\t') for l in open(cmu+'/character.metadata.tsv',encoding='utf8')]
yr={m[0]:int(m[3][:4]) for m in M if m[3][:4].isdigit()}
who=collections.defaultdict(lambda:collections.defaultdict(set))
for f in rows:
    if f[8] and f[0] in yr: who[f[8]][f[4] or '?'+f[12]].add(f[0])
allow={}; split=0
for n,g in who.items():
    if len(g)==1: continue
    best=max(g,key=lambda k:(k[0]!='?',len(g[k])) if any(len(v)>=3 for k2,v in g.items() if k2[0]!='?') else (0,len(g[k])))
    ys=[yr[x] for x in g[best]]; ok=set(g[best])
    for k,v in g.items():
        if k!=best and k[0]=='?': ok|={x for x in v if min(ys)-3<=yr[x]<=max(ys)+3}
    allow[n]=ok; split+=1
cast=collections.defaultdict(list)
for f in rows:
    n=f[8].strip()
    if n and f[0] in yr and (n not in allow or f[0] in allow[n]) and n not in cast[f[0]]: cast[f[0]].append(n)
EN={'United States of America','United Kingdom','Canada','Australia','New Zealand','Ireland','Republic of Ireland'}
for m in M:
    c=cast.get(m[0],[])
    if len(c)<2 or yr[m[0]]<1930: continue
    ctry=set(json.loads(m[7]).values()); lang=set(json.loads(m[6]).values()); gs=list(json.loads(m[8]).values()); rev=float(m[4] or 0)
    if any(x in gs for x in('Pornographic movie','Pornography','Softcore Porn','Hardcore pornography','Adult')): continue
    if not(ctry&EN or 'English Language' in lang and ctry-{'India'} or rev>8e6): continue
    films.append([m[2],yr[m[0]],c,gen(gs),math.log10(rev+1)/3+min(len(c),20)/10,0,'c'])
# --- Wikipedia lists
bad=re.compile(r'\(|\)|\[|&|:|^\W|^(narrator|voices|cast|stills)',re.I)
for p in json.load(open(wiki+'/movies.json')):
    if p['year']<1930 or 'Documentary' in p['genres'] or 'Short' in p['genres']: continue
    c=[RENAME.get(a.strip(),a.strip()) for a in p['cast'] if not bad.search(a) and len(a)<40]
    if len(c)>=1: films.append([p['title'].strip(),p['year'],list(dict.fromkeys(c)),gen(p['genres']),(1+min(len(c),12)/10+(1.6 if re.search(r'gross|Academy Award|box office',p.get('extract') or '') else 0)) if p['year']>2012 else 0,0,'w'])
for t in D['titles']:
    if t[3]: films.append([t[0],t[1],[D['actors'][i].split('|')[0] for i in t[4]],gen(['Animation' if D['genres'][g]=='Animated' else D['genres'][g] for g in t[2]]),6,1,'h'])
# --- one spelling per person
cnt=collections.Counter(a for f in films for a in f[2])
canon={}
for n in cnt:
    k=nk(n)
    if k not in canon or cnt[n]>cnt[canon[k]]: canon[k]=n
for old,new in RENAME.items(): canon[nk(old)]=new
hitnames={v.split('|')[0] for v in D['actors']}
for k,v in alias.items():
    if len(v)==1:
        n=next(iter(v)); cur=canon.get(k)
        if cur is None or (cnt[cur]<cnt[n] and nk(cur)!=nk(n) and cnt[cur]<=2): canon[k]=canon.get(nk(n),n)
for f in films: f[2]=list(dict.fromkeys(canon.get(nk(a),a) for a in f[2]))
# --- merge the same film across sources
films.sort(key=lambda f:'hwc'.index(f[6])); keep=[]; ix=collections.defaultdict(list); cx=collections.defaultdict(list); merged=0
for f in films:
    s=set(f[2]); hit=None
    for g in ix[tk(f[0])]:
        if abs(g[1]-f[1])<=2 and (s&set(g[2])): hit=g;break
    if not hit:
        c=collections.Counter(id(g) for a in s for g in cx[a] if abs(g[1]-f[1])<=1)
        for i,n in c.most_common(3):
            g=byid[i] if (byid:=globals().get('BY',{})) else None
            A,B=tk(f[0]),tk(g[0]); short,long=sorted((A,B),key=len)
            sm=min(len(s),len(g[2]))
            rest=long.replace(short,'',1) if short in long else '0'
            if n>=3 and n>=.6*sm and len(short)>3 and g[1]==f[1] and not re.search(r'^\d|part\d|holidayspecial',rest.replace('episode','x')): hit=g;break
    if hit:
        merged+=1; new=[a for a in f[2] if a not in hit[2]]
        hit[2]+=new; hit[3]|=f[3]; hit[4]=max(hit[4],f[4])+ .3
        if tk(f[0])!=tk(hit[0]): hit.append(f[0])
        tgt=hit
    else: keep.append(f); tgt=f; globals().setdefault('BY',{})[id(f)]=f
    if tgt not in ix[tk(f[0])]: ix[tk(f[0])].append(tgt)
    for a in f[2]: cx[a].append(tgt)
films=keep
n=collections.Counter(a for f in films for a in f[2])
while True:  # drop dead ends until every film has 2+ people who lead somewhere else
    k=[f for f in films if sum(n[a]>1 for a in f[2])>=2]; n=collections.Counter(a for f in k for a in f[2])
    if len(k)==len(films): break
    films=k
fame=collections.Counter()
for f in films:
    for j,a in enumerate(f[2]): fame[a]+=(1+f[4])**1.6*(1 if j<8 else .6)
for f in films:
    top=sorted((fame[a] for a in f[2]),reverse=True)[:4]
    f.insert(7,f[4]*1.0+math.log10(1+sum(top))*1.2+(3 if f[5] else 0))
films.sort(key=lambda f:-f[7])
films=films[:29000]+[f for f in films[29000:] if f[1]>=1980]
n=collections.Counter(a for f in films for a in f[2])
while True:
    k=[f for f in films if sum(n[a]>1 for a in f[2])>=2]; n=collections.Counter(a for f in k for a in f[2])
    if len(k)==len(films): break
    films=k
names=[a for a,_ in fame.most_common() if n[a]>1]; idx={a:i for i,a in enumerate(names)}
T=[]
for f in films:
    c=sorted({idx[a] for a in f[2] if a in idx}); d=[c[0]]+[b-a for a,b in zip(c,c[1:])]
    T.append([f[0],f[1],sorted(f[3]),d]+([[x for x in dict.fromkeys(f[8:])]] if len(f)>8 else []))
json.dump({'genres':GEN,'hits':[i for i,f in enumerate(films) if f[5]],'actors':names,'films':T},open(out,'w'),ensure_ascii=False,separators=(',',':'))
print('films',len(T),'actors',len(names),'merged',merged,'same-name split',split,'links',sum(len(t[3]) for t in T))
