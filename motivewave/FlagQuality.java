package flagquality;

import java.awt.Color;
import java.awt.Font;
import java.awt.FontMetrics;
import java.awt.Graphics2D;
import java.awt.Rectangle;
import java.awt.RenderingHints;

import com.motivewave.platform.sdk.common.DataContext;
import com.motivewave.platform.sdk.common.DataSeries;
import com.motivewave.platform.sdk.common.Defaults;
import com.motivewave.platform.sdk.common.DrawContext;
import com.motivewave.platform.sdk.common.FontInfo;
import com.motivewave.platform.sdk.common.desc.BooleanDescriptor;
import com.motivewave.platform.sdk.common.desc.ColorDescriptor;
import com.motivewave.platform.sdk.common.desc.FontDescriptor;
import com.motivewave.platform.sdk.common.desc.IntegerDescriptor;
import com.motivewave.platform.sdk.draw.Figure;
import com.motivewave.platform.sdk.study.Study;
import com.motivewave.platform.sdk.study.StudyHeader;

/**
 * Flag Quality
 *
 * Bewertet fuer eine Trigger-Kerze (Kerze in Trade-Richtung, bricht das Hoch/Tief der Vorkerze)
 * die Qualitaet des Bull/Bear-Flags dahinter. 0-100, TAKE ab Schwelle (Standard 70).
 *
 * 5 Faktoren (gleich gewichtet), im Backtest (BTC/ETH, 1-5 Min, ~60k Flags) out-of-sample stabil:
 *   1. Pole-Staerke      - Pole-Hoehe in ATR            (2 ATR -> 0, 5 ATR -> 100)
 *   2. Flacher Pullback  - Retracement des Poles        (61.8% -> 0, 25% -> 100)
 *   3. Enger Stop        - Risiko / Pole-Hoehe          (60% -> 0, 15% -> 100)
 *   4. Volumen-Dry-up    - Pullback-Vol/Kerze vs Pole-Vol/Kerze (1.2 -> 0, 0.3 -> 100)
 *   5. Momentum          - Abstand Close zur EMA20 in ATR (-0.5 -> 0, +2.5 -> 100)
 *
 * Braucht nur OHLC + Volumen (keine Tick-Daten) -> funktioniert live, im Replay und im Backtest gleich.
 */
@StudyHeader(
    namespace = "com.custom.flagquality",
    id = "FLAG_QUALITY",
    name = "Flag Quality (Take/Skip)",
    label = "Flag Quality",
    desc = "Bewertet Bull/Bear-Flag-Trigger-Kerzen 0-100 (Pole, Pullback-Tiefe, Stop, Volumen-Dry-up, Momentum).",
    menu = "Custom",
    overlay = true,
    signals = true,
    requiresVolume = true,
    requiresBarUpdates = true)
public class FlagQuality extends Study
{
  enum Values { EMA, QL, QS }
  enum Signals { LONG_TAKE, SHORT_TAKE }

  private static final String THRESHOLD = "threshold", MAX_PB = "maxPb", POLE_WIN = "poleWin", POLE_MIN = "poleMinAtr10",
      ATR_LEN = "atrLen", EMA_LEN = "emaLen", SHOW_SKIP = "showSkip", SHOW_LIVE = "showLive",
      GOOD = "good", MID = "mid", BAD = "bad", TXT = "txt", FONT = "font";

  private volatile DataContext lastCtx;
  private Labels labels;

  // ================================================================ Settings

