package buyselltotals;

import java.awt.BasicStroke;
import java.awt.Color;
import java.awt.Font;
import java.awt.FontMetrics;
import java.awt.Graphics2D;
import java.awt.Point;
import java.awt.Rectangle;
import java.awt.RenderingHints;
import java.time.Instant;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TimeZone;
import java.util.concurrent.ConcurrentSkipListMap;
import java.util.concurrent.atomic.AtomicLong;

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
import com.motivewave.platform.sdk.common.desc.FontDescriptor;
import com.motivewave.platform.sdk.common.desc.IntegerDescriptor;
import com.motivewave.platform.sdk.common.desc.StringDescriptor;
import com.motivewave.platform.sdk.common.menu.MenuDescriptor;
import com.motivewave.platform.sdk.common.menu.MenuItem;
import com.motivewave.platform.sdk.common.menu.MenuSeparator;
import com.motivewave.platform.sdk.draw.Figure;
import com.motivewave.platform.sdk.study.Study;
import com.motivewave.platform.sdk.study.StudyHeader;

/**
 * Buy/Sell Totals (aehnlich Sierra Chart DOM-Spalten "Current Traded Ask/Bid Volume").
 *
 * Summiert ab einem Reset-Zeitpunkt pro Preis:
 *   - Buys  = am Ask gehandeltes Volumen (aggressive Kaeufer)
 *   - Sells = am Bid gehandeltes Volumen (aggressive Verkaeufer)
 * und zeigt Totals + Delta. Reset per Klick auf "RESET" im Panel,
 * per Rechtsklick-Menue, per Hotkey oder automatisch taeglich zu einer Uhrzeit.
 *
 * Alle Zeiten sind Daten-Zeiten (nicht die PC-Uhr), damit es auch im Replay/Backtest funktioniert.
 * Ticks werden ueber instrument.forEachTick() mit einem Cursor nachgelesen,
 * so funktioniert es live und im Replay gleich.
 */
@StudyHeader(
    namespace = "com.custom.buyselltotals",
    id = "BUY_SELL_TOTALS",
    name = "Buy/Sell Totals (Resettable)",
    label = "Buy/Sell Totals",
    desc = "Am Ask (Buys) und am Bid (Sells) gehandeltes Volumen pro Preis seit dem letzten Reset, mit Totals und Delta.",
    menu = "Custom",
    overlay = true,
    requiresVolume = true,
    requiresBarUpdates = true)
public class BuySellTotals extends Study implements Hotkeys.Target
{
  // versteckt: Reset-Zeitpunkt (ms seit Epoch)
  private static final String RESET_TIME = "resetTime";

  // Position
  private static final String POSITION = "position";
  private static final String POS_RIGHT = "RIGHT", POS_LEFT = "LEFT", POS_LASTBAR = "LASTBAR";
  private static final String OFFSET = "offsetPx";
  private static final String COL_WIDTH = "colWidth";
  private static final String TOTALS_POS = "totalsPos";
  private static final String TOP = "TOP", BOTTOM = "BOTTOM";

  // Inhalt
  private static final String SHOW_LADDER = "showLadder";
  private static final String SHOW_NUMBERS = "showNumbers";
  private static final String SHOW_DELTA_COL = "showDeltaCol";
  private static final String SHOW_HEADER = "showHeader";
  private static final String SHOW_RESET_BTN = "showResetBtn";
  private static final String HIGHLIGHT_MAX = "highlightMax";

  // Design
  private static final String BUY_COLOR = "buyColor";
  private static final String SELL_COLOR = "sellColor";
  private static final String TEXT_COLOR = "textColor";
  private static final String BG_COLOR = "bgColor";
  private static final String BAR_OPACITY = "barOpacity";
  private static final String FONT = "font";

