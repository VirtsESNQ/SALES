package setupquality;

import java.awt.BasicStroke;
import java.awt.Color;
import java.awt.Font;
import java.awt.FontMetrics;
import java.awt.Graphics2D;
import java.awt.Rectangle;
import java.awt.RenderingHints;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentSkipListMap;

import com.motivewave.platform.sdk.common.Bar;
import com.motivewave.platform.sdk.common.BarSize;
import com.motivewave.platform.sdk.common.DataContext;
import com.motivewave.platform.sdk.common.DataSeries;
import com.motivewave.platform.sdk.common.Defaults;
import com.motivewave.platform.sdk.common.DrawContext;
import com.motivewave.platform.sdk.common.Enums;
import com.motivewave.platform.sdk.common.FontInfo;
import com.motivewave.platform.sdk.common.Instrument;
import com.motivewave.platform.sdk.common.NVP;
import com.motivewave.platform.sdk.common.Tick;
import com.motivewave.platform.sdk.common.desc.BarSizeDescriptor;
import com.motivewave.platform.sdk.common.desc.BooleanDescriptor;
import com.motivewave.platform.sdk.common.desc.ColorDescriptor;
import com.motivewave.platform.sdk.common.desc.DiscreteDescriptor;
import com.motivewave.platform.sdk.common.desc.FontDescriptor;
import com.motivewave.platform.sdk.common.desc.IntegerDescriptor;
import com.motivewave.platform.sdk.draw.Figure;
import com.motivewave.platform.sdk.study.Study;
import com.motivewave.platform.sdk.study.StudyHeader;

/**
 * Setup Quality
 *
 * Bewertet JEDE Kerze mit einem Long- und einem Short-Score (0-100), basierend auf Orderflow:
 *   1. Aggression        - Delta% der Kerze in Trade-Richtung
 *   2. Effort vs Result  - bewegt das Delta den Preis, oder wird es absorbiert?
 *   3. Pullback-Absorption - wurde der Gegendruck der letzten Kerzen absorbiert?
 *   4. Delta-Shift       - dreht die Aggression gegenueber den letzten Kerzen?
 *   5. Teilnahme         - Volumen gegenueber den letzten Kerzen
 *   6. Close-Staerke     - Schluss im richtigen Teil der Kerze
 *   7. Flow              - kumuliertes Delta der letzten N Kerzen
 *   8. HTF               - Delta und Trend der hoeheren Zeiteinheit
 * Abzuege: Absorption gegen dich, Exhaustion (Climax-Volumen mit schwachem Close).
 *
 * Anzeige: Score-Leiste am unteren Rand des Preischarts (L = Long, S = Short pro Kerze),
 * optional Markierung an Kerzen ueber der Schwelle, Tooltip mit Aufschluesselung, Alerts.
 */
@StudyHeader(
    namespace = "com.custom.setupquality",
    id = "SETUP_QUALITY",
    name = "Setup Quality (Orderflow Score)",
    label = "Setup Quality",
    desc = "Long/Short-Qualitaets-Score pro Kerze aus Delta, Absorption, Volumen, Flow und HTF.",
    menu = "Custom",
    overlay = true,
    signals = true,
    requiresVolume = true,
    requiresBarUpdates = true)
public class SetupQuality extends Study
{
  enum Signals { LONG_OK, SHORT_OK }

  // ---- Settings-Keys
  private static final String LOOKBACK = "lookback", THRESHOLD = "threshold";
  private static final String PB_BARS = "pbBars", FLOW_BARS = "flowBars", AVG_BARS = "avgBars";
  private static final String USE_HTF = "useHtf", HTF_SIZE = "htfSize", HTF_EMA = "htfEma";
  private static final String W_AGG = "wAgg", W_EFF = "wEff", W_ABS = "wAbs", W_SHIFT = "wShift",
      W_PART = "wPart", W_CLOSE = "wClose", W_FLOW = "wFlow", W_HTF = "wHtf";
  private static final String SHOW_STRIP = "showStrip", STRIP_ROWS = "stripRows", SHOW_NUM = "showNum",
      MARK = "mark", MARK_OFF = "OFF", MARK_DIR = "DIR", MARK_BOTH = "BOTH", LIVE = "live";
  private static final String ROWS_BOTH = "BOTH", ROWS_CANDLE = "CANDLE";
  private static final String GOOD_COLOR = "goodColor", MID_COLOR = "midColor", BAD_COLOR = "badColor",
      TEXT_COLOR = "textColor", STRIP_BG = "stripBg", FONT = "font";

