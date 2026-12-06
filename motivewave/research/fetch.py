import sys, os, io, zipfile, urllib.request, numpy as np, pandas as pd, datetime as dt
sym, start, days = sys.argv[1], sys.argv[2], int(sys.argv[3])
out = f"/tmp/claude-0/s/264021178319/scratchpad/bt/bars"
d0 = dt.date.fromisoformat(start)
for k in range(days):
    d = d0 + dt.timedelta(days=k); ds = d.isoformat()
    fn = f"{out}/{sym}-{ds}.pkl"
    if os.path.exists(fn): continue
    url = f"https://data.binance.vision/data/futures/um/daily/aggTrades/{sym}/{sym}-aggTrades-{ds}.zip"
    try:
        data = urllib.request.urlopen(url, timeout=120).read()
    except Exception as e:
        print("fail", ds, e); continue
    z = zipfile.ZipFile(io.BytesIO(data)); name = z.namelist()[0]
    df = pd.read_csv(z.open(name), header=0 if b'agg_trade_id' in z.open(name).read(100) else None,
                     usecols=[1,2,5,6], names=None)
    df.columns = ['price','qty','t','maker']
    df['maker'] = df['maker'].astype(str).str.lower().isin(['true','1'])
    df = df.sort_values('t', kind='stable')
    sgn = np.where(df['maker'].values, -1.0, 1.0)   # buyer is maker -> aggressive SELL
    q = df['qty'].values.astype(float); p = df['price'].values.astype(float)
    m = (df['t'].values // 60000).astype(np.int64)
    sd = sgn*q
    # per-minute aggregation incl. intrabar running delta min/max
    idx = np.flatnonzero(np.diff(m)) + 1
    starts = np.r_[0, idx]; ends = np.r_[idx, len(m)]
    cs = np.cumsum(sd)
    rows = []
    for a, b in zip(starts, ends):
        base = cs[a-1] if a > 0 else 0.0
        run = cs[a:b] - base
        rows.append((m[a]*60000, p[a], p[a:b].max(), p[a:b].min(), p[b-1], q[a:b].sum(), run[-1], min(0.0, run.min()), max(0.0, run.max())))
    bars = pd.DataFrame(rows, columns=['t','o','h','l','c','v','d','dmin','dmax'])
    bars.to_pickle(fn); print("ok", ds, len(df), len(bars), flush=True)