  // Reset
  private static final String AUTO_RESET = "autoReset";
  private static final String AR_OFF = "OFF", AR_DAILY = "DAILY";
  private static final String AR_HOUR = "arHour", AR_MIN = "arMin";
  private static final String HK_ON = "hkOn", HK_KEY = "hkKey", HK_CTRL = "hkCtrl", HK_ALT = "hkAlt", HK_SHIFT = "hkShift";

  /** price-key (in Ticks) -> {buys, sells} */
  private final ConcurrentSkipListMap<Long, long[]> levels = new ConcurrentSkipListMap<>();
  private final AtomicLong totalBuys = new AtomicLong(), totalSells = new AtomicLong();
  private volatile long resetTime = 0;
  // Cursor: letzter verarbeiteter Tick-Zeitstempel + Anzahl Ticks mit genau diesem Zeitstempel
  private long cursorTime = 0;
  private int cursorCount = 0;
  private volatile DataContext lastCtx;
  private volatile long nextAutoReset = Long.MAX_VALUE;
  private volatile double tickSize = 0.25;
  private volatile Instrument instr;
  private volatile ZoneId zone = ZoneId.systemDefault();
  private volatile long lastRedraw = 0;
  private volatile long lastBarTime = 0;

  private Panel panel;

  @Override
  public void initialize(Defaults defaults)
  {
    var sd = createSD();

    // ---- Tab: Position & Inhalt
    var tab = sd.addTab("Position");
    var gp = tab.addGroup("Position");
    List<NVP> pos = new ArrayList<>();
    pos.add(new NVP("Rechter Rand", POS_RIGHT));
    pos.add(new NVP("Linker Rand", POS_LEFT));
    pos.add(new NVP("Neben letzter Kerze", POS_LASTBAR));
    gp.addRow(new DiscreteDescriptor(POSITION, "Panel-Position", POS_RIGHT, pos));
    gp.addRow(new IntegerDescriptor(OFFSET, "Abstand (px)", 70, 0, 3000, 1));
    gp.addRow(new IntegerDescriptor(COL_WIDTH, "Spaltenbreite (px)", 60, 25, 300, 1));
    List<NVP> tp = new ArrayList<>();
    tp.add(new NVP("Unten", BOTTOM));
    tp.add(new NVP("Oben", TOP));
    gp.addRow(new DiscreteDescriptor(TOTALS_POS, "Totals-Position", BOTTOM, tp));

    var gc = tab.addGroup("Inhalt");
    gc.addRow(new BooleanDescriptor(SHOW_LADDER, "Volumen pro Preis anzeigen", true));
    gc.addRow(new BooleanDescriptor(SHOW_NUMBERS, "Zahlen pro Preis anzeigen", true));
    gc.addRow(new BooleanDescriptor(SHOW_DELTA_COL, "Delta-Spalte pro Preis", false));
    gc.addRow(new BooleanDescriptor(HIGHLIGHT_MAX, "Groesstes Volumen hervorheben", true));
    gc.addRow(new BooleanDescriptor(SHOW_HEADER, "Spaltenkopf anzeigen", true));
    gc.addRow(new BooleanDescriptor(SHOW_RESET_BTN, "RESET-Button anzeigen", true));

    // ---- Tab: Design
    var tab2 = sd.addTab("Design");
    var gd = tab2.addGroup("Farben");
    gd.addRow(new ColorDescriptor(BUY_COLOR, "Buys (Ask)", new Color(60, 110, 200)));
    gd.addRow(new ColorDescriptor(SELL_COLOR, "Sells (Bid)", new Color(200, 50, 80)));
    gd.addRow(new ColorDescriptor(TEXT_COLOR, "Text", new Color(220, 220, 220)));
    gd.addRow(new ColorDescriptor(BG_COLOR, "Hintergrund", new Color(25, 25, 25, 200)));
    var gs = tab2.addGroup("Stil");
    gs.addRow(new IntegerDescriptor(BAR_OPACITY, "Balken-Deckkraft (%)", 70, 5, 100, 5));
    gs.addRow(new FontDescriptor(FONT, "Schrift", defaults.getFont()));

    // ---- Tab: Reset
    var tab3 = sd.addTab("Reset");
    var gr = tab3.addGroup("Automatischer Reset");
    List<NVP> ar = new ArrayList<>();
    ar.add(new NVP("Aus (nur manuell)", AR_OFF));
    ar.add(new NVP("Taeglich um Uhrzeit", AR_DAILY));
    gr.addRow(new DiscreteDescriptor(AUTO_RESET, "Modus", AR_OFF, ar));
    gr.addRow(new IntegerDescriptor(AR_HOUR, "Stunde (Chart-Zeitzone)", 15, 0, 23, 1),
              new IntegerDescriptor(AR_MIN, "Minute", 30, 0, 59, 1));

    var gh = tab3.addGroup("Hotkey");
    gh.addRow(new BooleanDescriptor(HK_ON, "Hotkey aktiv", true));
    gh.addRow(new StringDescriptor(HK_KEY, "Taste (z.B. R, F5, Space)", "R"));
    gh.addRow(new BooleanDescriptor(HK_CTRL, "Ctrl", true),
              new BooleanDescriptor(HK_ALT, "Alt", false),
              new BooleanDescriptor(HK_SHIFT, "Shift", true));
  }

