import pandas as pd, numpy as np
d=pd.read_pickle("trades2.pkl").reset_index(drop=True)
feats=[c for c in d.columns if c not in ("sym","tf","t","dir","R","mfe")]
half=d.t.median()
for tf in (1,3,5):
  g=d[d.tf==tf]
  print(f"\n=== TF {tf}m  n={len(g)}  expR={g.R.mean():.3f}   (Quintile Q1..Q5 expR; A=erste Haelfte, B=zweite Haelfte)")
  for f in feats:
    x=g[f].replace([np.inf,-np.inf],np.nan)
    try: qb=pd.qcut(x.rank(method="first"),5,labels=False)
    except Exception: continue
    a=g[g.t<=half].groupby(qb[g.t<=half]).R.mean().values; b=g[g.t>half].groupby(qb[g.t>half]).R.mean().values
    spreadA=a[-1]-a[0]; spreadB=b[-1]-b[0]
    flag="  <== stabil" if np.sign(spreadA)==np.sign(spreadB) and min(abs(spreadA),abs(spreadB))>0.08 else ""
    print(f"{f:13s} A:{' '.join(f'{v:+.2f}' for v in a)} | B:{' '.join(f'{v:+.2f}' for v in b)}{flag}")