  @Override
  public void initialize(Defaults defaults)
  {
    var sd = createSD();
    var t = sd.addTab("Allgemein");
    var g = t.addGroup("Bewertung");
    g.addRow(new IntegerDescriptor(THRESHOLD, "TAKE-Schwelle", 70, 1, 100, 1));
    g.addRow(new BooleanDescriptor(SHOW_SKIP, "Auch Scores unter der Schwelle anzeigen", true));
    g.addRow(new BooleanDescriptor(SHOW_LIVE, "Laufende Kerze live bewerten", true));
    var g2 = t.addGroup("Flag-Definition (wie im Backtest)");
    g2.addRow(new IntegerDescriptor(MAX_PB, "Max. Pullback-Kerzen", 6, 1, 20, 1));
    g2.addRow(new IntegerDescriptor(POLE_WIN, "Pole-Suchfenster (Kerzen)", 12, 3, 60, 1));
    g2.addRow(new IntegerDescriptor(POLE_MIN, "Min. Pole-Hoehe (ATR x10)", 20, 5, 100, 1));
    g2.addRow(new IntegerDescriptor(ATR_LEN, "ATR-Laenge", 20, 5, 200, 1));
    g2.addRow(new IntegerDescriptor(EMA_LEN, "Momentum-EMA", 20, 5, 200, 1));
    var t2 = sd.addTab("Anzeige");
    var g3 = t2.addGroup("Farben");
    g3.addRow(new ColorDescriptor(GOOD, "TAKE", new Color(40, 190, 110)));
    g3.addRow(new ColorDescriptor(MID, "Knapp darunter", new Color(220, 170, 40)));
    g3.addRow(new ColorDescriptor(BAD, "SKIP", new Color(200, 60, 70)));
    g3.addRow(new ColorDescriptor(TXT, "Text", new Color(240, 240, 240)));
    g3.addRow(new FontDescriptor(FONT, "Schrift", defaults.getFont()));

    var rd = createRD();
    rd.declareSignal(Signals.LONG_TAKE, "Bull Flag TAKE");
    rd.declareSignal(Signals.SHORT_TAKE, "Bear Flag TAKE");
  }

  @Override
  public void onLoad(Defaults defaults)
  {
    labels = new Labels();
  }

  @Override
  protected void calculateValues(DataContext ctx)
  {
    lastCtx = ctx;
    super.calculateValues(ctx);   // ruft calculate(i) fuer alle Kerzen
    clearFigures();
    if (labels == null) labels = new Labels();
    addFigure(labels);
  }

  // ================================================================ Berechnung

  @Override
  protected void calculate(int i, DataContext ctx)
  {
    lastCtx = ctx;
    DataSeries s = ctx.getDataSeries();
    int emaLen = getSettings().getInteger(EMA_LEN, 20);
    double c = s.getClose(i);
    double prev = i > 0 ? s.getDouble(i - 1, Values.EMA, c) : c;
    double k = 2.0 / (emaLen + 1);
    s.setDouble(i, Values.EMA, i > 0 ? prev + k * (c - prev) : c);

    Result L = evaluate(s, i, +1), S = evaluate(s, i, -1);
    s.setDouble(i, Values.QL, L == null ? null : (double) L.q);
    s.setDouble(i, Values.QS, S == null ? null : (double) S.q);

    boolean complete = i < s.size() - 1 || s.isComplete(i);
    if (complete) {
      int thr = getSettings().getInteger(THRESHOLD, 70);
      if (L != null && L.q >= thr) ctx.signal(i, Signals.LONG_TAKE, "Bull Flag TAKE " + L.q, c);
      if (S != null && S.q >= thr) ctx.signal(i, Signals.SHORT_TAKE, "Bear Flag TAKE " + S.q, c);
      s.setComplete(i);
    }
  }

  static final class Result
  {
    int q;
    double[] f = new double[5];
    double poleAtr, ret, riskPole, dry, emaDist;
    int pbBars;
  }

  private static double lin(double x, double lo, double hi)
  {
    double v = (x - lo) / (hi - lo);
    return v < 0 ? 0 : v > 1 ? 1 : v;
  }