  @Override
  public void onLoad(Defaults defaults)
  {
    panel = new Panel();
    Hotkeys.register(this);
  }

  @Override
  public void destroy()
  {
    Hotkeys.unregister(this);
    super.destroy();
  }

  // ---------------------------------------------------------------- Hotkey

  @Override
  public boolean matches(String key, boolean ctrl, boolean alt, boolean shift)
  {
    var st = getSettings();
    if (st == null || !st.getBoolean(HK_ON, true)) return false;
    String k = st.getString(HK_KEY, "R");
    if (k == null || k.trim().isEmpty()) return false;
    return k.trim().equalsIgnoreCase(key)
        && ctrl == st.getBoolean(HK_CTRL, true)
        && alt == st.getBoolean(HK_ALT, false)
        && shift == st.getBoolean(HK_SHIFT, true);
  }

  @Override
  public void hotkeyReset()
  {
    resetNow();
  }

  // ---------------------------------------------------------------- Daten

  @Override
  protected synchronized void calculateValues(DataContext ctx)
  {
    lastCtx = ctx;
    instr = ctx.getInstrument();
    if (instr == null) return;
    tickSize = instr.getTickSize() > 0 ? instr.getTickSize() : 0.01;
    TimeZone tz = ctx.getTimeZone();
    zone = tz != null ? tz.toZoneId() : ZoneId.systemDefault();

    DataSeries s = ctx.getDataSeries();
    lastBarTime = (s != null && s.size() > 0) ? s.getStartTime(s.size() - 1) : 0;
    long now = dataNow(ctx, 0);

    long r = 0;
    String rt = getSettings().getString(RESET_TIME);
    try { if (rt != null && !rt.isEmpty()) r = Long.parseLong(rt); } catch (NumberFormatException ignore) {}
    // nie resettet, oder Reset liegt nach dem aktuellen Datenstand (z.B. Replay zurueckgespult)
    if (r <= 0 || r > now) r = lastBarTime > 0 ? lastBarTime : now;

    if (isDailyReset()) {
      long last = lastDailyBoundary(now);
      if (last > r) r = last;
      nextAutoReset = last + 86_400_000L;
    } else {
      nextAutoReset = Long.MAX_VALUE;
    }

    resetTime = r;
    clearCounts();
    cursorTime = r;
    cursorCount = 0;
    sync(now);

    clearFigures();
    if (panel == null) panel = new Panel();
    addFigure(panel);
  }

  /** true sobald MotiveWave onTick() liefert (live und i.d.R. im Replay). Dann zaehlen wir direkt die gelieferten Ticks. */
  private volatile boolean tickFeed = false;

  @Override
  public void onTick(DataContext ctx, Tick tick)
  {
    lastCtx = ctx;
    tickFeed = true;
    countLive(tick);
  }