  // ---- Tick-Daten pro Kerze (key = Startzeit der Kerze)
  private static final class Stats { long vol, delta, dMin, dMax; }
  private final Map<Long, Stats> stats = new ConcurrentHashMap<>();
  private long cursorTime = 0;
  private int cursorCount = 0;
  private volatile boolean tickFeed = false;
  private volatile DataContext lastCtx;
  private volatile Instrument instr;
  private volatile long lastRedraw = 0;
  private volatile int lastSignalBar = -1;

  // ---- HTF (key = Startzeit) -> {endTime, close, delta}
  private final ConcurrentSkipListMap<Long, double[]> htf = new ConcurrentSkipListMap<>();
  private volatile long htfFetchedTo = 0;

  private Strip strip;

  // =================================================================== Settings

  @Override
  public void initialize(Defaults defaults)
  {
    var sd = createSD();

    var t1 = sd.addTab("Allgemein");
    var g1 = t1.addGroup("Berechnung");
    g1.addRow(new IntegerDescriptor(LOOKBACK, "Kerzen berechnen (Historie)", 400, 50, 5000, 50));
    g1.addRow(new IntegerDescriptor(THRESHOLD, "TAKE-Schwelle (Score)", 65, 1, 100, 1));
    g1.addRow(new IntegerDescriptor(PB_BARS, "Pullback-Fenster (Kerzen)", 5, 2, 30, 1));
    g1.addRow(new IntegerDescriptor(FLOW_BARS, "Flow-Fenster (Kerzen)", 20, 3, 200, 1));
    g1.addRow(new IntegerDescriptor(AVG_BARS, "Durchschnitt Vol/Range (Kerzen)", 20, 5, 200, 1));
    g1.addRow(new BooleanDescriptor(LIVE, "Laufende Kerze live bewerten", true));

    var g2 = t1.addGroup("Hoehere Zeiteinheit (HTF)");
    g2.addRow(new BooleanDescriptor(USE_HTF, "HTF verwenden", true));
    g2.addRow(new BarSizeDescriptor(HTF_SIZE, "HTF Kerzengroesse",
        BarSize.getBarSize(Enums.BarSizeType.LINEAR, Enums.IntervalType.MINUTE, 15)));
    g2.addRow(new IntegerDescriptor(HTF_EMA, "HTF Trend-EMA Laenge", 20, 2, 200, 1));

    var t2 = sd.addTab("Gewichtung");
    var g3 = t2.addGroup("Gewicht pro Faktor (0 = aus)");
    g3.addRow(new IntegerDescriptor(W_AGG, "1. Aggression (Delta%)", 20, 0, 50, 1));
    g3.addRow(new IntegerDescriptor(W_EFF, "2. Effort vs Result", 15, 0, 50, 1));
    g3.addRow(new IntegerDescriptor(W_ABS, "3. Pullback-Absorption", 15, 0, 50, 1));
    g3.addRow(new IntegerDescriptor(W_SHIFT, "4. Delta-Shift", 10, 0, 50, 1));
    g3.addRow(new IntegerDescriptor(W_PART, "5. Teilnahme (Volumen)", 10, 0, 50, 1));
    g3.addRow(new IntegerDescriptor(W_CLOSE, "6. Close-Staerke", 10, 0, 50, 1));
    g3.addRow(new IntegerDescriptor(W_FLOW, "7. Flow (CVD)", 10, 0, 50, 1));
    g3.addRow(new IntegerDescriptor(W_HTF, "8. HTF", 10, 0, 50, 1));

    var t3 = sd.addTab("Anzeige");
    var g4 = t3.addGroup("Score-Leiste");
    g4.addRow(new BooleanDescriptor(SHOW_STRIP, "Score-Leiste unten anzeigen", true));
    List<NVP> rows = new ArrayList<>();
    rows.add(new NVP("Long + Short (2 Zeilen)", ROWS_BOTH));
    rows.add(new NVP("Nur Richtung der Kerze (1 Zeile)", ROWS_CANDLE));
    g4.addRow(new DiscreteDescriptor(STRIP_ROWS, "Zeilen", ROWS_BOTH, rows));
    g4.addRow(new BooleanDescriptor(SHOW_NUM, "Zahlen anzeigen (wenn Platz)", true));
    var g5 = t3.addGroup("Markierung am Chart");
    List<NVP> mk = new ArrayList<>();
    mk.add(new NVP("Aus", MARK_OFF));
    mk.add(new NVP("Nur in Richtung der Kerze", MARK_DIR));
    mk.add(new NVP("Long und Short", MARK_BOTH));
    g5.addRow(new DiscreteDescriptor(MARK, "Punkt bei Score >= Schwelle", MARK_DIR, mk));
    var g6 = t3.addGroup("Farben");
    g6.addRow(new ColorDescriptor(GOOD_COLOR, "Gut (>= Schwelle)", new Color(40, 190, 110)));
    g6.addRow(new ColorDescriptor(MID_COLOR, "Mittel", new Color(220, 170, 40)));
    g6.addRow(new ColorDescriptor(BAD_COLOR, "Schlecht", new Color(200, 60, 70)));
    g6.addRow(new ColorDescriptor(TEXT_COLOR, "Text", new Color(235, 235, 235)));
    g6.addRow(new ColorDescriptor(STRIP_BG, "Leisten-Hintergrund", new Color(20, 20, 22, 220)));
    g6.addRow(new FontDescriptor(FONT, "Schrift", defaults.getFont()));

    var rd = createRD();
    rd.declareSignal(Signals.LONG_OK, "Long-Score ueber Schwelle");
    rd.declareSignal(Signals.SHORT_OK, "Short-Score ueber Schwelle");
  }

