import pandas as pd, numpy as np, itertools
d=pd.read_pickle("trades3.pkl")
feats=[c for c in d.columns if c not in ("sym","tf","t","dir","R")]
cut=d.t.quantile(0.6); TR=d[d.t<=cut]; TE=d[d.t>cut]
def rules(df):
    out=[]
    for f in feats:
        x=df[f]
        for q in (0.2,0.33,0.5,0.67,0.8):
            th=x.quantile(q)
            out.append((f,">=",th)); out.append((f,"<=",th))
    return out
def mask(df,r):
    f,op,th=r; return df[f]>=th if op==">=" else df[f]<=th
res=[]
for tf in (1,2,3,5):
    tr=TR[TR.tf==tf]; te=TE[TE.tf==tf]
    base_tr, base_te = tr.R.mean(), te.R.mean()
    R1=rules(tr)
    cand=[]
    for r in R1:
        m=mask(tr,r)
        if m.sum()<300: continue
        cand.append((tr.R[m].mean()-base_tr, r))
    cand.sort(key=lambda z:-z[0]); top=[r for _,r in cand[:25]]
    pairs=[(r,) for r in top]+list(itertools.combinations(top,2))
    for rs in pairs:
        if len(rs)==2 and rs[0][0]==rs[1][0]: continue
        mtr=np.logical_and.reduce([mask(tr,r) for r in rs]); mte=np.logical_and.reduce([mask(te,r) for r in rs])
        if mtr.sum()<300 or mte.sum()<150: continue
        g_tr=tr.R[mtr].mean(); g_te=te.R[mte].mean()
        per_sym=[te[mte & (te.sym==s)].R.mean() for s in ("BTCUSDT","ETHUSDT")]
        res.append(dict(tf=tf,rule=" & ".join(f"{f}{op}{th:.3g}" for f,op,th in rs),n_tr=int(mtr.sum()),train=round(g_tr,3),
                        n_te=int(mte.sum()),test=round(g_te,3),base_te=round(base_te,3),btc_te=round(per_sym[0],3),eth_te=round(per_sym[1],3)))
R=pd.DataFrame(res)
R["robust"]=R[["test","btc_te","eth_te"]].min(axis=1)
print(R.sort_values("robust",ascending=False).groupby("tf").head(6).to_string(index=False))