  @Override
  public void onBarUpdate(DataContext ctx)
  {
    lastCtx = ctx;
    if (!tickFeed) sync(dataNow(ctx, 0));   // Fallback, falls kein onTick kommt
  }

  /** Einen live/Replay gelieferten Tick zaehlen (Cursor verhindert Doppelzaehlung mit der Historie). */
  private synchronized void countLive(Tick tick)
  {
    if (instr == null) return;
    long t = tick.getTime();
    if (t < cursorTime - 60_000L) {           // Zeit springt zurueck (Replay neu gestartet/zurueckgespult)
      applyReset(t);
      cursorTime = t;
      cursorCount = 0;
    }
    if (t < cursorTime) return;               // schon ueber die Historie gezaehlt
    if (t == cursorTime) cursorCount++; else { cursorTime = t; cursorCount = 1; }
    if (t < resetTime) return;
    if (t >= nextAutoReset) {
      long b = lastDailyBoundary(t);
      applyReset(b);
      nextAutoReset = b + 86_400_000L;
    }
    add(tick);
    long w = System.currentTimeMillis();
    if (w - lastRedraw > 100) { lastRedraw = w; notifyRedraw(); }
  }

  @Override
  public void onBarClose(DataContext ctx)
  {
    lastCtx = ctx;
    DataSeries s = ctx.getDataSeries();
    if (s != null && s.size() > 0) lastBarTime = s.getStartTime(s.size() - 1);
    if (!tickFeed) sync(dataNow(ctx, 0));
  }

  /** Aktuelle Daten-Zeit: im Replay die Replay-Zeit, live die neueste bekannte Zeit. */
  private long dataNow(DataContext ctx, long tickTime)
  {
    long t = Math.max(ctx.getCurrentTime(), tickTime);
    if (ctx.isReplayMode()) {
      // Im Replay nie ueber das Ende des aktuellen Replay-Bars hinaus lesen (keine "Zukunfts"-Ticks)
      DataSeries s = ctx.getDataSeries();
      if (s != null && s.size() > 0) t = Math.min(t, Math.max(tickTime, s.getEndTime(s.size() - 1)));
    } else if (instr != null) {
      t = Math.max(t, instr.getLastTimestamp());
    }
    return t;
  }

  /** Liest alle neuen Ticks ab dem Cursor bis 'now' nach (ohne Doppelzaehlung). */
  private synchronized void sync(long now)
  {
    if (instr == null || now < cursorTime) return;
    final long fromTime = cursorTime;
    final int skipAtFrom = cursorCount;
    final int[] seenAtFrom = {0};
    boolean[] changed = {false};
    try {
    instr.forEachTick(fromTime, now + 1, false, tick -> {
      long t = tick.getTime();
      if (t < fromTime || t > now) return;
      if (t == fromTime && seenAtFrom[0] < skipAtFrom) { seenAtFrom[0]++; return; }
      if (t == cursorTime) cursorCount++; else if (t > cursorTime) { cursorTime = t; cursorCount = 1; }
      if (t < resetTime) return;
      if (t >= nextAutoReset) {
        long b = lastDailyBoundary(t);
        applyReset(b);
        nextAutoReset = b + 86_400_000L;
      }
      add(tick);
      changed[0] = true;
    });
    } catch (Throwable ex) {
      // keine Tick-Historie verfuegbar (z.B. manche Replay-/Datenquellen) -> nur live/Replay-Ticks
    }
    if (changed[0]) {
      long w = System.currentTimeMillis();
      if (w - lastRedraw > 100) { lastRedraw = w; notifyRedraw(); }
    }
  }

  private void add(Tick tick)
  {
    long vol = tick.getVolume();
    if (vol <= 0) return;
    long key = Math.round(tick.getPrice() / tickSize);
    long[] v = levels.computeIfAbsent(key, k -> new long[2]);
    synchronized (v) {
      if (tick.isAskTick()) { v[0] += vol; totalBuys.addAndGet(vol); }
      else { v[1] += vol; totalSells.addAndGet(vol); }
    }
  }