  @Override
  public void onLoad(Defaults defaults)
  {
    strip = new Strip();
  }

  // =================================================================== Daten laden

  @Override
  protected synchronized void calculateValues(DataContext ctx)
  {
    lastCtx = ctx;
    instr = ctx.getInstrument();
    DataSeries s = ctx.getDataSeries();
    if (instr == null || s == null || s.size() == 0) return;

    int n = s.size();
    int look = getSettings().getInteger(LOOKBACK, 400);
    int first = Math.max(0, n - look - 60); // +Puffer fuer Durchschnitte
    long from = s.getStartTime(first);

    stats.clear();
    cursorTime = from;
    cursorCount = 0;
    sync(ctx, dataNow(ctx, 0));

    htf.clear();
    htfFetchedTo = 0;
    loadHtf(ctx, from);

    clearFigures();
    if (strip == null) strip = new Strip();
    addFigure(strip);
  }

  @Override
  public void onTick(DataContext ctx, Tick tick)
  {
    lastCtx = ctx;
    tickFeed = true;
    countTick(ctx, tick);
  }

  @Override
  public void onBarUpdate(DataContext ctx)
  {
    lastCtx = ctx;
    if (!tickFeed) sync(ctx, dataNow(ctx, 0));
  }

  @Override
  public void onBarClose(DataContext ctx)
  {
    lastCtx = ctx;
    if (!tickFeed) sync(ctx, dataNow(ctx, 0));
    DataSeries s = ctx.getDataSeries();
    if (s == null || s.size() < 2) return;

    if (getSettings().getBoolean(USE_HTF, true)) {
      long last = s.getEndTime(s.size() - 1);
      if (last > htfFetchedTo) loadHtf(ctx, Math.max(0, htfFetchedTo - htfMillis() * 2));
    }

    // Alerts fuer die gerade geschlossene Kerze
    int i = s.size() - 2;
    if (s.isComplete(s.size() - 1)) i = s.size() - 1;
    if (i > lastSignalBar) {
      lastSignalBar = i;
      int thr = getSettings().getInteger(THRESHOLD, 65);
      Score L = score(s, i, +1), S = score(s, i, -1);
      if (L != null && L.total >= thr)
        ctx.signal(i, Signals.LONG_OK, "Setup Quality LONG " + L.total, s.getClose(i));
      if (S != null && S.total >= thr)
        ctx.signal(i, Signals.SHORT_OK, "Setup Quality SHORT " + S.total, s.getClose(i));
    }
    notifyRedraw();
  }

