package ema9flag;

import java.awt.BasicStroke;
import java.awt.Color;
import java.awt.Font;
import java.awt.FontMetrics;
import java.awt.Graphics2D;
import java.awt.Rectangle;
import java.awt.RenderingHints;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

import com.motivewave.platform.sdk.common.DataContext;
import com.motivewave.platform.sdk.common.DataSeries;
import com.motivewave.platform.sdk.common.Defaults;
import com.motivewave.platform.sdk.common.DrawContext;
import com.motivewave.platform.sdk.common.FontInfo;
import com.motivewave.platform.sdk.common.Instrument;
import com.motivewave.platform.sdk.common.NVP;
import com.motivewave.platform.sdk.common.Tick;
import com.motivewave.platform.sdk.common.desc.BooleanDescriptor;
import com.motivewave.platform.sdk.common.desc.ColorDescriptor;
import com.motivewave.platform.sdk.common.desc.DiscreteDescriptor;
import com.motivewave.platform.sdk.common.desc.DoubleDescriptor;
import com.motivewave.platform.sdk.common.desc.FontDescriptor;
import com.motivewave.platform.sdk.common.desc.IntegerDescriptor;
import com.motivewave.platform.sdk.common.desc.StringDescriptor;
import com.motivewave.platform.sdk.draw.Figure;
import com.motivewave.platform.sdk.study.Study;
import com.motivewave.platform.sdk.study.StudyHeader;

/**
 * EMA9 Flag Quality
 *
 * Setup (wie getestet): Bull/Bear-Flag auf 1m, Pullback auf die EMA9.
 *  - Pole >= 2 ATR, Pullback 1-6 Kerzen, Retracement 15-61.8 %, Pullback bleibt unter dem Swing-Hoch
 *  - KEIN Body (Pullback-Kerzen inkl. Signalkerze) beruehrt die EMA9, mind. ein Docht beruehrt sie
 *  - Signalkerze = letzte Pullback-Kerze. Entry = Buy-Stop 1 Tick ueber ihrem Hoch (Sell-Stop unter Tief)
 *  - nur im Zeitfenster (Standard 9:35-11:00 New York)
 *
 * Score 0-100 (5 Faktoren, gleich gewichtet). TAKE ab 60.
 *  1. Tiefe     - Retracement 25% -> 0, 55% -> 100 (bei festem SL: tiefer in der Flagge = besser)
 *  2. Durchstich- Docht sticht durch die EMA9: 0 -> 0, 0.25 ATR -> 100
 *  3. Platz     - Abstand Signalkerze bis Swing-Hoch: 0.3 ATR -> 0, 1.5 ATR -> 100
 *  4. Absorption- Touch-Kerze: Delta gegen dich, Kerze schliesst trotzdem in deine Richtung (braucht Tick-Daten)
 *  5. Ruhe      - EMA9-Steigung ueber 5 Kerzen: 1.5 ATR -> 0, 0.3 ATR -> 100 (nicht ueberdehnt)
 *
 * Backtest (BTC/ETH-Futures 1m, 70 Tage, nur 9:35-11:00 NY, SL 1 ATR, TP 3 ATR, Stop-Entry):
 *   TAKE (>=60): +0.44R/Trade, 36% Treffer  |  SKIP: +0.03R, 27% Treffer  (ohne Gebuehren)
 */
@StudyHeader(
    namespace = "com.custom.ema9flag",
    id = "EMA9_FLAG_QUALITY",
    name = "EMA9 Flag Quality (Take/Skip)",
    label = "EMA9 Flag",
    desc = "Bewertet 9-EMA-Bounce-Flags (kein Body an der EMA) 0-100 mit Entry/SL/TP.",
    menu = "Custom",
    overlay = true,
    signals = true,
    requiresVolume = true,
    requiresBarUpdates = true)
public class Ema9FlagQuality extends Study
{
  /** true = eigenes Panel (Unterklasse Ema9FlagPanel) */
  protected boolean panel() { return false; }

  enum Values { EMA, SCORE }
  enum Signals { LONG_TAKE, SHORT_TAKE }

  private static final String THRESHOLD = "thr", SHOW_SKIP = "showSkip", SHOW_LEVELS = "showLevels",
      SL_PTS = "slPts", TP_PTS = "tpPts", LEVEL_BARS = "levelBars",
      USE_WINDOW = "useWindow", WIN_FROM = "winFrom", WIN_TO = "winTo", TZ = "tz",
      EMA_LEN = "emaLen", ATR_LEN = "atrLen", MAX_PB = "maxPb", LOOK = "look", POLE_MIN = "poleMin10",
      GOOD = "good", BAD = "bad", TXT = "txt", ENTRY_C = "entryC", SL_C = "slC", TP_C = "tpC", FONT = "font", SHOW_STATS = "showStats", SHOW_SCORE = "showScore", FILL_ZONES = "fillZones", MARK_SIZE = "markSize", CANDLE_SIGN = "candleSign", SIGN_OUTSIDE = "signOutside", PANEL_SIGNED = "panelSigned", TRIG_THR = "trigThr";
  private static final String SIGN_OFF = "off", SIGN_CANDLE = "candle";

