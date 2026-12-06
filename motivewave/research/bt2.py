import numpy as np, pandas as pd, sys
from bt import load, resample, outcome
def run(sym, tf, maxpb=6, pole_win=12, pole_atr=2.0, maxret=0.618):
    df = resample(load(sym), tf)
    o,h,l,c,v,d = (df[k].values.astype(float) for k in "o h l c v d".split())
    dmin, dmax = df.dmin.values, df.dmax.values
    n=len(df); s=pd.Series
    atr = s(h-l).shift(1).rolling(20,min_periods=5).mean().values
    atr_long = s(h-l).shift(1).rolling(240,min_periods=50).mean().values
    avgV = s(v).shift(1).rolling(20,min_periods=5).mean().values
    avgV_long = s(v).shift(1).rolling(240,min_periods=50).mean().values
    cvd = np.cumsum(d)
    hod = ((df.t.values//60000) % 1440)//60
    rows=[]
    for i in range(pole_win+maxpb+2, n-1):
        a=atr[i]
        if not np.isfinite(a) or a<=0: continue
        for dirn in (1,-1):
            if dirn>0 and not (c[i]>o[i] and c[i]>h[i-1]): continue
            if dirn<0 and not (c[i]<o[i] and c[i]<l[i-1]): continue
            for k in range(1,maxpb+1):
                ps=i-k; ws=ps-pole_win
                X = h if dirn>0 else -l   # "in Richtung" Extrem
                Y = l if dirn>0 else -h
                seg = X[ws:ps]; ie = ws+int(np.argmax(seg)); top=seg.max()
                ib = ws+int(np.argmin(Y[ws:ie+1])); bot=Y[ws:ie+1].min()
                pole=top-bot
                if pole<pole_atr*a: continue
                if X[ps:i].max()>top: continue
                pbe = Y[ps:i].min()
                ret=(top-pbe)/pole
                if ret>maxret or ret<0.2: continue
                if ie+1<ps and X[ie+1:ps].max()>=top: continue
                # --- Features
                pole_idx=slice(ib, ie+1); pb_idx=slice(ie+1, i)  # pullback ab Pole-Extrem bis vor Trigger
                pv=v[pole_idx].sum(); pd_=dirn*d[pole_idx].sum()
                bv=v[pb_idx].sum(); bd=dirn*d[pb_idx].sum(); nb=max(1,i-(ie+1)); npole=ie-ib+1
                cvd_pole = dirn*(cvd[ie]-cvd[ib-1] if ib>0 else cvd[ie])
                cvd_pb = dirn*(cvd[i-1]-cvd[ie])
                stop_ref = (l[ps:i+1].min() if dirn>0 else h[ps:i+1].max())
                R=outcome(df,i,dirn,stop_ref)
                if R is None: break
                # MFE in 10 Bars (R)
                risk=abs(c[i]-stop_ref)
                fut=slice(i+1,min(n,i+11))
                mfe = ((h[fut].max()-c[i]) if dirn>0 else (c[i]-l[fut].min()))/max(risk,1e-9)
                rows.append(dict(sym=sym,tf=tf,t=df.t.values[i],dir=dirn,R=R,mfe=mfe,
                    pole_atr=pole/a, ret=ret, pbk=nb, npole=npole,
                    pole_dpct=pd_/max(pv,1e-9), pole_vrel=(pv/npole)/max(avgV[i],1e-9),
                    pb_dpct=bd/max(bv,1e-9), pb_dry=(bv/nb)/max(pv/npole,1e-9),
                    pb_cvd_ret = -cvd_pb/max(abs(cvd_pole),1e-9),   # wie viel vom Pole-CVD im Pullback zurueckgegeben
                    cvd_div = ret - (-cvd_pb/max(abs(cvd_pole),1e-9)), # Preis-Retracement minus CVD-Retracement (>0 = versteckte Staerke)
                    trg_dpct=dirn*d[i]/v[i], trg_vrel=v[i]/max(avgV[i],1e-9), trg_rng=(h[i]-l[i])/a,
                    trg_loc=((c[i]-l[i]) if dirn>0 else (h[i]-c[i]))/max(h[i]-l[i],1e-9),
                    trg_takeover=((d[i]-dmin[i]) if dirn>0 else (dmax[i]-d[i]))/v[i],
                    risk_atr=risk/a, vol_regime=a/max(atr_long[i],1e-9), vol_regime_v=avgV[i]/max(avgV_long[i],1e-9),
                    hod=hod[i]))
                break
    return pd.DataFrame(rows)
if __name__=="__main__":
    res=[run(s,tf) for s in ("BTCUSDT","ETHUSDT") for tf in (1,3,5)]
    r=pd.concat(res); r.to_pickle("trades2.pkl"); print(r.groupby(["sym","tf"]).R.agg(["count","mean"]).round(3))
