import numpy as np,torch,torch.nn.functional as F,cv2,time,sys,random
from net import Net
torch.manual_seed(1);np.random.seed(1);random.seed(1);torch.set_num_threads(2);cv2.setNumThreads(1)
d=np.load('data2.npz',allow_pickle=True);X,Y,g,sp=d['X'],d['Y'],d['g'],d['sp'];held=set(g[sp!='train'])
tr=np.array([i for i in range(len(X)) if sp[i]=='train' and g[i] not in held]);te=np.nonzero(sp=='test')[0];va=np.nonzero((sp=='valid')&~np.isin(g,g[te]))[0];print(len(tr),len(va),len(te),flush=True)
H,W=X.shape[1:3];M=torch.tensor([.485,.456,.406]).view(1,3,1,1);S=torch.tensor([.229,.224,.225]).view(1,3,1,1)
def aug(i):
    x,y=X[i],Y[i];a=random.uniform(-14,14);s=random.uniform(.8,1.45);A=cv2.getRotationMatrix2D((W/2,H/2),a,s);A[:,2]+=[random.uniform(-.1,.1)*W,random.uniform(-.1,.1)*H]
    if random.random()<.5:A=A@np.array([[-1,0,W-1],[0,1,0],[0,0,1.]])
    if random.random()<.25:A=A@np.array([[1,0,0],[0,-1,H-1],[0,0,1.]])
    x=cv2.warpAffine(x,A,(W,H),flags=cv2.INTER_LINEAR);y=cv2.warpAffine(y,A,(W,H),flags=cv2.INTER_NEAREST)
    f=x.astype(np.float32)*np.random.uniform(.85,1.15,3)*random.uniform(.7,1.3);m=f.mean();f=(f-m)*random.uniform(.75,1.3)+m
    if random.random()<.2:f=cv2.GaussianBlur(f,(0,0),random.uniform(.4,1.2))
    return np.clip(f,0,255),y
def lab(y):y=torch.from_numpy(y.astype(np.int64));return torch.stack([(y&1)>0,(y&2)>0,(y&4)>0,(y&8)>0],1).float()
def inp(x):return (torch.from_numpy(x).permute(0,3,1,2).float()/255-M)/S
wt=torch.tensor([1.,1.3,.8]).view(1,3,1,1);pw=torch.tensor([1.,1.2,3.]).view(1,3,1,1)
def loss(p,t):
    seam=t[:,3:4];t=t[:,:3];
    p=F.interpolate(p,size=t.shape[-2:],mode='bilinear',align_corners=False);b=F.binary_cross_entropy_with_logits(p,t,pos_weight=pw,reduction='none')*torch.cat([torch.ones_like(seam),1+3*seam,torch.ones_like(seam)],1);b=b.mean((0,2,3));q=p.sigmoid();D=1-(2*(q*t).sum((0,2,3))+1)/(q.sum((0,2,3))+t.sum((0,2,3))+1);return ((b+.7*D)*wt.flatten()).sum()
def ev(net,ix):
    net.eval();I=torch.zeros(3);U=torch.zeros(3)
    with torch.no_grad():
        for k in range(0,len(ix),16):
            j=ix[k:k+16];p=F.interpolate(net(inp(X[j])),size=(H,W),mode='bilinear')>0;t=lab(Y[j])[:,:3]>0;I+=(p&t).sum((0,2,3));U+=(p|t).sum((0,2,3))
    return (I/U).numpy().round(3)
if __name__=='__main__':
    B=16;E=int(sys.argv[1]);net=Net(False);net.load_state_dict(torch.load('net_a.pt'));net=net.to(memory_format=torch.channels_last);opt=torch.optim.AdamW([{'params':net.e.parameters(),'lr':1e-3},{'params':[p for n,p in net.named_parameters() if not n.startswith('e.')],'lr':3e-3}],weight_decay=.02)
    N=len(tr)//B*E;sch=torch.optim.lr_scheduler.OneCycleLR(opt,[7e-4,2.5e-3],total_steps=N,pct_start=.12);ema={k:v.clone().float() for k,v in net.state_dict().items()};t0=time.time();n=0
    for e in range(E):
        net.train();np.random.shuffle(tr);L=0
        for k in range(len(tr)//B):
            z=[aug(i) for i in tr[k*B:k*B+B]];l=loss(net(inp(np.stack([a for a,_ in z])).to(memory_format=torch.channels_last)),lab(np.stack([b for _,b in z])));opt.zero_grad();l.backward();torch.nn.utils.clip_grad_norm_(net.parameters(),2);opt.step();sch.step();L+=l.item();n+=1
            dc=min(.995,(1+n)/(10+n))
            for q,v in net.state_dict().items():ema[q].mul_(dc).add_(v.float(),alpha=1-dc)
            if n==20:print('20 steps',time.time()-t0,flush=True)
        m=Net(False);m.load_state_dict({q:(v.long() if 'num_batches' in q else v) for q,v in ema.items()});print(e,round(L/k,3),'valid IoU tooth/inner/decay',ev(m,va),round(time.time()-t0),'s',flush=True);torch.save(m.state_dict(),'net_b.pt')
    print('TEST',ev(m,te),'DONE',flush=True)
