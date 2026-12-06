import pandas as pd, numpy as np, sys
from sklearn.metrics import roc_auc_score
d = pd.read_pickle("trades.pkl"); d["win"] = (d.R > 0).astype(int)
print("N", len(d), "baseline expR", round(d.R.mean(),3), "win%", round(d.win.mean()*100,1))
d["bucket"] = pd.cut(d.score, [0,35,50,65,80,101])
print(d.groupby(["tf","bucket"], observed=True).R.agg(["count","mean"]).round(3))
cols = [f"f{j}" for j in range(8)] + ["score","aggr","impact","takeover","against_ext","loc","rv","rng_atr","pb_opp","pb_net","pb_vol_ratio","flow","htf_d","htf_t","risk_atr","pbk","cap1","cap2","cap3"]
print("\nAUC (win) / corr(R) per Feature, je TF")
for tf, g in d.groupby("tf"):
    out=[]
    for c in cols:
        x=g[c].astype(float).replace([np.inf,-np.inf],np.nan); m=x.notna()
        if x[m].nunique()<2: continue
        out.append((c, round(roc_auc_score(g.win[m], x[m]),3), round(np.corrcoef(x[m].rank(), g.R[m].rank())[0,1],3)))
    print("TF", tf); print(pd.DataFrame(out, columns=["feat","AUC","rankcorrR"]).sort_values("AUC").to_string(index=False))