  // Tick-Daten (Delta je Kerze, key = Startzeit)
  private final Map<Long, long[]> stats = new ConcurrentHashMap<>();   // {vol, delta}
  private long cursorTime = 0;
  private int cursorCount = 0;
  private volatile boolean tickFeed = false;
  private volatile DataContext lastCtx;
  private volatile Instrument instr;
  private Labels labels;

  // ================================================================== Settings

  @Override
  public void initialize(Defaults defaults)
  {
    var sd = createSD();
    var t1 = sd.addTab("Setup");
    var g1 = t1.addGroup("Bewertung");
    g1.addRow(new IntegerDescriptor(THRESHOLD, "TAKE-Schwelle", 60, 1, 100, 1));
    g1.addRow(new BooleanDescriptor(SHOW_SKIP, "SKIP-Setups auch anzeigen", true));
    g1.addRow(new BooleanDescriptor(SHOW_STATS, "Statistik-Box (Trades im Chart)", true));
    var g2 = t1.addGroup("Zeitfenster");
    g2.addRow(new BooleanDescriptor(USE_WINDOW, "Nur im Zeitfenster bewerten", true));
    g2.addRow(new StringDescriptor(WIN_FROM, "Von (HH:MM, Signalkerzen-Schluss)", "09:35"),
              new StringDescriptor(WIN_TO, "Bis (HH:MM)", "11:00"));
    g2.addRow(new StringDescriptor(TZ, "Zeitzone", "America/New_York"));
    var g3 = t1.addGroup("Trade (Anzeige)");
    g3.addRow(new BooleanDescriptor(SHOW_LEVELS, "Entry / SL / TP einzeichnen (nur TAKE)", true));
    g3.addRow(new DoubleDescriptor(SL_PTS, "SL (Punkte)", 20, 0.0001, 100000, 0.25),
              new DoubleDescriptor(TP_PTS, "TP (Punkte)", 60, 0.0001, 100000, 0.25));
    g3.addRow(new IntegerDescriptor(LEVEL_BARS, "Linienlaenge (Kerzen)", 15, 1, 200, 1));
    var g4 = t1.addGroup("Flag-Definition (wie getestet)");
    g4.addRow(new IntegerDescriptor(EMA_LEN, "EMA", 9, 2, 200, 1));
    g4.addRow(new IntegerDescriptor(ATR_LEN, "ATR-Laenge", 20, 5, 200, 1));
    g4.addRow(new IntegerDescriptor(MAX_PB, "Max. Pullback-Kerzen", 6, 1, 20, 1));
    g4.addRow(new IntegerDescriptor(LOOK, "Pole-Suchfenster", 12, 3, 60, 1));
    g4.addRow(new IntegerDescriptor(POLE_MIN, "Min. Pole (ATR x10)", 20, 5, 100, 1));

    var t2 = sd.addTab("Design");
    var g5 = t2.addGroup("Farben");
    g5.addRow(new ColorDescriptor(GOOD, "TAKE", new Color(38, 166, 154)));
    g5.addRow(new ColorDescriptor(BAD, "SKIP", new Color(110, 116, 130)));
    g5.addRow(new ColorDescriptor(TXT, "Text", new Color(150, 156, 170)));
    g5.addRow(new ColorDescriptor(ENTRY_C, "Entry-Linie", new Color(180, 184, 195)));
    g5.addRow(new ColorDescriptor(SL_C, "SL-Linie", new Color(200, 80, 80)));
    g5.addRow(new ColorDescriptor(TP_C, "TP-Linie", new Color(38, 166, 154)));
    g5.addRow(new FontDescriptor(FONT, "Schrift", defaults.getFont()));
    var g6 = t2.addGroup("Stil");
    g6.addRow(new IntegerDescriptor(MARK_SIZE, "Marker-Groesse", 5, 2, 20, 1));
    List<NVP> sg = new java.util.ArrayList<>();
    sg.add(new NVP("An jeder Kerze", SIGN_CANDLE));
    sg.add(new NVP("Aus", SIGN_OFF));
    g6.addRow(new DiscreteDescriptor(CANDLE_SIGN, "Zeichen an jeder Kerze (Chart)", SIGN_OFF, sg));
    g6.addRow(new BooleanDescriptor(SIGN_OUTSIDE, "Zeichen auch ausserhalb Zeitfenster", false));
    g6.addRow(new BooleanDescriptor(SHOW_SCORE, "Score unter dem Marker", true));
    g6.addRow(new BooleanDescriptor(FILL_ZONES, "SL/TP-Zonen fuellen", false));

    var rd = createRD();
    rd.declareSignal(Signals.LONG_TAKE, "EMA9 Bull Flag TAKE");
    rd.declareSignal(Signals.SHORT_TAKE, "EMA9 Bear Flag TAKE");
  }

  @Override
  public void onLoad(Defaults defaults)
  {
    labels = new Labels();
  }

  // ================================================================== Daten

