import pandas as pd, numpy as np
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
d=pd.read_pickle("trades2.pkl").reset_index(drop=True); d["win"]=(d.R>0).astype(int)
feats=[c for c in d.columns if c not in ("sym","tf","t","dir","R","mfe","win")]
X=d[feats].replace([np.inf,-np.inf],np.nan).fillna(0)
for tf in (1,3,5):
    g=d[d.tf==tf].sort_values("t"); Xg=X.loc[g.index]
    cut=g.t.quantile(0.7); tr=(g.t<=cut).values; te=~tr
    for name,m in (("GBM",HistGradientBoostingClassifier(max_depth=3,learning_rate=0.05,max_iter=200,min_samples_leaf=100)),
                   ("LogReg",LogisticRegression(max_iter=2000))):
        Xt=Xg if name=="GBM" else (Xg-Xg[tr].mean())/Xg[tr].std().replace(0,1)
        m.fit(Xt[tr],g.win.values[tr]); p=m.predict_proba(Xt[te])[:,1]
        te_g=g[te].assign(p=p); q=te_g.p.quantile([0.5,0.8,0.9])
        print(f"tf{tf} {name}: OOS AUC {roc_auc_score(te_g.win,p):.3f} | expR alle {te_g.R.mean():.3f} | top50% {te_g[te_g.p>=q[0.5]].R.mean():.3f} | top20% {te_g[te_g.p>=q[0.8]].R.mean():.3f} (n={int((te_g.p>=q[0.8]).sum())}) | top10% {te_g[te_g.p>=q[0.9]].R.mean():.3f}")