  /** Bewertung der Kerze i als Flag-Trigger in Richtung d. null = keine Trigger-Kerze / kein gueltiges Flag. */
  Result evaluate(DataSeries s, int i, int d)
  {
    var set = getSettings();
    int maxPb = set.getInteger(MAX_PB, 6), poleWin = set.getInteger(POLE_WIN, 12), atrLen = set.getInteger(ATR_LEN, 20);
    double poleMin = set.getInteger(POLE_MIN, 20) / 10.0;
    if (i < poleWin + maxPb + 2 || i < atrLen + 1) return null;

    // Trigger: Kerze in Richtung und Bruch des Vorkerzen-Extrems
    if (d * (s.getClose(i) - s.getOpen(i)) <= 0) return null;
    if (X(s, i, d) <= X(s, i - 1, d)) return null;

    double sumR = 0;
    for (int j = i - atrLen; j < i; j++) sumR += s.getHigh(j) - s.getLow(j);
    double atr = sumR / atrLen;
    if (atr <= 0) return null;

    for (int kk = 1; kk <= maxPb; kk++) {
      int ps = i - kk, ws = ps - poleWin;
      if (ws < 0) break;
      int ie = ws; double top = X(s, ws, d);
      for (int j = ws + 1; j < ps; j++) { double x = X(s, j, d); if (x > top) { top = x; ie = j; } }
      int ib = ws; double bot = Y(s, ws, d);
      for (int j = ws + 1; j <= ie; j++) { double y = Y(s, j, d); if (y < bot) { bot = y; ib = j; } }
      double pole = top - bot;
      if (pole < poleMin * atr) continue;
      double pbMaxX = -Double.MAX_VALUE;
      for (int j = ps; j < i; j++) pbMaxX = Math.max(pbMaxX, X(s, j, d));
      if (pbMaxX > top) continue;
      double pbe = Double.MAX_VALUE;
      for (int j = ie + 1; j < i; j++) pbe = Math.min(pbe, Y(s, j, d));
      double ret = (top - pbe) / pole;
      if (ret > 0.618 || ret < 0.2) continue;
      boolean newTop = false;
      for (int j = ie + 1; j < ps; j++) if (X(s, j, d) >= top) { newTop = true; break; }
      if (newTop) continue;

      // ---- gueltiges Flag gefunden
      double stop = Math.min(pbe, Y(s, i, d));
      double entry = d * s.getClose(i);
      double risk = entry - stop;
      if (risk <= 0) return null;
      int nb = i - (ie + 1), npl = ie - ib + 1;
      double pbVol = 0, plVol = 0;
      for (int j = ie + 1; j < i; j++) pbVol += s.getVolume(j);
      for (int j = ib; j <= ie; j++) plVol += s.getVolume(j);
      double dry = (pbVol / Math.max(nb, 1)) / Math.max(plVol / npl, 1e-9);
      double ema = s.getDouble(i, Values.EMA, s.getClose(i));
      double emaDist = d * (s.getClose(i) - ema) / atr;

      Result r = new Result();
      r.poleAtr = pole / atr; r.ret = ret; r.riskPole = risk / pole; r.dry = dry; r.emaDist = emaDist; r.pbBars = nb;
      r.f[0] = lin(r.poleAtr, 2.0, 5.0);
      r.f[1] = lin(-ret, -0.618, -0.25);
      r.f[2] = lin(-r.riskPole, -0.6, -0.15);
      r.f[3] = lin(-dry, -1.2, -0.3);
      r.f[4] = lin(emaDist, -0.5, 2.5);
      double sum = 0;
      for (double f : r.f) sum += f;
      r.q = (int) Math.round(100 * sum / 5.0);
      return r;
    }
    return null;
  }

  /** "Extrem in Richtung": Hoch fuer long, -Tief fuer short. */
  private static double X(DataSeries s, int i, int d) { return d > 0 ? s.getHigh(i) : -s.getLow(i); }
  /** "Extrem gegen Richtung": Tief fuer long, -Hoch fuer short. */
  private static double Y(DataSeries s, int i, int d) { return d > 0 ? s.getLow(i) : -s.getHigh(i); }