  private void clearCounts()
  {
    levels.clear();
    totalBuys.set(0);
    totalSells.set(0);
  }

  private boolean isDailyReset()
  {
    return AR_DAILY.equals(getSettings().getString(AUTO_RESET, AR_OFF));
  }

  /** Letzter Zeitpunkt <= t, an dem die taegliche Reset-Uhrzeit war. */
  private long lastDailyBoundary(long t)
  {
    int h = getSettings().getInteger(AR_HOUR, 15), m = getSettings().getInteger(AR_MIN, 30);
    ZonedDateTime zt = Instant.ofEpochMilli(t).atZone(zone);
    ZonedDateTime b = zt.with(LocalTime.of(h, m));
    if (b.isAfter(zt)) b = b.minusDays(1);
    return b.toInstant().toEpochMilli();
  }

  /** Zaehler leeren, Reset-Zeit merken. Bereits gesehene Ticks bleiben durch den Cursor ausgeschlossen. */
  private void applyReset(long time)
  {
    resetTime = time;
    clearCounts();
  }

  /** Reset auf den aktuellen Daten-Zeitpunkt (Replay-Zeit im Backtest, nicht die PC-Uhr). */
  private void resetNow()
  {
    synchronized (this) {
      DataContext ctx = lastCtx;
      if (ctx != null && !tickFeed) sync(dataNow(ctx, 0));   // erst alles bis jetzt einlesen ...
      applyReset(cursorTime + 1);              // ... dann ab dem naechsten Tick neu zaehlen
    }
    getSettings().setString(RESET_TIME, String.valueOf(resetTime));
    notifyRedraw();
  }

  // ---------------------------------------------------------------- Interaktion

  @Override
  public MenuDescriptor onMenu(String plotName, Point loc, DrawContext ctx)
  {
    List<MenuItem> items = new ArrayList<>();
    items.add(new MenuSeparator());
    items.add(new MenuItem("Buy/Sell Totals resetten", this::resetNow));
    return new MenuDescriptor(items, true);
  }

  @Override
  public boolean onDoubleClick(Point p, int flags)
  {
    if (panel != null && panel.area != null && panel.area.contains(p)) {
      resetNow();
      return false;
    }
    return true;
  }

  @Override
  public boolean onClick(Point p, int flags)
  {
    if (panel != null && panel.resetBtn != null && panel.resetBtn.contains(p)) {
      resetNow();
      return false;
    }
    return true;
  }

  // ---------------------------------------------------------------- Zeichnen

  private class Panel extends Figure
  {
    volatile Rectangle resetBtn;
    volatile Rectangle area;

    @Override
    public boolean isVisible(DrawContext ctx) { return true; }

    @Override
    public boolean contains(double x, double y, DrawContext ctx)
    {
      Rectangle a = area;
      return a != null && a.contains(x, y);
    }