  private long dataNow(DataContext ctx, long tickTime)
  {
    long t = Math.max(ctx.getCurrentTime(), tickTime);
    DataSeries s = ctx.getDataSeries();
    if (ctx.isReplayMode()) {
      if (s != null && s.size() > 0) t = Math.min(t, Math.max(tickTime, s.getEndTime(s.size() - 1)));
    } else if (instr != null) {
      t = Math.max(t, instr.getLastTimestamp());
    }
    return t;
  }

  /** Tick-Historie ab Cursor nachlesen (ohne Doppelzaehlung). */
  private synchronized void sync(DataContext ctx, long now)
  {
    if (instr == null || now < cursorTime) return;
    DataSeries s = ctx.getDataSeries();
    if (s == null || s.size() == 0) return;
    final long fromTime = cursorTime;
    final int skip = cursorCount;
    final int[] seen = {0};
    final int[] hint = {Math.max(0, findBar(s, fromTime))};
    try {
      instr.forEachTick(fromTime, now + 1, false, tick -> {
        long t = tick.getTime();
        if (t < fromTime || t > now) return;
        if (t == fromTime && seen[0] < skip) { seen[0]++; return; }
        if (t == cursorTime) cursorCount++; else if (t > cursorTime) { cursorTime = t; cursorCount = 1; }
        // Kerze finden (Ticks kommen sortiert -> Hinweis-Index vorruecken)
        int i = hint[0];
        while (i + 1 < s.size() && s.getStartTime(i + 1) <= t) i++;
        hint[0] = i;
        if (s.getStartTime(i) > t) return;
        add(s.getStartTime(i), tick);
      });
    } catch (Throwable ex) {
      // keine Tick-Historie verfuegbar
    }
  }

  private synchronized void countTick(DataContext ctx, Tick tick)
  {
    if (instr == null) return;
    long t = tick.getTime();
    if (t < cursorTime - 60_000L) { cursorTime = t; cursorCount = 0; } // Replay zurueckgespult
    if (t < cursorTime) return;
    if (t == cursorTime) cursorCount++; else { cursorTime = t; cursorCount = 1; }
    DataSeries s = ctx.getDataSeries();
    if (s == null || s.size() == 0) return;
    int i = findBar(s, t);
    if (i < 0) return;
    add(s.getStartTime(i), tick);
    if (getSettings().getBoolean(LIVE, true)) {
      long w = System.currentTimeMillis();
      if (w - lastRedraw > 250) { lastRedraw = w; notifyRedraw(); }
    }
  }

  private void add(long barStart, Tick tick)
  {
    long v = tick.getVolume();
    if (v <= 0) return;
    Stats st = stats.computeIfAbsent(barStart, k -> new Stats());
    synchronized (st) {
      st.vol += v;
      st.delta += tick.isAskTick() ? v : -v;
      if (st.delta < st.dMin) st.dMin = st.delta;
      if (st.delta > st.dMax) st.dMax = st.delta;
    }
  }

  /** Index der Kerze mit groesster Startzeit <= t (binaere Suche), -1 wenn keine. */
  private static int findBar(DataSeries s, long t)
  {
    int lo = 0, hi = s.size() - 1, ans = -1;
    while (lo <= hi) {
      int mid = (lo + hi) >>> 1;
      if (s.getStartTime(mid) <= t) { ans = mid; lo = mid + 1; } else hi = mid - 1;
    }
    return ans;
  }

  private long htfMillis()
  {
    BarSize bs = getSettings().getBarSize(HTF_SIZE);
    long ms = bs != null ? bs.getIntervalMillis() : 0;
    return ms > 0 ? ms : 15 * 60_000L;
  }