  @Override
  protected void calculateValues(DataContext ctx)
  {
    lastCtx = ctx;
    instr = ctx.getInstrument();
    DataSeries s = ctx.getDataSeries();
    if (instr != null && s != null && s.size() > 0) {
      synchronized (this) {
        stats.clear();
        cursorTime = s.getStartTime(Math.max(0, s.size() - 3000));
        cursorCount = 0;
      }
      sync(ctx, dataNow(ctx, 0));
    }
    super.calculateValues(ctx);
    memo.clear();
    clearFigures();
    if (panel()) return;
    if (labels == null) labels = new Labels();
    addFigure(labels);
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
    super.onBarUpdate(ctx);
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

  private synchronized void sync(DataContext ctx, long now)
  {
    if (instr == null || now < cursorTime) return;
    DataSeries s = ctx.getDataSeries();
    if (s == null || s.size() == 0) return;
    final long from = cursorTime;
    final int skip = cursorCount;
    final int[] seen = { 0 };
    final int[] hint = { Math.max(0, findBar(s, from)) };
    try {
      instr.forEachTick(from, now + 1, false, tick -> {
        long t = tick.getTime();
        if (t < from || t > now) return;
        if (t == from && seen[0] < skip) { seen[0]++; return; }
        if (t == cursorTime) cursorCount++; else if (t > cursorTime) { cursorTime = t; cursorCount = 1; }
        int i = hint[0];
        while (i + 1 < s.size() && s.getStartTime(i + 1) <= t) i++;
        hint[0] = i;
        if (s.getStartTime(i) <= t) add(s.getStartTime(i), tick);
      });
    } catch (Throwable ex) { /* keine Tick-Historie -> Absorption neutral */ }
  }

  private synchronized void countTick(DataContext ctx, Tick tick)
  {
    long t = tick.getTime();
    if (t < cursorTime - 60_000L) { cursorTime = t; cursorCount = 0; }
    if (t < cursorTime) return;
    if (t == cursorTime) cursorCount++; else { cursorTime = t; cursorCount = 1; }
    DataSeries s = ctx.getDataSeries();
    if (s == null || s.size() == 0) return;
    int i = findBar(s, t);
    if (i >= 0) add(s.getStartTime(i), tick);
  }

  private void add(long barStart, Tick tick)
  {
    long v = tick.getVolume();
    if (v <= 0) return;
    long[] st = stats.computeIfAbsent(barStart, k -> new long[2]);
    synchronized (st) { st[0] += v; st[1] += tick.isAskTick() ? v : -v; }
  }

  private static int findBar(DataSeries s, long t)
  {
    int lo = 0, hi = s.size() - 1, ans = -1;
    while (lo <= hi) {
      int m = (lo + hi) >>> 1;
      if (s.getStartTime(m) <= t) { ans = m; lo = m + 1; } else hi = m - 1;
    }
    return ans;
  }

  // ================================================================== Berechnung

  @Override
  protected void calculate(int i, DataContext ctx)
  {
    lastCtx = ctx;
    DataSeries s = ctx.getDataSeries();
    int len = getSettings().getInteger(EMA_LEN, 9);
    double c = s.getClose(i);
    double prev = i > 0 ? s.getDouble(i - 1, Values.EMA, c) : c;
    s.setDouble(i, Values.EMA, i > 0 ? prev + 2.0 / (len + 1) * (c - prev) : c);

    boolean complete = i < s.size() - 1 || s.isComplete(i);
    if (!complete) return;
    int thr = getSettings().getInteger(THRESHOLD, 60);
    if (panel()) { panelValue(s, i, thr); return; }
    for (int d : new int[] { +1, -1 }) {
      Result r = evaluate(s, i, d);
      if (r != null && r.q >= thr && i >= s.size() - 2) {
        ctx.signal(i, d > 0 ? Signals.LONG_TAKE : Signals.SHORT_TAKE,
            (d > 0 ? "EMA9 Bull Flag TAKE " : "EMA9 Bear Flag TAKE ") + r.q, c);
      }
    }
  }

  /**
   * Score fuer JEDE Kerze (0-100): wie nah ist die Kerze an einem guten EMA9-Bounce-Flag-Entry in ihre Richtung
   * (Body ueber EMA = long, unter EMA = short). Nur ein komplett gueltiges Setup kann die TAKE-Schwelle erreichen;
   * alles andere wird bei Schwelle-1 gedeckelt.  return {score, dir}
   */
  double[] candleScore(DataSeries s, int i, int cap)
  {
    int d = side(s, i);
    if (d == 0) return new double[] { 0, 0 };
    Result r = evaluate(s, i, d);
    if (r != null) return new double[] { r.q, d };
    var set = getSettings();
    int maxPb = set.getInteger(MAX_PB, 6), look = set.getInteger(LOOK, 12), atrLen = set.getInteger(ATR_LEN, 20);
    if (i < look * 2 + maxPb + 2 || i < atrLen + 6) return new double[] { 0, d };
    double sumR = 0;
    for (int j = i - atrLen; j < i; j++) sumR += s.getHigh(j) - s.getLow(j);
    double atr = sumR / atrLen;
    if (atr <= 0) return new double[] { 0, d };
    double slope = d * (s.getDouble(i, Values.EMA, 0) - s.getDouble(i - 5, Values.EMA, 0)) / atr;
    double fCalm = lin(-slope, -1.5, -0.3);
    double best = 0;
    for (int k = 1; k <= maxPb; k++) {
      int ps = i - k + 1;
      boolean bodiesOk = true;
      for (int j = ps; j <= i; j++) if (bodyLo(s, j, d) <= E(s, j, d)) { bodiesOk = false; break; }
      if (!bodiesOk) break;
      int ws = ps - look;
      int ie = ws; double top = X(s, ws, d);
      for (int j = ws + 1; j < ps; j++) if (X(s, j, d) > top) { top = X(s, j, d); ie = j; }
      double pbMax = -Double.MAX_VALUE, pbl = Double.MAX_VALUE, near = Double.MAX_VALUE; int ti = i;
      for (int j = ps; j <= i; j++) {
        pbMax = Math.max(pbMax, X(s, j, d));
        pbl = Math.min(pbl, Y(s, j, d));
        double diff = Y(s, j, d) - E(s, j, d);
        if (diff < near) { near = diff; ti = j; }
      }
      int from = Math.max(0, ie - look);
      double bot = Y(s, from, d);
      for (int j = from + 1; j <= ie; j++) bot = Math.min(bot, Y(s, j, d));
      double pole = top - bot, ret = (top - pbl) / Math.max(pole, 1e-9);
      boolean under = pbMax < top;
      double fPole = lin(pole / atr, 0.5, 2.0);
      double fRet = under && ret >= 0.15 && ret <= 0.618 ? 0.3 + 0.7 * lin(ret, 0.25, 0.55) : under ? 0.15 : 0;
      double dist = near / atr;   // <=0 = Docht an/durch EMA
      double fTouch = dist <= 0 ? 0.5 + 0.5 * lin(-dist, 0, 0.25) : 0.5 * lin(-dist, -0.6, 0);
      double fRoom = under ? lin((top - X(s, i, d)) / atr, 0.3, 1.5) : 0;
      double fAbs = 0.5;
      long[] st = stats.get(s.getStartTime(ti));
      if (st != null && st[0] > 0) {
        long delta; synchronized (st) { delta = st[1]; }
        fAbs = (d * delta < 0 && d * (s.getClose(ti) - s.getOpen(ti)) >= 0) ? 1 : 0;
      }
      double sc = 100 * (fPole + fRet + fTouch + fRoom + fAbs + fCalm) / 6;
      best = Math.max(best, sc);
    }
    return new double[] { Math.min(best, cap), d };
  }

  /** Panel: ein Balken pro Kerze, Hoehe = Kerzen-Score. */
  private void panelValue(DataSeries s, int i, int thr)
  {
    var set = getSettings();
    Color good = set.getColor(GOOD, new Color(38, 166, 154)), bad = set.getColor(BAD, new Color(110, 116, 130)),
        red = set.getColor(SL_C, new Color(200, 80, 80));
    boolean inWin = inWindow(s.getEndTime(i)) || !set.getBoolean(USE_WINDOW, true);
    int trig = set.getInteger(TRIG_THR, 70);
    double[] cs = candleScore(s, i, 100);
    double v = cs[0]; int d = (int) cs[1];
    Color base = d > 0 ? good : d < 0 ? red : bad;
    int alpha = v >= trig ? 240 : 85;
    if (!inWin) alpha = 30;
    Color c = new Color(base.getRed(), base.getGreen(), base.getBlue(), alpha);
    s.setDouble(i, Values.SCORE, d < 0 && set.getBoolean(PANEL_SIGNED, false) ? -v : v);
    s.setBarColor(i, Values.SCORE, c);
    if (inWin && v >= trig && i >= s.size() - 2 && lastCtx != null)
      lastCtx.signal(i, d > 0 ? Signals.LONG_TAKE : Signals.SHORT_TAKE,
          (d > 0 ? "EMA9 Long-Trigger " : "EMA9 Short-Trigger ") + Math.round(v), s.getClose(i));
  }

  static final class Result
  {
    int q, k;
    double[] f = new double[5];
    boolean hasDelta;
    double ret, pierce, room, slope, entry, top;
  }

  private static double lin(double x, double lo, double hi)
  {
    double v = (x - lo) / (hi - lo);
    return v < 0 ? 0 : v > 1 ? 1 : v;
  }

  private double X(DataSeries s, int i, int d) { return d > 0 ? s.getHigh(i) : -s.getLow(i); }
  private double Y(DataSeries s, int i, int d) { return d > 0 ? s.getLow(i) : -s.getHigh(i); }
  private double E(DataSeries s, int i, int d) { return d * s.getDouble(i, Values.EMA, s.getClose(i)); }
  private double bodyLo(DataSeries s, int i, int d) { return Math.min(d * s.getOpen(i), d * s.getClose(i)); }

  private boolean inWindow(long barEnd)
  {
    var set = getSettings();
    if (!set.getBoolean(USE_WINDOW, true)) return true;
    try {
      ZoneId z = ZoneId.of(set.getString(TZ, "America/New_York"));
      ZonedDateTime zt = Instant.ofEpochMilli(barEnd).atZone(z);
      int m = zt.getHour() * 60 + zt.getMinute();
      return m >= hhmm(set.getString(WIN_FROM, "09:35")) && m <= hhmm(set.getString(WIN_TO, "11:00"));
    } catch (Exception ex) { return true; }
  }

  private static int hhmm(String s)
  {
    String[] p = s.trim().split(":");
    return Integer.parseInt(p[0].trim()) * 60 + (p.length > 1 ? Integer.parseInt(p[1].trim()) : 0);
  }

  /** Signalkerze s in Richtung d bewerten. null = kein gueltiges Setup. */
  Result evaluate(DataSeries s, int si, int d) { return evaluate(s, si, d, null); }

  /** why[0] = Grund, warum kein Setup (weitester erreichter Pruefschritt). */
  Result evaluate(DataSeries s, int si, int d, String[] why)
  {
    int stage = 0;
    var set = getSettings();
    int maxPb = set.getInteger(MAX_PB, 6), look = set.getInteger(LOOK, 12), atrLen = set.getInteger(ATR_LEN, 20);
    double poleMin = set.getInteger(POLE_MIN, 20) / 10.0;
    if (si < look * 2 + maxPb + 2 || si < atrLen + 6) { if (why != null) why[0] = "zu wenig Historie"; return null; }
    if (!inWindow(s.getEndTime(si))) { if (why != null) why[0] = "ausserhalb Zeitfenster"; return null; }

    double sumR = 0;
    for (int j = si - atrLen; j < si; j++) sumR += s.getHigh(j) - s.getLow(j);
    double atr = sumR / atrLen;
    if (atr <= 0) return null;

    for (int k = 1; k <= maxPb; k++) {
      int ps = si - k + 1;
      // kein Body an der EMA
      boolean bodiesOk = true;
      for (int j = ps; j <= si; j++) if (bodyLo(s, j, d) <= E(s, j, d)) { bodiesOk = false; break; }
      if (!bodiesOk) {
        if (why != null && stage < 1) { stage = 1; why[0] = k == 1 ? "Body beruehrt die EMA9" : "Body im Pullback beruehrt die EMA9"; }
        break;
      }
      // mind. ein Docht beruehrt die EMA
      boolean touch = false;
      for (int j = ps; j <= si; j++) if (Y(s, j, d) <= E(s, j, d)) { touch = true; break; }
      if (!touch) { if (why != null && stage < 2) { stage = 2; why[0] = "kein Docht an der EMA9 (kein Bounce)"; } continue; }
      int ws = ps - look;
      int ie = ws; double top = X(s, ws, d);
      for (int j = ws + 1; j < ps; j++) if (X(s, j, d) > top) { top = X(s, j, d); ie = j; }
      double pbMax = -Double.MAX_VALUE;
      for (int j = ps; j <= si; j++) pbMax = Math.max(pbMax, X(s, j, d));
      if (pbMax >= top) { if (why != null && stage < 3) { stage = 3; why[0] = "neues Hoch/Tief statt Pullback"; } continue; }
      int from = Math.max(0, ie - look);
      double bot = Y(s, from, d);
      for (int j = from + 1; j <= ie; j++) bot = Math.min(bot, Y(s, j, d));
      double pole = top - bot;
      double pbl = Double.MAX_VALUE;
      for (int j = ps; j <= si; j++) pbl = Math.min(pbl, Y(s, j, d));
      double ret = (top - pbl) / Math.max(pole, 1e-9);
      if (pole < poleMin * atr || ret > 0.618 || ret < 0.15) {
        if (why != null && stage < 4) {
          stage = 4;
          why[0] = pole < poleMin * atr ? "keine Flagge: Pole zu klein (" + String.format("%.1f", pole / atr) + " ATR)"
              : ret > 0.618 ? "Pullback zu tief (" + Math.round(ret * 100) + "%)" : "Pullback zu flach (" + Math.round(ret * 100) + "%)";
        }
        continue;
      }

      // ---- Setup gueltig -> Faktoren
      Result r = new Result();
      r.k = k; r.ret = ret;
      double pierce = 0; int ti = ps; double best = Double.MAX_VALUE;
      for (int j = ps; j <= si; j++) {
        double diff = Y(s, j, d) - E(s, j, d);
        pierce = Math.max(pierce, -diff);
        if (diff < best) { best = diff; ti = j; }
      }
      r.pierce = pierce / atr;
      r.room = (top - X(s, si, d)) / atr;
      r.slope = d * (s.getDouble(si, Values.EMA, 0) - s.getDouble(si - 5, Values.EMA, 0)) / atr;
      r.f[0] = lin(ret, 0.25, 0.55);
      r.f[1] = lin(r.pierce, 0.0, 0.25);
      r.f[2] = lin(r.room, 0.3, 1.5);
      long[] st = stats.get(s.getStartTime(ti));
      if (st != null && st[0] > 0) {
        long delta;
        synchronized (st) { delta = st[1]; }
        boolean candleWith = d * (s.getClose(ti) - s.getOpen(ti)) >= 0;
        r.f[3] = (d * delta < 0 && candleWith) ? 1 : 0;
        r.hasDelta = true;
      } else {
        r.f[3] = 0.5;   // ohne Tick-Daten neutral
      }
      r.f[4] = lin(-r.slope, -1.5, -0.3);
      double sum = 0;
      for (double f : r.f) sum += f;
      r.q = (int) Math.round(100 * sum / 5);
      double tick = instr != null && instr.getTickSize() > 0 ? instr.getTickSize() : 0;
      r.entry = d > 0 ? s.getHigh(si) + tick : s.getLow(si) - tick;
      r.top = d * top;
      return r;
    }
    if (why != null && why[0] == null) why[0] = "kein Setup";
    return null;
  }

  /** Seite einer Kerze: +1 Body ueber EMA, -1 Body unter EMA, 0 Body an der EMA */
  private int side(DataSeries s, int i)
  {
    double e = s.getDouble(i, Values.EMA, s.getClose(i));
    double lo = Math.min(s.getOpen(i), s.getClose(i)), hi = Math.max(s.getOpen(i), s.getClose(i));
    return lo > e ? 1 : hi < e ? -1 : 0;
  }

  private String reasonText(DataSeries s, int i)
  {
    int sd = side(s, i);
    if (sd == 0) return "Kein Setup: Body beruehrt die EMA9";
    String[] why = new String[1];
    Result r = evaluate(s, i, sd, why);
    if (r != null) return explain(s, i, sd);
    return "Kein Setup (" + (sd > 0 ? "Long" : "Short") + "-Seite): " + why[0];
  }

  private String explain(DataSeries s, int i, int d)
  {
    Result r = evaluate(s, i, d);
    if (r == null) return null;
    int thr = getSettings().getInteger(THRESHOLD, 60);
    return (d > 0 ? "EMA9 BULL FLAG  " : "EMA9 BEAR FLAG  ") + r.q + (r.q >= thr ? "  -> TAKE" : "  -> SKIP") + "\n"
        + "Tiefe: " + p(r.f[0]) + "  (" + Math.round(r.ret * 100) + "% Retracement, " + r.k + " Kerzen)\n"
        + "Durchstich EMA: " + p(r.f[1]) + "  (" + String.format("%.2f", r.pierce) + " ATR)\n"
        + "Platz bis Swing: " + p(r.f[2]) + "  (" + String.format("%.2f", r.room) + " ATR)\n"
        + "Absorption: " + (r.hasDelta ? (r.f[3] > 0 ? "JA" : "nein") : "keine Tick-Daten") + "\n"
        + "Ruhe (EMA-Steigung): " + p(r.f[4]) + "  (" + String.format("%.2f", r.slope) + " ATR / 5 Kerzen)\n"
        + "Entry " + (d > 0 ? "Buy" : "Sell") + "-Stop: " + (instr != null ? instr.format(r.entry) : String.valueOf(r.entry));
  }

  private static String p(double f) { return String.valueOf(Math.round(f * 100)); }

  // ================================================================== Trade-Simulation

  static final int PENDING = 0, CANCELLED = 1, OPEN = 2, WIN = 3, LOSS = 4, TIMEOUT = 5;

  static final class Trade
  {
    int si, d, q, status = PENDING, fill = -1, end = -1;
    boolean take;
    double entry, sl, tp, pts;
    Result r;
  }

  private final Map<Long, Object> memo = new ConcurrentHashMap<>();
  private static final Object NONE = new Object();

  private Result cached(DataSeries s, int i, int d)
  {
    boolean complete = i < s.size() - 1 || s.isComplete(i);
    if (!complete) return null;
    long key = s.getStartTime(i) * 2 + (d > 0 ? 1 : 0);
    Object o = memo.get(key);
    if (o == null) {
      Result r = evaluate(s, i, d);
      // Absorption kann durch spaeter geladene Ticks noch wechseln -> nur mit Delta cachen
      if (r == null || r.hasDelta) memo.put(key, r == null ? NONE : r);
      return r;
    }
    return o == NONE ? null : (Result) o;
  }

  /** Eine Order pro Pullback: neue Signalkerze ersetzt die alte, nach Fill keine neuen Signale bis SL/TP. */
  List<Trade> simulate(DataSeries s, int d, int from)
  {
    var set = getSettings();
    int thr = set.getInteger(THRESHOLD, 60);
    double slP = set.getDouble(SL_PTS, 20), tpP = set.getDouble(TP_PTS, 60);
    int n = s.size();
    List<Trade> out = new java.util.ArrayList<>();
    Trade cur = null;
    for (int j = Math.max(1, from); j < n; j++) {
      boolean complete = j < n - 1 || s.isComplete(j);
      if (cur != null && cur.status == PENDING) {
        boolean hit = d > 0 ? s.getHigh(j) >= cur.entry : s.getLow(j) <= cur.entry;
        if (hit) {
          cur.status = OPEN; cur.fill = j;
        } else if (complete) {
          Result nr = cached(s, j, d);
          if (nr != null) { out.remove(cur); cur = null; }
          else if (j - cur.si >= 3) { cur.status = CANCELLED; cur.end = j; cur = null; }
        }
      }
      if (cur != null && cur.status == OPEN) {
        boolean sHit = d > 0 ? s.getLow(j) <= cur.sl : s.getHigh(j) >= cur.sl;
        boolean tHit = d > 0 ? s.getHigh(j) >= cur.tp : s.getLow(j) <= cur.tp;
        if (sHit) { cur.status = LOSS; cur.end = j; cur.pts = -slP; cur = null; continue; }
        if (tHit) { cur.status = WIN; cur.end = j; cur.pts = tpP; cur = null; continue; }
        if (j - cur.fill >= 60 && complete) {
          cur.status = TIMEOUT; cur.end = j; cur.pts = d * (s.getClose(j) - cur.entry); cur = null;
        }
        continue;
      }
      if (cur == null && complete) {
        Result r = cached(s, j, d);
        if (r != null) {
          Trade t = new Trade();
          t.si = j; t.d = d; t.r = r; t.q = r.q; t.take = r.q >= thr;
          t.entry = r.entry; t.sl = r.entry - d * slP; t.tp = r.entry + d * tpP;
          out.add(t);
          // SKIP-Setups bekommen keine Order, ersetzen aber die Kette nicht
          cur = t.take ? t : null;
        }
      }
    }
    return out;
  }

  // ================================================================== Zeichnen

  private class Labels extends Figure
  {
    private final List<Object[]> hits = new CopyOnWriteArrayList<>();

    @Override public boolean isVisible(DrawContext ctx) { return true; }

    @Override
    public boolean contains(double x, double y, DrawContext ctx)
    {
      for (Object[] h : hits) if (((Rectangle) h[0]).contains(x, y)) return true;
      return false;
    }

    @Override
    public String getPopupMessage(double x, double y, DrawContext ctx)
    {
      DataContext dc = lastCtx;
      if (dc == null) return null;
      for (Object[] h : hits)
        if (((Rectangle) h[0]).contains(x, y)) {
          int hd = (Integer) h[2];
          return hd == 0 ? reasonText(dc.getDataSeries(), (Integer) h[1]) : explain(dc.getDataSeries(), (Integer) h[1], hd);
        }
      return null;
    }

    private Rectangle grow(Rectangle r) { r.grow(3, 3); return r; }

    private Color a(Color c, int alpha) { return new Color(c.getRed(), c.getGreen(), c.getBlue(), alpha); }

    @Override
    public void draw(Graphics2D gc, DrawContext ctx)
    {
      DataContext dc = lastCtx;
      if (dc == null) return;
      DataSeries s = dc.getDataSeries();
      if (s == null || s.size() == 0) return;
      var set = getSettings();
      boolean showSkip = set.getBoolean(SHOW_SKIP, true), levels = set.getBoolean(SHOW_LEVELS, true),
          showScore = set.getBoolean(SHOW_SCORE, true), fill = set.getBoolean(FILL_ZONES, false);
      int ms = set.getInteger(MARK_SIZE, 5);
      Color good = set.getColor(GOOD, new Color(38, 166, 154)), bad = set.getColor(BAD, new Color(110, 116, 130)),
          txt = set.getColor(TXT, new Color(150, 156, 170)), ec = set.getColor(ENTRY_C, new Color(180, 184, 195)),
          sc = set.getColor(SL_C, new Color(200, 80, 80)), tc = set.getColor(TP_C, new Color(38, 166, 154));
      FontInfo fi = set.getFont(FONT);
      Font font = fi != null && fi.getFont() != null ? fi.getFont() : ctx.getDefaults().getFont();
      Font small = font.deriveFont(Math.max(9f, font.getSize2D() - 2f));
      gc.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
      gc.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
      gc.setFont(small);
      FontMetrics fm = gc.getFontMetrics();
      Rectangle b = ctx.getBounds();
      hits.clear();
      double bw = Math.max(1, ctx.getBarWidthAsDouble());
      int n = s.size();
      int first = 0;
      for (int i = n - 1; i >= 0; i--) if (ctx.translateTime(s.getStartTime(i)) < b.x) { first = i; break; }
      int from = Math.max(0, first - 80);
      BasicStroke thin = new BasicStroke(1f), dash = new BasicStroke(1f, BasicStroke.CAP_BUTT, BasicStroke.JOIN_MITER, 10f, new float[] { 4f, 3f }, 0f);

      int wins = 0, losses = 0; double pts = 0;
      Map<Integer, Trade> sigTrades = new java.util.HashMap<>();
      for (int d : new int[] { +1, -1 }) {
        for (Trade t : simulate(s, d, 0)) {
          sigTrades.merge(t.si, t, (o1, o2) -> o2.take && !o1.take ? o2 : o1);
          if (t.take && t.status >= WIN) { if (t.pts > 0) wins++; else losses++; pts += t.pts; }
          if (t.si < from) continue;
          int x = ctx.translateTime(s.getStartTime(t.si));
          if (x > b.x + b.width + 50) continue;
          if (!t.take && !showSkip) continue;

          // Levels: duenne Linien, nur TAKE mit Fill oder offener Order
          if (t.take && levels && t.status != CANCELLED) {
            int x2 = t.end >= 0 ? ctx.translateTime(s.getStartTime(t.end)) : (int) Math.round(x + (t.status == PENDING ? 4 : set.getInteger(LEVEL_BARS, 15)) * bw);
            int x1 = x + (int) (bw / 2);
            int ye = ctx.translateValue(t.entry), ys = ctx.translateValue(t.sl), yt = ctx.translateValue(t.tp);
            if (fill) {
              gc.setColor(a(tc, 22)); gc.fillRect(x1, Math.min(ye, yt), x2 - x1, Math.abs(yt - ye));
              gc.setColor(a(sc, 22)); gc.fillRect(x1, Math.min(ye, ys), x2 - x1, Math.abs(ys - ye));
            }
            gc.setStroke(dash); gc.setColor(a(ec, 170)); gc.drawLine(x1, ye, x2, ye);
            if (t.status != PENDING) {
              gc.setStroke(thin);
              gc.setColor(a(sc, 150)); gc.drawLine(x1, ys, x2, ys);
              gc.setColor(a(tc, 150)); gc.drawLine(x1, yt, x2, yt);
            }
            if (t.status >= WIN) {
              String rs = (t.pts >= 0 ? "+" : "") + fmtPts(t.pts);
              int ry = t.status == WIN ? yt : t.status == LOSS ? ys : ctx.translateValue(s.getClose(t.end));
              gc.setColor(t.pts >= 0 ? tc : sc);
              gc.drawString(rs, x2 + 4, ry + fm.getAscent() / 2 - 1);
            }
          }

          // Marker: kleines Dreieck unter (long) / ueber (short) der Kerze
          int cx = x + (int) Math.round(bw / 2);
          int gap = 4;
          int tipY = t.d > 0 ? ctx.translateValue(s.getLow(t.si)) + gap : ctx.translateValue(s.getHigh(t.si)) - gap;
          int baseY = tipY + t.d * (int) Math.round(ms * 1.6);
          java.awt.Polygon tri = new java.awt.Polygon(new int[] { cx, cx - ms, cx + ms }, new int[] { tipY, baseY, baseY }, 3);
          if (t.take && t.status != CANCELLED) {
            gc.setColor(good); gc.fillPolygon(tri);
          } else {
            gc.setStroke(thin); gc.setColor(t.take ? a(good, 140) : a(bad, 170)); gc.drawPolygon(tri);
          }
          Rectangle rr = tri.getBounds(); rr.grow(3, 3);
          if (showScore && t.take) {
            String q = String.valueOf(t.q);
            int ty = t.d > 0 ? baseY + 2 + fm.getAscent() : baseY - 2 - fm.getDescent();
            int tx = cx - fm.stringWidth(q) / 2;
            gc.setColor(t.status == CANCELLED ? a(txt, 120) : txt);
            gc.drawString(q, tx, ty);
            rr.add(new Rectangle(tx, ty - fm.getAscent(), fm.stringWidth(q), fm.getHeight()));
          }
          hits.add(new Object[] { rr, t.si, t.d });
        }
      }

      String mode = set.getString(CANDLE_SIGN, SIGN_OFF);
      if (!SIGN_OFF.equals(mode)) {
        boolean outside = set.getBoolean(SIGN_OUTSIDE, false);
        int thr = set.getInteger(THRESHOLD, 60);
        int r0 = Math.max(2, (int) Math.round(Math.min(ms * 0.6, bw * 0.3)));
        for (int i = Math.max(0, first); i < n; i++) {
          if (i == n - 1 && !s.isComplete(i)) continue;
          int x = ctx.translateTime(s.getStartTime(i));
          if (x > b.x + b.width) break;
          int cx = x + (int) Math.round(bw / 2);
          boolean inWin = inWindow(s.getEndTime(i));
          if (!inWin && !outside) continue;
          Trade t = sigTrades.get(i);
          int sd = t != null ? t.d : side(s, i);
          Result r = t != null ? t.r : (sd != 0 ? cached(s, i, sd) : null);
          int cy;
          cy = sd >= 0 ? ctx.translateValue(s.getLow(i)) + 4 + ms * 2 : ctx.translateValue(s.getHigh(i)) - 4 - ms * 2;
          Rectangle rr;
          if (r != null) {
            // Setup-Kerze: Dreieck (gefuellt = TAKE-Order, hohl = SKIP / ersetzte Order)
            if (t != null) continue;   // an der Kerze schon gezeichnet
            int h2 = (int) Math.round(ms * 0.8);
            java.awt.Polygon tri = sd > 0
                ? new java.awt.Polygon(new int[] { cx, cx - ms + 1, cx + ms - 1 }, new int[] { cy - h2, cy + h2, cy + h2 }, 3)
                : new java.awt.Polygon(new int[] { cx, cx - ms + 1, cx + ms - 1 }, new int[] { cy + h2, cy - h2, cy - h2 }, 3);
            boolean tk = r.q >= thr;
            if (t != null && t.take && t.status != CANCELLED) { gc.setColor(good); gc.fillPolygon(tri); }
            else { gc.setStroke(thin); gc.setColor(tk ? a(good, 160) : a(bad, 190)); gc.drawPolygon(tri); }
            rr = tri.getBounds();
            hits.add(new Object[] { grow(rr), i, sd });
          } else {
            // kein Setup: kleiner Punkt, Farbe = Seite der EMA (Body ueber / unter / an der EMA)
            Color c = sd > 0 ? a(good, 110) : sd < 0 ? a(sc, 110) : a(bad, 90);
            if (!inWin) c = a(c, 45);
            gc.setColor(c);
            gc.fillOval(cx - r0 / 2 - 1, cy - r0 / 2 - 1, r0 + 1, r0 + 1);
            rr = new Rectangle(cx - r0, cy - r0, r0 * 2, r0 * 2);
            hits.add(new Object[] { grow(rr), i, 0 });
          }
        }
      }

      if (set.getBoolean(SHOW_STATS, true) && wins + losses > 0) {
        int tr = wins + losses;
        String l = "EMA9 Flag  " + wins + "W / " + losses + "L  (" + Math.round(100.0 * wins / tr) + "%)  "
            + (pts >= 0 ? "+" : "") + fmtPts(pts) + " Pkt";
        gc.setColor(a(txt, 200));
        gc.drawString(l, b.x + 8, b.y + 6 + fm.getAscent());
      }
    }
  }

  private static String fmtPts(double p)
  {
    return Math.abs(p - Math.rint(p)) < 1e-6 ? String.valueOf((long) Math.rint(p)) : String.format("%.2f", p);
  }
}