    @Override
    public void draw(Graphics2D gc, DrawContext ctx)
    {
      var st = getSettings();
      Rectangle b = ctx.getBounds();
      int colW = st.getInteger(COL_WIDTH, 60);
      int offset = st.getInteger(OFFSET, 70);
      String position = st.getString(POSITION, POS_RIGHT);
      boolean totalsTop = TOP.equals(st.getString(TOTALS_POS, BOTTOM));
      boolean ladder = st.getBoolean(SHOW_LADDER, true);
      boolean numbers = st.getBoolean(SHOW_NUMBERS, true);
      boolean deltaCol = st.getBoolean(SHOW_DELTA_COL, false);
      boolean header = st.getBoolean(SHOW_HEADER, true);
      boolean showReset = st.getBoolean(SHOW_RESET_BTN, true);
      boolean hiMax = st.getBoolean(HIGHLIGHT_MAX, true);
      Color buyC = st.getColor(BUY_COLOR, new Color(60, 110, 200));
      Color sellC = st.getColor(SELL_COLOR, new Color(200, 50, 80));
      Color txtC = st.getColor(TEXT_COLOR, new Color(220, 220, 220));
      Color bgC = st.getColor(BG_COLOR, new Color(25, 25, 25, 200));
      int barA = (int) Math.round(255 * st.getInteger(BAR_OPACITY, 70) / 100.0);
      FontInfo fi = st.getFont(FONT);
      Font font = fi != null && fi.getFont() != null ? fi.getFont() : ctx.getDefaults().getFont();

      gc.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
      gc.setFont(font);
      FontMetrics fm = gc.getFontMetrics();
      int fh = fm.getHeight();

      // ---- horizontale Lage
      int deltaW = deltaCol ? colW : 0;
      int totalW = 2 * colW + deltaW;
      int left;
      if (POS_LEFT.equals(position)) {
        left = b.x + offset;
      } else if (POS_LASTBAR.equals(position) && lastBarTime > 0) {
        left = ctx.translateTime(lastBarTime) + ctx.getBarWidth() + offset;
      } else {
        left = b.x + b.width - offset - totalW;
      }
      int mid = left + colW;
      int right = left + 2 * colW;

      // ---- vertikale Bereiche
      int headerH = header ? fh + 4 : 0;
      int footerH = fh + 9 + fh + (showReset ? fh + 3 : 0) + 4;
      int ladderTop, ladderBottom, footerTop;
      if (totalsTop) {
        footerTop = b.y + headerH;
        ladderTop = footerTop + footerH;
        ladderBottom = b.y + b.height;
      } else {
        footerTop = b.y + b.height - footerH;
        ladderTop = b.y + headerH;
        ladderBottom = footerTop;
      }
      area = new Rectangle(left, b.y, totalW, b.height);

      // Hintergrund
      gc.setColor(bgC);
      gc.fillRect(left, b.y, totalW, b.height);

      // Header
      if (header) {
        gc.setColor(txtC);
        drawCentered(gc, fm, "Buys", left, colW, b.y + fh);
        drawCentered(gc, fm, "Sells", mid, colW, b.y + fh);
        if (deltaCol) drawCentered(gc, fm, "Delta", right, colW, b.y + fh);
      }

      // ---- Ladder
      if (ladder && !levels.isEmpty()) {
        double rowH = Math.abs(ctx.translateValueD(0) - ctx.translateValueD(tickSize));
        double p1 = ctx.translate2Value(ladderTop), p2 = ctx.translate2Value(ladderBottom);
        long kA = (long) Math.floor(Math.min(p1, p2) / tickSize) - 1;
        long kB = (long) Math.ceil(Math.max(p1, p2) / tickSize) + 1;
        Map<Long, long[]> vis = levels.subMap(kA, true, kB, true);

        long max = 1, maxD = 1;
        for (long[] v : vis.values()) {
          max = Math.max(max, Math.max(v[0], v[1]));
          maxD = Math.max(maxD, Math.abs(v[0] - v[1]));
        }

        boolean showText = numbers && rowH >= fh - 2;
        int h = (int) Math.max(1, Math.round(rowH) - 1);
        Color buyBar = alpha(buyC, barA), sellBar = alpha(sellC, barA);
        for (var e : vis.entrySet()) {
          long[] v = e.getValue();
          long buys, sells;
          synchronized (v) { buys = v[0]; sells = v[1]; }
          int y = (int) Math.round(ctx.translateValueD(e.getKey() * tickSize) - rowH / 2.0);
          if (y < ladderTop || y + h > ladderBottom) continue;

          int bw = (int) Math.round((colW - 2) * (double) buys / max);
          int sw = (int) Math.round((colW - 2) * (double) sells / max);
          gc.setColor(buyBar);
          gc.fillRect(mid - 1 - bw, y, bw, h);
          gc.setColor(sellBar);
          gc.fillRect(mid + 1, y, sw, h);

          if (hiMax) {
            gc.setColor(txtC);
            if (buys == max) gc.drawRect(left, y, colW - 1, h - 1);
            if (sells == max) gc.drawRect(mid, y, colW - 1, h - 1);
          }

          long d = buys - sells;
          if (deltaCol) {
            int dw = (int) Math.round((colW - 2) * (double) Math.abs(d) / maxD);
            gc.setColor(d >= 0 ? buyBar : sellBar);
            gc.fillRect(right + 1, y, dw, h);
          }

          if (showText) {
            int ty = y + (h + fm.getAscent() - fm.getDescent()) / 2;
            gc.setColor(txtC);
            if (buys > 0) gc.drawString(String.valueOf(buys), left + 4, ty);
            if (sells > 0) {
              String sTxt = String.valueOf(sells);
              gc.drawString(sTxt, right - 4 - fm.stringWidth(sTxt), ty);
            }
            if (deltaCol && d != 0) {
              String dTxt = (d > 0 ? "+" : "") + d;
              gc.drawString(dTxt, right + colW - 4 - fm.stringWidth(dTxt), ty);
            }
          }
        }
      }

      // ---- Totals + Delta + Reset
      long tb = totalBuys.get(), ts = totalSells.get(), delta = tb - ts, sum = tb + ts;
      gc.setColor(new Color(15, 15, 15, 230));
      gc.fillRect(left, footerTop, totalW, footerH);
      gc.setColor(Color.GRAY);
      gc.setStroke(new BasicStroke(1f));
      gc.drawLine(left, totalsTop ? footerTop + footerH : footerTop, left + totalW, totalsTop ? footerTop + footerH : footerTop);

      int y1 = footerTop + fh;
      gc.setColor(tb >= ts ? buyC.brighter() : txtC);
      drawCentered(gc, fm, String.valueOf(tb), left, colW, y1);
      gc.setColor(ts > tb ? sellC.brighter() : txtC);
      drawCentered(gc, fm, String.valueOf(ts), mid, colW, y1);
      if (deltaCol) {
        gc.setColor(delta > 0 ? buyC.brighter() : delta < 0 ? sellC.brighter() : txtC);
        drawCentered(gc, fm, (delta > 0 ? "+" : "") + delta, right, colW, y1);
      }

      int barY = y1 + 4, barH = 5;
      int split = sum > 0 ? (int) Math.round(totalW * (double) tb / sum) : totalW / 2;
      gc.setColor(buyC);
      gc.fillRect(left, barY, split, barH);
      gc.setColor(sellC);
      gc.fillRect(left + split, barY, totalW - split, barH);

      int y2 = barY + barH + fh - 2;
      String dTxt = "Δ " + (delta > 0 ? "+" : "") + delta
          + (sum > 0 ? "  (" + Math.round(100.0 * tb / sum) + "% B)" : "");
      gc.setColor(delta > 0 ? buyC.brighter() : delta < 0 ? sellC.brighter() : txtC);
      drawCentered(gc, fm, dTxt, left, totalW, y2);

      if (showReset) {
        String rTxt = "RESET";
        int rw = fm.stringWidth(rTxt) + 10, rh = fh;
        int rx = left + (totalW - rw) / 2, ry = y2 + 3;
        resetBtn = new Rectangle(rx, ry, rw, rh);
        gc.setColor(new Color(70, 70, 70));
        gc.fillRoundRect(rx, ry, rw, rh, 6, 6);
        gc.setColor(txtC);
        gc.drawString(rTxt, rx + 5, ry + fm.getAscent());
      } else {
        resetBtn = null;
      }
    }
  }

  private static Color alpha(Color c, int a)
  {
    return new Color(c.getRed(), c.getGreen(), c.getBlue(), Math.max(0, Math.min(255, a)));
  }

  private static void drawCentered(Graphics2D gc, FontMetrics fm, String s, int x, int w, int baseline)
  {
    gc.drawString(s, x + (w - fm.stringWidth(s)) / 2, baseline);
  }
}