  private void loadHtf(DataContext ctx, long from)
  {
    if (!getSettings().getBoolean(USE_HTF, true)) return;
    BarSize bs = getSettings().getBarSize(HTF_SIZE);
    if (bs == null || instr == null) return;
    int ema = getSettings().getInteger(HTF_EMA, 20);
    long start = from - htfMillis() * (ema * 3L + 2);
    long end = dataNow(ctx, 0);
    try {
      List<Bar> bars = instr.getBars(start, end, bs, ctx.isRTH());
      if (bars == null) return;
      for (Bar b : bars) {
        htf.put(b.getStartTime(), new double[] { b.getEndTime(), b.getClose(), b.getVolumeAtOffer() - b.getVolumeAtBid(),
            b.getVolumeAtOffer() + b.getVolumeAtBid() });
      }
      htfFetchedTo = end;
    } catch (Throwable ex) {
      // HTF nicht verfuegbar -> Faktor neutral
    }
  }

  // =================================================================== Score

  static final class Score
  {
    int total;
    final double[] f = new double[8];  // 0..1, NaN = nicht verfuegbar
    String cap;                        // Grund fuer Abzug
  }

  private static final String[] NAMES = {
      "Aggression", "Effort vs Result", "Pullback-Absorption", "Delta-Shift",
      "Teilnahme", "Close-Staerke", "Flow", "HTF" };

  private static double lin(double x, double lo, double hi)
  {
    if (hi == lo) return x >= hi ? 1 : 0;
    double v = (x - lo) / (hi - lo);
    return v < 0 ? 0 : v > 1 ? 1 : v;
  }

  private long[] st(DataSeries s, int i)
  {
    Stats x = stats.get(s.getStartTime(i));
    if (x == null) return null;
    synchronized (x) { return new long[] { x.vol, x.delta, x.dMin, x.dMax }; }
  }