  private String explain(DataSeries s, int i, int d)
  {
    Result r = evaluate(s, i, d);
    if (r == null) return null;
    int thr = getSettings().getInteger(THRESHOLD, 70);
    return (d > 0 ? "BULL FLAG " : "BEAR FLAG ") + r.q + (r.q >= thr ? "  -> TAKE" : "  -> SKIP") + "\n"
        + "Pole-Staerke: " + pct(r.f[0]) + "  (" + fmt(r.poleAtr) + " ATR)\n"
        + "Flacher Pullback: " + pct(r.f[1]) + "  (" + Math.round(r.ret * 100) + "% Retracement, " + r.pbBars + " Kerzen)\n"
        + "Enger Stop: " + pct(r.f[2]) + "  (Risiko " + Math.round(r.riskPole * 100) + "% vom Pole)\n"
        + "Volumen-Dry-up: " + pct(r.f[3]) + "  (Pullback " + Math.round(r.dry * 100) + "% vom Pole-Volumen)\n"
        + "Momentum: " + pct(r.f[4]) + "  (" + fmt(r.emaDist) + " ATR von EMA)";
  }

  private static String pct(double f) { return String.valueOf(Math.round(f * 100)); }
  private static String fmt(double v) { return String.format("%.1f", v); }

  // ================================================================ Zeichnen

  private class Labels extends Figure
  {
    private final java.util.List<Object[]> hits = new java.util.concurrent.CopyOnWriteArrayList<>(); // {Rectangle, idx, dir}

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
        if (((Rectangle) h[0]).contains(x, y)) return explain(dc.getDataSeries(), (Integer) h[1], (Integer) h[2]);
      return null;
    }

    @Override
    public void draw(Graphics2D gc, DrawContext ctx)
    {
      DataContext dc = lastCtx;
      if (dc == null) return;
      DataSeries s = dc.getDataSeries();
      if (s == null || s.size() == 0) return;
      var set = getSettings();
      int thr = set.getInteger(THRESHOLD, 70);
      boolean showSkip = set.getBoolean(SHOW_SKIP, true), showLive = set.getBoolean(SHOW_LIVE, true);
      Color good = set.getColor(GOOD, new Color(40, 190, 110)), mid = set.getColor(MID, new Color(220, 170, 40)),
          bad = set.getColor(BAD, new Color(200, 60, 70)), txt = set.getColor(TXT, new Color(240, 240, 240));
      FontInfo fi = set.getFont(FONT);
      Font font = fi != null && fi.getFont() != null ? fi.getFont() : ctx.getDefaults().getFont();
      gc.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
      gc.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
      gc.setFont(font);
      FontMetrics fm = gc.getFontMetrics();
      Rectangle b = ctx.getBounds();
      hits.clear();

      int n = s.size();
      for (int i = n - 1; i >= 0; i--) {
        int x = ctx.translateTime(s.getStartTime(i));
        if (x < b.x - 50) break;
        if (x > b.x + b.width + 50) continue;
        boolean live = i == n - 1 && !s.isComplete(i);
        if (live && !showLive) continue;
        for (int d : new int[] { +1, -1 }) {
          Double q = s.getDouble(i, d > 0 ? Values.QL : Values.QS);
          if (q == null) continue;
          int sc = q.intValue();
          if (sc < thr && !showSkip) continue;
          Color c = sc >= thr ? good : sc >= thr - 10 ? mid : bad;
          String t = (sc >= thr ? "✓" : "") + sc;
          if (!font.canDisplay('✓')) t = (sc >= thr ? "+" : "") + sc;
          int tw = fm.stringWidth(t) + 6, th = fm.getHeight();
          int y = d > 0 ? ctx.translateValue(s.getLow(i)) + 4 : ctx.translateValue(s.getHigh(i)) - 4 - th;
          Rectangle r = new Rectangle(x - tw / 2, y, tw, th);
          int a = live ? 120 : 230;
          gc.setColor(new Color(c.getRed(), c.getGreen(), c.getBlue(), a));
          gc.fillRoundRect(r.x, r.y, r.width, r.height, 6, 6);
          gc.setColor(txt);
          gc.drawString(t, r.x + 3, r.y + fm.getAscent());
          hits.add(new Object[] { r, i, d });
        }
      }
    }
  }
}
