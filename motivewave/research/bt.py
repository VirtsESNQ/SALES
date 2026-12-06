"""Backtest: Setup Quality Score auf Bull/Bear-Flag-Triggern.

- 1-min Bars mit Delta + intrabar Delta-Min/Max aus Binance aggTrades
- optional Aggregation auf N-Minuten
- Flag-Kandidaten (nur fuer die Auswertung): Pole -> Pullback (1-6 Bars, <= 61.8%) -> Trigger-Kerze bricht Vorbar-Hoch und schliesst gruen (spiegelbildlich short)
- Trade: Entry Close Trigger, Stop hinter Pullback-Extrem, Ziel 1.5R, max 30 Bars, Stop zuerst bei Konflikt
- Port der Java-Score-Logik (8 Faktoren + Caps) + zusaetzliche Kandidaten-Features
"""
import glob, sys, numpy as np, pandas as pd

BARS = "/tmp/claude-0/s/264021178319/scratchpad/bt/bars"

def load(sym):
    fs = sorted(glob.glob(f"{BARS}/{sym}-*.pkl"))
    df = pd.concat([pd.read_pickle(f) for f in fs]).sort_values("t").reset_index(drop=True)
    return df

def resample(df, n):
    if n == 1: return df.copy()
    g = (df.t // (n * 60000)).values
    out = []
    for key, sub in df.groupby(g, sort=True):
        cum = np.cumsum(np.r_[0, sub.d.values[:-1]])
        out.append((key * n * 60000, sub.o.iloc[0], sub.h.max(), sub.l.min(), sub.c.iloc[-1], sub.v.sum(), sub.d.sum(),
                    min(0, (cum + sub.dmin.values).min()), max(0, (cum + sub.dmax.values).max())))
    return pd.DataFrame(out, columns=df.columns)

def lin(x, lo, hi):
    return np.clip((x - lo) / (hi - lo), 0, 1)

def features(df, pb=5, fl=20, av=20, htf_min=15, htf_ema=20, bar_min=1):
    o, h, l, c, v, d = (df[k].values.astype(float) for k in "o h l c v d".split())
    dmin, dmax = df.dmin.values, df.dmax.values
    n = len(df)
    rng = np.maximum(h - l, 1e-9)
    s = pd.Series
    atr = s(h - l).shift(1).rolling(av, min_periods=5).mean().values
    avgV = s(v).shift(1).rolling(av, min_periods=5).mean().values
    avgAbsD = s(np.abs(d)).shift(1).rolling(av, min_periods=5).mean().values
    flowD = s(d).rolling(fl, min_periods=3).sum().values
    flowV = s(v).rolling(fl, min_periods=3).sum().values
    pVol = s(v).shift(1).rolling(pb, min_periods=1).sum().values
    pD = s(d).shift(1).rolling(pb, min_periods=1).sum().values
    pOppL = s(np.maximum(0, -d)).shift(1).rolling(pb, min_periods=1).sum().values  # gegen long = Verkaufs-Delta
    pOppS = s(np.maximum(0, d)).shift(1).rolling(pb, min_periods=1).sum().values
    pOpenStart = s(o).shift(pb).values
    prevC = s(c).shift(1).values

    # HTF: letzte abgeschlossene HTF-Kerze
    t = df.t.values
    hk = t // (htf_min * 60000)
    hdf = pd.DataFrame({"k": hk, "c": c, "d": d, "v": v}).groupby("k").agg(c=("c", "last"), d=("d", "sum"), v=("v", "sum"))
    hdf["ema"] = hdf.c.ewm(span=htf_ema, adjust=False).mean()
    # abgeschlossen bis Ende der aktuellen Bar: Bar-Ende = t + bar_min*60000; HTF k ist fertig, wenn (k+1)*htf <= barEnd
    bar_end = t + bar_min * 60000
    last_done = bar_end // (htf_min * 60000) - 1
    hmap = hdf.reindex(last_done)
    h_c, h_d, h_ema = hmap.c.values, hmap.d.values, hmap.ema.values

    F = {}
    for dirn, name in ((1, "L"), (-1, "S")):
        dd = dirn * d
        move = dirn * (c - o) / atr
        rv = v / np.maximum(avgV, 1e-9)
        f0 = lin(dd / v, 0, 0.30)
        eff = move / np.maximum(rv, 0.5)
        f1 = np.where((dd > 0) & (move <= 0), 0, lin(eff, 0, 0.8))
        opp = pOppL if dirn > 0 else pOppS
        oppPct = opp / np.maximum(pVol, 1e-9)
        net = dirn * (prevC - pOpenStart) / atr
        f2 = np.where(oppPct < 0.05, 0.55, lin(oppPct, 0.05, 0.25) * lin(net, -1.5, 0))
        f3 = lin((dd - dirn * pD / pb) / np.maximum(avgAbsD, 1e-9), 0, 1.5)
        f4 = lin(v / np.maximum(pVol / pb, 1e-9), 0.9, 1.8)
        loc = (c - l) / rng if dirn > 0 else (h - c) / rng
        f5 = lin(loc, 0.45, 0.9)
        f6 = lin(dirn * flowD / np.maximum(flowV, 1e-9), -0.05, 0.12)
        hdelta = np.where(np.isnan(h_d), 0.5, np.where(dirn * h_d > 0, 1, np.where(dirn * h_d < 0, 0, 0.5)))
        htrend = np.where(np.isnan(h_c), 0.5, np.where(dirn * (h_c - h_ema) > 0, 1, 0))
        f7 = (hdelta + htrend) / 2
        fs = np.vstack([f0, f1, f2, f3, f4, f5, f6, f7])
        w = np.array([20, 15, 15, 10, 10, 10, 10, 10], float)
        tot = 100 * (w[:, None] * fs).sum(0) / w.sum()
        cap1 = (dd > 0) & (move < -0.1)
        cap2 = ~cap1 & (rv > 3) & (loc < 0.6)
        cap3 = ~cap1 & ~cap2 & (dd < 0) & (dirn * (c - o) > 0) & (np.abs(d) / v > 0.15)
        tot = np.where(cap1, np.minimum(tot, 30), tot)
        tot = np.where(cap2, np.minimum(tot, 40), tot)
        tot = np.where(cap3, np.minimum(tot, 45), tot)
        F[name] = dict(score=tot, f=fs, cap1=cap1, cap2=cap2, cap3=cap3,
                       # zusaetzliche Kandidaten (roh)
                       aggr=dd / v,                         # Delta%
                       impact=move / np.maximum(np.abs(d) / np.maximum(avgAbsD, 1e-9), 0.2),  # Preisbewegung pro Delta-Einheit
                       takeover=((d - dmin) if dirn > 0 else (dmax - d)) / v,  # intrabar Uebernahme
                       against_ext=((-dmin) if dirn > 0 else dmax) / v,        # wie tief lief es intrabar gegen dich
                       loc=loc, rv=rv, rng_atr=rng / atr,
                       pb_opp=oppPct, pb_net=net, pb_vol_ratio=(pVol / pb) / np.maximum(avgV, 1e-9),
                       flow=dirn * flowD / np.maximum(flowV, 1e-9),
                       htf_d=hdelta, htf_t=htrend)
    return F, atr

def flags(df, atr, maxpb=6, pole_win=12, pole_atr=2.0, maxret=0.618):
    """Bull/Bear-Flag-Trigger fuer die Auswertung."""
    o, h, l, c = (df[k].values for k in "o h l c".split())
    n = len(df); out = []
    for i in range(pole_win + maxpb + 2, n - 1):
        a = atr[i]
        if not np.isfinite(a) or a <= 0: continue
        for dirn in (1, -1):
            if dirn > 0 and not (c[i] > o[i] and c[i] > h[i - 1]): continue
            if dirn < 0 and not (c[i] < o[i] and c[i] < l[i - 1]): continue
            # Pullback: k Bars vor i, Extrem der Pole davor
            best = None
            for k in range(1, maxpb + 1):
                ps, pe = i - k, i  # Pullback-Bars [ps, i-1]
                ws = ps - pole_win
                if dirn > 0:
                    top = h[ws:ps].max(); itop = ws + int(np.argmax(h[ws:ps]))
                    bot = l[ws:itop + 1].min()
                    pole = top - bot
                    pbl = l[ps:i].min()
                    if pole < pole_atr * a: continue
                    if h[ps:i].max() > top: continue           # Pullback darf Pole-Hoch nicht ueberschreiten
                    if (top - pbl) > maxret * pole: continue
                    if (top - pbl) < 0.2 * pole: continue      # muss ein echter Pullback sein
                    if itop != ps - 1 and h[itop + 1:ps].size and h[itop + 1:ps].max() >= top: continue
                    best = (k, pbl); break
                else:
                    bot = l[ws:ps].min(); ibot = ws + int(np.argmin(l[ws:ps]))
                    top = h[ws:ibot + 1].max()
                    pole = top - bot
                    pbh = h[ps:i].max()
                    if pole < pole_atr * a: continue
                    if l[ps:i].min() < bot: continue
                    if (pbh - bot) > maxret * pole: continue
                    if (pbh - bot) < 0.2 * pole: continue
                    best = (k, pbh); break
            if best: out.append((i, dirn, best[0], best[1]))
    return out

def outcome(df, i, dirn, stop_ref, tgt_r=1.5, maxbars=30):
    h, l, c = df.h.values, df.l.values, df.c.values
    entry = c[i]
    tick = entry * 1e-5
    stop = stop_ref - dirn * tick
    risk = dirn * (entry - stop)
    if risk <= 0: return None
    tgt = entry + dirn * tgt_r * risk
    for j in range(i + 1, min(i + 1 + maxbars, len(c))):
        hit_s = l[j] <= stop if dirn > 0 else h[j] >= stop
        hit_t = h[j] >= tgt if dirn > 0 else l[j] <= tgt
        if hit_s: return -1.0
        if hit_t: return tgt_r
    j = min(i + maxbars, len(c) - 1)
    return dirn * (c[j] - entry) / risk

def build(sym, tf):
    df = resample(load(sym), tf)
    F, atr = features(df, bar_min=tf)
    rows = []
    for i, dirn, k, ref in flags(df, atr):
        r = outcome(df, i, dirn, ref)
        if r is None: continue
        S = F["L" if dirn > 0 else "S"]
        rec = dict(sym=sym, tf=tf, i=i, t=df.t.values[i], dir=dirn, pbk=k, R=r, score=S["score"][i])
        for j in range(8): rec[f"f{j}"] = S["f"][j][i]
        for key in ("cap1", "cap2", "cap3", "aggr", "impact", "takeover", "against_ext", "loc", "rv", "rng_atr",
                    "pb_opp", "pb_net", "pb_vol_ratio", "flow", "htf_d", "htf_t"):
            rec[key] = S[key][i]
        rec["risk_atr"] = abs(df.c.values[i] - ref) / atr[i]
        rows.append(rec)
    return pd.DataFrame(rows)

if __name__ == "__main__":
    tfs = [int(x) for x in sys.argv[1].split(",")] if len(sys.argv) > 1 else [1, 3, 5]
    res = []
    for sym in ("BTCUSDT", "ETHUSDT"):
        for tf in tfs:
            r = build(sym, tf); res.append(r)
            print(sym, tf, "trades", len(r), "expR", round(r.R.mean(), 3), flush=True)
    pd.concat(res).to_pickle("/tmp/claude-0/s/264021178319/scratchpad/bt/trades.pkl")