  /** Score fuer Kerze i in Richtung d (+1 long, -1 short). null wenn keine Daten. */
  Score score(DataSeries s, int i, int d)
  {
    if (i < 1 || i >= s.size()) return null;
    long[] c = st(s, i);
    if (c == null || c[0] <= 0) return null;

    var set = getSettings();
    int pb = set.getInteger(PB_BARS, 5), fl = set.getInteger(FLOW_BARS, 20), av = set.getInteger(AVG_BARS, 20);

    double o = s.getOpen(i), h = s.getHigh(i), l = s.getLow(i), cl = s.getClose(i);
    double rng = Math.max(h - l, 1e-9);
    double vol = c[0], delta = c[1];

    // Durchschnitte (ohne aktuelle Kerze)
    double sumR = 0, sumV = 0, sumAbsD = 0; int nA = 0;
    for (int j = i - 1; j >= 0 && j >= i - av; j--) {
      sumR += s.getHigh(j) - s.getLow(j);
      long[] cj = st(s, j);
      if (cj != null) { sumV += cj[0]; sumAbsD += Math.abs(cj[1]); }
      nA++;
    }
    double atr = nA > 0 ? Math.max(sumR / nA, 1e-9) : rng;
    double avgV = nA > 0 && sumV > 0 ? sumV / nA : vol;
    double avgAbsD = nA > 0 && sumAbsD > 0 ? sumAbsD / nA : Math.max(1, Math.abs(delta));

    Score r = new Score();
    double dd = d * delta;                 // Delta in Trade-Richtung
    double move = d * (cl - o) / atr;      // Kerzen-Body in Trade-Richtung, in ATR
    double rv = vol / Math.max(avgV, 1);

    // 1. Aggression
    r.f[0] = lin(dd / vol, 0.0, 0.30);

    // 2. Effort vs Result: Delta in Richtung muss Preis bewegen
    double eff = move / Math.max(rv, 0.5);
    r.f[1] = (dd > 0 && move <= 0) ? 0 : lin(eff, 0.0, 0.8);

    // 3. Pullback-Absorption: Gegen-Delta in den letzten pb Kerzen, aber Preis haelt
    double opp = 0, pVol = 0, pD = 0; int nP = 0;
    for (int j = i - 1; j >= 1 && j >= i - pb; j--) {
      long[] cj = st(s, j);
      if (cj == null) continue;
      opp += Math.max(0, -d * cj[1]);
      pVol += cj[0];
      pD += d * cj[1];
      nP++;
    }
    if (nP > 0 && pVol > 0) {
      double oppPct = opp / pVol;
      double net = d * (s.getClose(i - 1) - s.getOpen(Math.max(0, i - nP))) / atr; // Preisbewegung im Fenster
      if (oppPct < 0.05) r.f[2] = 0.55;     // kaum Gegendruck: neutral-positiv
      else r.f[2] = lin(oppPct, 0.05, 0.25) * lin(net, -1.5, 0.0);
    } else r.f[2] = Double.NaN;

    // 4. Delta-Shift: Aggression jetzt vs. Schnitt der Pullback-Kerzen
    if (nP > 0) r.f[3] = lin((dd - pD / nP) / avgAbsD, 0.0, 1.5);
    else r.f[3] = Double.NaN;

    // 5. Teilnahme: Volumen vs. Pullback-Volumen
    double pAvgV = nP > 0 ? pVol / nP : avgV;
    r.f[4] = lin(vol / Math.max(pAvgV, 1), 0.9, 1.8);

    // 6. Close-Staerke
    double loc = d > 0 ? (cl - l) / rng : (h - cl) / rng;
    r.f[5] = lin(loc, 0.45, 0.9);

    // 7. Flow (CVD der letzten fl Kerzen inkl. aktueller)
    double fD = 0, fV = 0;
    for (int j = i; j >= 0 && j > i - fl; j--) {
      long[] cj = st(s, j);
      if (cj != null) { fD += cj[1]; fV += cj[0]; }
    }
    r.f[6] = fV > 0 ? lin(d * fD / fV, -0.05, 0.12) : Double.NaN;

    // 8. HTF: letzte ABGESCHLOSSENE HTF-Kerze (kein Blick in die Zukunft)
    r.f[7] = Double.NaN;
    if (set.getBoolean(USE_HTF, true) && !htf.isEmpty()) {
      long barEnd = s.getEndTime(i);
      List<double[]> done = new ArrayList<>();
      for (var e : htf.headMap(barEnd, true).descendingMap().values()) {
        if (e[0] <= barEnd) { done.add(e); if (done.size() >= set.getInteger(HTF_EMA, 20) * 3) break; }
      }
      if (!done.isEmpty()) {
        double[] last = done.get(0);
        double hDelta = last[3] > 0 ? (d * last[2] > 0 ? 1 : d * last[2] < 0 ? 0 : 0.5) : 0.5;
        // EMA ueber HTF-Closes (aelteste zuerst)
        int len = set.getInteger(HTF_EMA, 20);
        double k = 2.0 / (len + 1), e = done.get(done.size() - 1)[1];
        for (int j = done.size() - 2; j >= 0; j--) e = done.get(j)[1] * k + e * (1 - k);
        double hTrend = done.size() >= Math.min(len, 5) ? (d * (last[1] - e) > 0 ? 1 : 0) : 0.5;
        r.f[7] = (hDelta + hTrend) / 2.0;
      }
    }

    // Gewichtete Summe
    int[] w = { set.getInteger(W_AGG, 20), set.getInteger(W_EFF, 15), set.getInteger(W_ABS, 15),
        set.getInteger(W_SHIFT, 10), set.getInteger(W_PART, 10), set.getInteger(W_CLOSE, 10),
        set.getInteger(W_FLOW, 10), set.getInteger(W_HTF, 10) };
    double sum = 0, ws = 0;
    for (int j = 0; j < 8; j++) {
      if (w[j] <= 0 || Double.isNaN(r.f[j])) continue;
      sum += w[j] * r.f[j];
      ws += w[j];
    }
    double total = ws > 0 ? 100.0 * sum / ws : 0;

    // Abzuege
    if (dd > 0 && move < -0.1) { total = Math.min(total, 30); r.cap = "Delta fuer dich, Preis gegen dich -> absorbiert"; }
    else if (rv > 3.0 && loc < 0.6) { total = Math.min(total, 40); r.cap = "Climax-Volumen mit schwachem Close (Exhaustion)"; }
    else if (dd < 0 && d * (cl - o) > 0 && Math.abs(delta) / vol > 0.15) { total = Math.min(total, 45); r.cap = "Preis fuer dich, aber Delta klar dagegen (Divergenz)"; }

    r.total = (int) Math.round(total);
    return r;
  }

