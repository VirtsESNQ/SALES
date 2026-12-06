import pandas as pd, numpy as np
from sklearn.metrics import roc_auc_score
d=pd.read_pickle("trades2.pkl"); d["win"]=(d.R>0).astype(int)
feats=[c for c in d.columns if c not in ("sym","tf","t","dir","R","mfe","win")]
out=[]
for f in feats:
    row=[f]
    for tf,g in d.groupby("tf"):
        x=g[f].replace([np.inf,-np.inf],np.nan); m=x.notna()
        row.append(round(roc_auc_score(g.win[m],x[m]),3))
    x=d[f].replace([np.inf,-np.inf],np.nan); m=x.notna()
    row.append(round(np.corrcoef(x[m].rank(), d.R[m].rank())[0,1],3))
    out.append(row)
print(pd.DataFrame(out,columns=["feat","AUC_1m","AUC_3m","AUC_5m","rankcorrR"]).sort_values("rankcorrR").to_string(index=False))
