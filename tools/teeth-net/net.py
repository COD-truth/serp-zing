import torch,torch.nn as nn,torch.nn.functional as F,timm
class Sep(nn.Module):
    def __init__(s,i,o):
        super().__init__();s.d=nn.Conv2d(i,i,3,1,1,groups=i,bias=False);s.b=nn.BatchNorm2d(i);s.p=nn.Conv2d(i,o,1,bias=False);s.c=nn.BatchNorm2d(o)
    def forward(s,x):return F.relu(s.c(s.p(F.relu(s.b(s.d(x))))))
class Net(nn.Module):
    def __init__(s,pre=True):
        super().__init__();s.e=timm.create_model('mobilenetv3_small_100.lamb_in1k',pretrained=pre,features_only=True)
        c=s.e.feature_info.channels();s.c=c;w=[24,32,48,64]
        s.l4=nn.Conv2d(c[4],w[3],1);s.l3=nn.Conv2d(c[3],w[3],1);s.d3=Sep(w[3],w[2]);s.l2=nn.Conv2d(c[2],w[2],1);s.d2=Sep(w[2],w[1]);s.l1=nn.Conv2d(c[1],w[1],1);s.d1=Sep(w[1],w[0]);s.l0=nn.Conv2d(c[0],w[0],1);s.d0=Sep(w[0],w[0]);s.x0=Sep(w[0],w[0]);s.o=nn.Conv2d(w[0],3,1)
    def forward(s,x):
        a,b,c,d,e=s.e(x);u=lambda t,r:F.interpolate(t,size=r.shape[-2:],mode='nearest')
        y=s.d3(u(s.l4(e),d)+s.l3(d));y=s.d2(u(y,c)+s.l2(c));y=s.d1(u(y,b)+s.l1(b));y=s.x0(s.d0(u(y,a)+s.l0(a)));return s.o(y)