  private String explain(DataSeries s, int i)
  {
    StringBuilder sb = new StringBuilder();
    long[] c = st(s, i);
    if (c != null) {
      sb.append("Vol ").append(c[0]).append("  Delta ").append(c[1] > 0 ? "+" : "").append(c[1])
        .append(" (").append(Math.round(100.0 * c[1] / Math.max(1, c[0]))).append("%)\n");
    }
    for (int d : new int[] { +1, -1 }) {
      Score r = score(s, i, d);
      if (r == null) continue;
      sb.append(d > 0 ? "LONG " : "SHORT ").append(r.total).append("\n");
      for (int j = 0; j < 8; j++) {
        sb.append("  ").append(NAMES[j]).append(": ")
          .append(Double.isNaN(r.f[j]) ? "-" : String.valueOf(Math.round(r.f[j] * 100))).append("\n");
      }
      if (r.cap != null) sb.append("  ! ").append(r.cap).append("\n");
    }
    return sb.toString().trim();
  }

  // =================================================================== Zeichnen

  private class Strip extends Figure
  {
    private volatile Rectangle area;
    private volatile int firstX, barW, firstIdx, lastIdx;

    @Override public boolean isVisible(DrawContext ctx) { return true; }

    @Override
    public boolean contains(double x, double y, DrawContext ctx)
    {
      Rectangle a = area;
      return a != null && a.contains(x, y);
    }

    @Override
    public String getPopupMessage(double x, double y, DrawContext ctx)
    {
      DataContext dc = lastCtx;
      if (dc == null) return null;
      DataSeries s = dc.getDataSeries();
      long t = ctx.translate2Time(x);
      int i = findBar(s, t);
      if (i < 0) return null;
      return explain(s, i);
    }

