import pandas as pd, numpy as np
d=pd.read_pickle("trades3.pkl")
def lin(x,lo,hi): return np.clip((x-lo)/(hi-lo),0,1)
C={"pole":lin(d.pole_atr,2.0,5.0),"shallow":lin(-d.ret,-0.618,-0.25),"tight":lin(-d.risk_pole,-0.6,-0.15),
   "dry":lin(-d.pb_dry,-1.2,-0.3),"mom":lin(d.ema_dist,-0.5,2.5)}
d["Q"]=100*pd.DataFrame(C).mean(axis=1)
half=d.t.quantile(0.5)
rows=[]
for tf in (1,2,3,5):
  for name,sub in (("alle",d),("1.H",d[d.t<=half]),("2.H",d[d.t>half]),("BTC",d[d.sym=="BTCUSDT"]),("ETH",d[d.sym=="ETHUSDT"])):
    g=sub[sub.tf==tf]
    for thr in (65,70,75):
      t_=g[g.Q>=thr]; s_=g[g.Q<thr]
      rows.append(dict(tf=tf,set=name,thr=thr,n_take=len(t_),take_R=t_.R.mean(),take_win=(t_.R>0).mean()*100,
                       n_skip=len(s_),skip_R=s_.R.mean(),skip_win=(s_.R>0).mean()*100))
r=pd.DataFrame(rows).round(3)
print(r[r.thr==70].to_string(index=False))
print("\nThreshold-Vergleich (alle):"); print(r[r.set=="alle"].to_string(index=False))
