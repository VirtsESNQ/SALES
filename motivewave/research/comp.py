import pandas as pd, numpy as np
d=pd.read_pickle("trades3.pkl")
def lin(x,lo,hi): return np.clip((x-lo)/(hi-lo),0,1)
# feste, interpretierbare Mappings (keine Optimierung auf Testdaten)
comp={
 "pole":   lambda g: lin(g.pole_atr,2.0,5.0),        # starker Pole
 "shallow":lambda g: lin(-g.ret,-0.618,-0.25),       # flacher Pullback
 "tight":  lambda g: lin(-g.risk_pole,-0.6,-0.15),   # Stop eng relativ zum Pole
 "dry":    lambda g: lin(-g.pb_dry,-1.2,-0.3),       # Pullback-Volumen trocknet aus
 "quiet":  lambda g: lin(-g.trg_vrel,-2.0,-0.5),     # Trigger ohne Climax-Volumen
 "mom":    lambda g: lin(g.ema_dist,-0.5,2.5),       # Momentum Richtung EMA20
 "poleflow":lambda g: lin(g.pole_dpct,0.0,0.25),     # Pole mit aggressivem Delta
}
for k,f in comp.items(): d["c_"+k]=f(d)
d["Q"]=100*d[[c for c in d.columns if c.startswith("c_")]].mean(axis=1)
half=d.t.quantile(0.5)
for tf in (1,2,3,5):
    g=d[d.tf==tf]
    print(f"\nTF {tf}m  n={len(g)}  base={g.R.mean():+.3f}")
    for name,sub in (("1.Haelfte",g[g.t<=half]),("2.Haelfte",g[g.t>half]),("BTC",g[g.sym=="BTCUSDT"]),("ETH",g[g.sym=="ETHUSDT"])):
        b=pd.cut(sub.Q,[0,40,50,60,70,101])
        s=sub.groupby(b,observed=True).R.agg(["count","mean"])
        print(f"  {name:10s} "+"  ".join(f"{str(i)}:{r['mean']:+.2f}(n{int(r['count'])})" for i,r in s.iterrows()))
    # Beitrag je Komponente (Quintil-Spread Q5-Q1)
    print("  Spread je Komponente: "+"  ".join(f"{k}:{(lambda q: g.R[q==4].mean()-g.R[q==0].mean())(pd.qcut(g['c_'+k].rank(method='first'),5,labels=False)):+.2f}" for k in comp))