    @Override
    public void draw(Graphics2D gc, DrawContext ctx)
    {
      DataContext dc = lastCtx;
      if (dc == null) return;
      DataSeries s = dc.getDataSeries();
      if (s == null || s.size() < 2) return;
      var set = getSettings();
      boolean showStrip = set.getBoolean(SHOW_STRIP, true);
      boolean both = ROWS_BOTH.equals(set.getString(STRIP_ROWS, ROWS_BOTH));
      boolean nums = set.getBoolean(SHOW_NUM, true);
      boolean live = set.getBoolean(LIVE, true);
      String mark = set.getString(MARK, MARK_DIR);
      int thr = set.getInteger(THRESHOLD, 65);
      Color good = set.getColor(GOOD_COLOR, new Color(40, 190, 110));
      Color mid = set.getColor(MID_COLOR, new Color(220, 170, 40));
      Color bad = set.getColor(BAD_COLOR, new Color(200, 60, 70));
      Color txt = set.getColor(TEXT_COLOR, new Color(235, 235, 235));
      Color bg = set.getColor(STRIP_BG, new Color(20, 20, 22, 220));
      FontInfo fi = set.getFont(FONT);
      Font font = fi != null && fi.getFont() != null ? fi.getFont() : ctx.getDefaults().getFont();

      gc.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
      gc.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
      gc.setFont(font);
      FontMetrics fm = gc.getFontMetrics();
      Rectangle b = ctx.getBounds();
      int rowH = fm.getHeight() + 2;
      int nRows = both ? 2 : 1;
      int stripH = rowH * nRows + 2;
      int stripTop = b.y + b.height - stripH;
      double bw = ctx.getBarWidthAsDouble();

      // sichtbare Kerzen
      int i0 = Math.max(1, findBar(s, ctx.translate2Time(b.x)));
      int i1 = findBar(s, ctx.translate2Time(b.x + b.width));
      if (i1 < 0) return;
      boolean lastComplete = s.isComplete(s.size() - 1);

      if (showStrip) {
        area = new Rectangle(b.x, stripTop, b.width, stripH);
        gc.setColor(bg);
        gc.fillRect(b.x, stripTop, b.width, stripH);
        gc.setColor(txt);
        gc.drawString(both ? "L" : "Q", b.x + 3, stripTop + 1 + fm.getAscent());
        if (both) gc.drawString("S", b.x + 3, stripTop + 1 + rowH + fm.getAscent());
      } else {
        area = null;
      }

      for (int i = i0; i <= i1 && i < s.size(); i++) {
        boolean isLive = i == s.size() - 1 && !lastComplete;
        if (isLive && !live) continue;
        int dir = s.getClose(i) >= s.getOpen(i) ? +1 : -1;
        Score L = score(s, i, +1), S = score(s, i, -1);
        if (L == null || S == null) continue;
        // Kerzen sind auf translateTime(Startzeit) zentriert (wie Marker im SDK)
        double cx = ctx.translateTime(s.getStartTime(i));
        int cw = (int) Math.max(2, Math.floor(bw) - 1);
        int x = (int) Math.round(cx - cw / 2.0);

        if (showStrip) {
          if (both) {
            cell(gc, fm, x, stripTop + 1, cw, rowH - 1, L.total, thr, good, mid, bad, txt, nums, isLive);
            cell(gc, fm, x, stripTop + 1 + rowH, cw, rowH - 1, S.total, thr, good, mid, bad, txt, nums, isLive);
          } else {
            cell(gc, fm, x, stripTop + 1, cw, rowH - 1, dir > 0 ? L.total : S.total, thr, good, mid, bad, txt, nums, isLive);
          }
        }

        if (!MARK_OFF.equals(mark)) {
          int r = (int) Math.max(3, Math.min(6, bw / 3));
          if ((MARK_BOTH.equals(mark) || dir > 0) && L.total >= thr) {
            int y = ctx.translateValue(s.getLow(i)) + r + 3;
            if (!showStrip || y + r < stripTop) dot(gc, (int) cx, y, r, good, isLive);
          }
          if ((MARK_BOTH.equals(mark) || dir < 0) && S.total >= thr) {
            int y = ctx.translateValue(s.getHigh(i)) - r - 3;
            dot(gc, (int) cx, y, r, bad, isLive);
          }
        }
      }
    }

    private void dot(Graphics2D gc, int cx, int cy, int r, Color c, boolean live)
    {
      gc.setColor(live ? new Color(c.getRed(), c.getGreen(), c.getBlue(), 110) : c);
      gc.fillOval(cx - r, cy - r, 2 * r, 2 * r);
    }

    private void cell(Graphics2D gc, FontMetrics fm, int x, int y, int w, int h, int sc, int thr,
        Color good, Color mid, Color bad, Color txt, boolean nums, boolean live)
    {
      Color c = sc >= thr ? good : sc >= thr - 15 ? mid : bad;
      int a = sc >= thr ? 235 : sc >= thr - 15 ? 170 : 90;
      if (live) a = a / 2;
      gc.setColor(new Color(c.getRed(), c.getGreen(), c.getBlue(), a));
      gc.fillRect(x, y, w, h);
      if (live) {
        gc.setColor(txt);
        gc.setStroke(new BasicStroke(1f, BasicStroke.CAP_BUTT, BasicStroke.JOIN_MITER, 1f, new float[] { 2f, 2f }, 0f));
        gc.drawRect(x, y, w - 1, h - 1);
        gc.setStroke(new BasicStroke(1f));
      }
      if (nums) {
        String t = String.valueOf(sc);
        int tw = fm.stringWidth(t);
        if (tw + 2 <= w) {
          gc.setColor(txt);
          gc.drawString(t, x + (w - tw) / 2, y + (h + fm.getAscent() - fm.getDescent()) / 2);
        }
      }
    }
  }
}
