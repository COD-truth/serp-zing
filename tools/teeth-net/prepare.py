# Dentalai (CC BY 4.0) -> 288x216 letterboxed uint8 images + label planes: tooth, border between teeth, decay
import json,glob,os,cv2,numpy as np,re,sys
from multiprocessing import Pool
W,H=384,288
def one(f):
    img=f.replace('/ann/','/img/')[:-5]
    if not os.path.exists(img):return None
    a=json.load(open(f));i=cv2.imread(img)
    if i is None:return None
    h,w=i.shape[:2];s=min(W/w,H/h);nw,nh=round(w*s),round(h*s);ox,oy=(W-nw)//2,(H-nh)//2
    o=np.zeros((H,W,3),np.uint8);o[oy:oy+nh,ox:ox+nw]=cv2.resize(i,(nw,nh),interpolation=cv2.INTER_AREA)
    cnt=np.zeros((H,W),np.uint8);dec=np.zeros((H,W),np.uint8);inner=np.zeros((H,W),np.uint8);grow=np.zeros((H,W),np.uint8);nt=0
    for b in a['objects']:
        p=b['points']['exterior'] if isinstance(b['points'],dict) else json.loads(b['points'].replace("'",'"'))['exterior']
        if len(p)<3:continue
        q=np.round((np.array(p,float)*s+[ox,oy])*8).astype(np.int32)
        m=np.zeros((H,W),np.uint8);cv2.fillPoly(m,[q],1,shift=3)
        if b['classTitle']=='Tooth':
            nt+=1;cnt+=m;d=cv2.distanceTransform(m,cv2.DIST_L2,3);t=max(1.3,.30*d.max());inner|=((d>t)&(m>0)).astype(np.uint8);grow+=cv2.dilate(m,np.ones((5,5),np.uint8))
        else:dec|=m
    lab=((cnt>0)*1+inner*2+dec*4+(grow>1)*8).astype(np.uint8)
    g=cv2.resize(cv2.cvtColor(i,cv2.COLOR_BGR2GRAY),(9,8),interpolation=cv2.INTER_AREA);hsh=(g[:,1:]>g[:,:-1]).flatten()
    return cv2.cvtColor(o,cv2.COLOR_BGR2RGB),lab,nt,hsh,f
if __name__=='__main__':
    fs=sorted(glob.glob('d/*/ann/*.json'))
    with Pool(2) as p:r=[x for x in p.imap(one,fs,8) if x]
    X=np.stack([x[0] for x in r]);Y=np.stack([x[1] for x in r]);n=np.array([x[2] for x in r]);hh=np.stack([x[3] for x in r]);F=[x[4] for x in r]
    # union photos that look alike (also mirrored) or share the original number
    N=len(F);par=list(range(N))
    def find(a):
        while par[a]!=a:par[a]=par[par[a]];a=par[a]
        return a
    # a mirrored photo flips both the order and the sign of the horizontal differences
    for k,h2 in ((0,hh),(1,~hh.reshape(-1,8,8)[:,:,::-1].reshape(-1,64))):
        D=(hh[:,None,:]!=h2[None]).sum(-1) if N<1500 else np.concatenate([(hh[a:a+200,None,:]!=h2[None]).sum(-1) for a in range(0,N,200)])
        for a,b in zip(*np.nonzero(D<=8)):
            if a<b:par[find(a)]=find(b)
    ids={}
    for k,f in enumerate(F):
        q=re.match(r'(\d+)_jpg',os.path.basename(f));
        if q:
            if q[1] in ids:par[find(k)]=find(ids[q[1]])
            ids[q[1]]=k
    g=np.array([find(k) for k in range(N)]);sp=np.array([f.split('/')[1] for f in F])
    np.savez('data2.npz',X=X,Y=Y,n=n,g=g,sp=sp,F=np.array(F));print(N,'photos',len(set(g)),'groups',{s:int((sp==s).sum()) for s in set(sp)},'teeth',n.sum())
    tr=set(g[sp=='train']);print('test photos with a look-alike in training',sum(x in tr for x in g[sp=='test']),'of',(sp=='test').sum(),'largest group',np.bincount(np.unique(g,return_inverse=True)[1]).max())
