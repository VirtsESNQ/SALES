import numpy as np, pandas as pd
from bt import load, resample
def run(sym, tf, maxpb=6, pole_win=12, pole_atr=2.0, maxret=0.618, tgt=1.5, maxbars=30):
    df = resample(load(sym), tf)
    o,h,l,c,v,d = (df[k].values.astype(float) for k in "o h l c v d".split())
    dmin,dmax=df.dmin.values,df.dmax.values; t=df.t.values
    n=len(df); S=pd.Series
    atr=S(h-l).shift(1).rolling(20,min_periods=5).mean().values
    atrL=S(h-l).shift(1).rolling(240,min_periods=50).mean().values
    avgV=S(v).shift(1).rolling(20,min_periods=5).mean().values
    ema20=S(c).ewm(span=20,adjust=False).mean().values; ema50=S(c).ewm(span=50,adjust=False).mean().values
    day=t//86400000; pv=c*v
    vwap=(S(pv).groupby(day).cumsum()/S(v).groupby(day).cumsum()).values
    cvd=np.cumsum(d)
    rows=[]
    for i in range(pole_win+maxpb+2,n-maxbars-1):
        a=atr[i]
        if not np.isfinite(a) or a<=0: continue
        for dirn in (1,-1):
            X=h if dirn>0 else -l; Y=l if dirn>0 else -h; C=c*dirn; O=o*dirn
            if not (C[i]>O[i] and X[i]>X[i-1]): continue   # Trigger: Bruch Vorkerze (intrabar), Kerze in Richtung
            for k in range(1,maxpb+1):
                ps=i-k; ws=ps-pole_win
                ie=ws+int(np.argmax(X[ws:ps])); top=X[ie]
                ib=ws+int(np.argmin(Y[ws:ie+1])); bot=Y[ib]; pole=top-bot
                if pole<pole_atr*a or X[ps:i].max()>top: continue
                pbe=Y[ie+1:i].min() if ie+1<i else Y[i-1]
                ret=(top-pbe)/pole
                if ret>maxret or ret<0.2: continue
                if ie+1<ps and X[ie+1:ps].max()>=top: continue
                pb=slice(ie+1,i); pl=slice(ib,ie+1)
                flag_hi=X[pb].max()
                # Entry-Varianten: A = Close Trigger, B = Bruch Flaggen-Hoch (Stop-Order)
                stop=min(Y[pb].min(),Y[i])
                res={}
                for ent_name, entry in (("A",C[i]),):
                    risk=entry-stop
                    if risk<=0: break
                    T=entry+tgt*risk; R=None
                    for j in range(i+1,i+1+maxbars):
                        if Y[j]<=stop: R=-1.0;break
                        if X[j]>=T: R=tgt;break
                    if R is None: R=(C[i+maxbars]-entry)/risk
                    res[ent_name]=(R,risk)
                if "A" not in res: break
                R,risk=res["A"]
                pbv=v[pb].sum(); plv=v[pl].sum(); nb=i-(ie+1); npl=ie-ib+1
                # max Gegen-Aggression im Pullback & ob danach neues Pullback-Extrem
                if nb>0:
                    pbd=dirn*d[pb]; jmin=ie+1+int(np.argmin(pbd))
                    absorbed = 1.0 if Y[jmin:i].min()>=Y[jmin] else 0.0   # nach groesstem Gegen-Delta kein tieferes Tief
                    maxopp=-pbd.min()/max(v[jmin],1e-9)
                else: absorbed=0.5; maxopp=0
                rows.append(dict(sym=sym,tf=tf,t=t[i],dir=dirn,R=R,
                    risk_atr=risk/a, risk_pole=risk/pole, pole_atr=pole/a, pole_speed=pole/a/npl, ret=ret, pbk=nb,
                    pole_dpct=dirn*d[pl].sum()/max(plv,1e-9), pb_dry=(pbv/max(nb,1))/max(plv/npl,1e-9),
                    pb_dpct=dirn*d[pb].sum()/max(pbv,1e-9) if nb>0 else 0,
                    cvd_keep=1-(-dirn*(cvd[i-1]-cvd[ie]))/max(abs(dirn*(cvd[ie]-cvd[ib-1])),1e-9),
                    absorbed=absorbed, maxopp=maxopp,
                    trg_dpct=dirn*d[i]/v[i], trg_vrel=v[i]/max(avgV[i],1e-9), trg_rng=(h[i]-l[i])/a,
                    trg_loc=((c[i]-l[i]) if dirn>0 else (h[i]-c[i]))/max(h[i]-l[i],1e-9),
                    trg_over=(C[i]-flag_hi)/a,   # Close ueber Flaggenhoch?
                    ema_al=1.0 if dirn*(ema20[i]-ema50[i])>0 else 0.0, vwap_al=1.0 if dirn*(c[i]-vwap[i])>0 else 0.0,
                    vwap_dist=dirn*(c[i]-vwap[i])/a, ema_dist=dirn*(c[i]-ema20[i])/a,
                    vol_reg=a/max(atrL[i],1e-9), hod=(t[i]//3600000)%24))
                break
    return pd.DataFrame(rows)
if __name__=="__main__":
    r=pd.concat([run(s,tf) for s in ("BTCUSDT","ETHUSDT") for tf in (1,2,3,5)]).reset_index(drop=True)
    r.to_pickle("trades3.pkl"); print(r.groupby(["tf","sym"]).R.agg(["count","mean"]).round(3))
