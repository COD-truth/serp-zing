# net.pt -> flat op list + int8 weights (per output channel) for the small JavaScript runner
import torch,numpy as np,json,base64,sys
from net import Net
import torch.nn as nn
n=Net(False);n.load_state_dict(torch.load('net_b.pt'));n.eval();n.eval();ops=[];blob=bytearray();ref={}
def put(w,b):
    w=w.detach().numpy().astype(np.float32);o=w.shape[0];q=np.maximum(np.abs(w.reshape(o,-1)).max(1),1e-8)/127;i=np.clip(np.round(w.reshape(o,-1)/q[:,None]),-127,127).astype(np.int8)
    while len(blob)%4:blob.append(0)
    a=len(blob);blob.extend(i.tobytes())
    while len(blob)%4:blob.append(0)
    s=len(blob);blob.extend(q.astype(np.float32).tobytes());c=len(blob);blob.extend((b.detach().numpy() if b is not None else np.zeros(o)).astype(np.float32).tobytes());return [a,s,c]
def conv(c,bn=None,act='',x=None,out=None):
    w=c.weight;b=c.bias if c.bias is not None else torch.zeros(w.shape[0])
    if bn is not None:g=bn.weight/torch.sqrt(bn.running_var+bn.eps);b=bn.bias+(b-bn.running_mean)*g;w=w*g.view(-1,1,1,1)
    ops.append(dict(t='conv',i=w.shape[1]*c.groups,o=w.shape[0],k=c.kernel_size[0],s=c.stride[0],p=c.padding[0],g=c.groups,a=act,w=put(w,b)))
def act(m):
    k=type(m).__name__.lower();return 'h' if 'hardswish' in k or 'hswish' in k else 'r' if 'relu' in k else ''
def bnact(m):return act(m.act) if hasattr(m,'act') else ''
e=n.e;stages=[];conv(e.conv_stem,e.bn1,act(e.act1))
def block(b):
    if type(b).__name__=='ConvBnAct':
        conv(b.conv,b.bn1,act(b.bn1.act));return
    start=len(ops);res=b.has_skip
    if res:ops.append(dict(t='keep'))
    if hasattr(b,'conv_pw') and type(b).__name__=='InvertedResidual':conv(b.conv_pw,b.bn1,act(b.bn1.act));bn2,bn3=b.bn2,getattr(b,'bn3',None)
    else:bn2,bn3=b.bn1,b.bn2
    conv(b.conv_dw,bn2,act(bn2.act))
    if type(b.se).__name__!='Identity':
        x=len(ops);conv(b.se.conv_reduce,None,'');conv(b.se.conv_expand,None,'');q=ops[x:];del ops[x:];ops.append(dict(t='se',r=q[0],e=q[1]))
    conv(b.conv_pwl if hasattr(b,'conv_pwl') else b.conv_pw,bn3,act(bn3.act))
    if res:ops.append(dict(t='add'))
feats=[f['module'] for f in e.feature_info.get_dicts()];print(feats)
names=['bn1' if 0 else '']
if not feats[0].startswith('blocks'):ops.append(dict(t='tap',n=0))
for i,s in enumerate(e.blocks):
    for j,b in enumerate(s):
        block(b)
    if f'blocks.{i}' in feats:ops.append(dict(t='tap',n=feats.index(f'blocks.{i}')))
def lat(c,k):ops.append(dict(t='from',n=k));conv(c)
lat(n.l4,4);ops.append(dict(t='hold'))
def sep(m):conv(m.d,m.b,'r');conv(m.p,m.c,'r')
for l,k,d in ((n.l3,3,n.d3),(n.l2,2,n.d2),(n.l1,1,n.d1),(n.l0,0,n.d0)):
    lat(l,k);ops.append(dict(t='up'));sep(d)
    if k:ops.append(dict(t='hold'))
sep(n.x0);conv(n.o)
json.dump(dict(size=[384,288],ops=ops),open('net.json','w'));open('net.bin','wb').write(blob);print(len(ops),'ops',len(blob),'bytes')
d=np.load('data2.npz',allow_pickle=True);i=np.nonzero(d['sp']=='test')[0][3];x=d['X'][i];x.tofile('x.bin')
with torch.no_grad():
    t=(torch.from_numpy(x[None]).permute(0,3,1,2).float()/255-torch.tensor([.485,.456,.406]).view(1,3,1,1))/torch.tensor([.229,.224,.225]).view(1,3,1,1);n(t).numpy()[0].tofile('y.bin')
