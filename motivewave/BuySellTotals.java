package buyselltotals;

import java.awt.BasicStroke;
import java.awt.Color;
import java.awt.Font;
import java.awt.FontMetrics;
import java.awt.Graphics2D;
import java.awt.Point;
import java.awt.Rectangle;
import java.awt.RenderingHints;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentSkipListMap;
import java.util.concurrent.atomic.AtomicLong;

import com.motivewave.platform.sdk.common.DataContext;
import com.motivewave.platform.sdk.common.DataSeries;
import com.motivewave.platform.sdk.common.Defaults;
import com.motivewave.platform.sdk.common.DrawContext;
import com.motivewave.platform.sdk.common.FontInfo;
import com.motivewave.platform.sdk.common.Instrument;
import com.motivewave.platform.sdk.common.Tick;
import com.motivewave.platform.sdk.common.desc.BooleanDescriptor;
import com.motivewave.platform.sdk.common.desc.ColorDescriptor;
import com.motivewave.platform.sdk.common.desc.FontDescriptor;
import com.motivewave.platform.sdk.common.desc.IntegerDescriptor;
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
 * und zeigt unten die Totals + Delta. Reset per Klick auf "RESET" im Panel
 * oder per Rechtsklick-Menue.
 */
@StudyHeader(
    namespace = "com.custom.buyselltotals",
    id = "BUY_SELL_TOTALS",
    name = "Buy/Sell Totals (Resettable)",
    label = "Buy/Sell Totals",
    desc = "Am Ask (Buys) und am Bid (Sells) gehandeltes Volumen pro Preis seit dem letzten Reset, mit Totals und Delta.",
    menu = "Custom",
    overlay = true,
    requiresVolume = true)
public class BuySellTotals extends Study
{
  private static final String RESET_TIME = "resetTime";   // versteckt, ms seit Epoch
  private static final String COL_WIDTH = "colWidth";
  private static final String RIGHT_MARGIN = "rightMargin";
  private static final String SHOW_LADDER = "showLadder";
  private static final String BUY_COLOR = "buyColor";
  private static final String SELL_COLOR = "sellColor";
  private static final String TEXT_COLOR = "textColor";
  private static final String BG_COLOR = "bgColor";
  private static final String FONT = "font";
  private static final String RESET_ON_SESSION = "resetOnNewDay";

  /** price-key (in Ticks) -> {buys, sells} */
  private final ConcurrentSkipListMap<Long, long[]> levels = new ConcurrentSkipListMap<>();
  private final AtomicLong totalBuys = new AtomicLong(), totalSells = new AtomicLong();
  private volatile long resetTime = 0;
  private volatile long liveFrom = Long.MAX_VALUE; // ticks davor wurden bereits historisch gezaehlt
  private volatile double tickSize = 0.25;
  private volatile Instrument instr;
  private volatile long lastRedraw = 0;
  private volatile int lastDay = -1;

  private Panel panel;

  @Override
  public void initialize(Defaults defaults)
  {
    var sd = createSD();
    var tab = sd.addTab("Allgemein");

    var g1 = tab.addGroup("Anzeige");
    g1.addRow(new BooleanDescriptor(SHOW_LADDER, "Volumen pro Preis anzeigen", true));
    g1.addRow(new IntegerDescriptor(COL_WIDTH, "Spaltenbreite (px)", 60, 30, 300, 1));
    g1.addRow(new IntegerDescriptor(RIGHT_MARGIN, "Abstand rechter Rand (px)", 70, 0, 2000, 1));
    g1.addRow(new FontDescriptor(FONT, "Schrift", defaults.getFont()));

    var g2 = tab.addGroup("Farben");
    g2.addRow(new ColorDescriptor(BUY_COLOR, "Buys (Ask)", new Color(60, 110, 200)));
    g2.addRow(new ColorDescriptor(SELL_COLOR, "Sells (Bid)", new Color(200, 50, 80)));
    g2.addRow(new ColorDescriptor(TEXT_COLOR, "Text", new Color(220, 220, 220)));
    g2.addRow(new ColorDescriptor(BG_COLOR, "Hintergrund", new Color(25, 25, 25, 200)));

    var g3 = tab.addGroup("Reset");
    g3.addRow(new BooleanDescriptor(RESET_ON_SESSION, "Automatisch bei neuem Tag resetten", false));
  }

  @Override
  public void onLoad(Defaults defaults)
  {
    panel = new Panel();
  }

  // ---------------------------------------------------------------- Daten

  @Override
  protected void calculateValues(DataContext ctx)
  {
    instr = ctx.getInstrument();
    if (instr == null) return;
    tickSize = instr.getTickSize() > 0 ? instr.getTickSize() : 0.01;

    DataSeries s = ctx.getDataSeries();
    String rt = getSettings().getString(RESET_TIME);
    long r = 0;
    try { if (rt != null && !rt.isEmpty()) r = Long.parseLong(rt); } catch (NumberFormatException ignore) {}
    if (r <= 0 && s != null && s.size() > 0) r = s.getStartTime(s.size() - 1); // noch nie resettet: ab aktuellem Bar
    if (r <= 0) r = ctx.getCurrentTime();
    resetTime = r;

    levels.clear();
    totalBuys.set(0);
    totalSells.set(0);

    long now = ctx.getCurrentTime();
    liveFrom = now;
    if (now > resetTime) {
      instr.forEachTick(resetTime, now, false, this::add);
    }
    lastDay = dayOf(now);

    clearFigures();
    if (panel == null) panel = new Panel();
    addFigure(panel);
  }

  @Override
  public void onTick(DataContext ctx, Tick tick)
  {
    if (instr == null) return;
    long t = tick.getTime();
    if (t < liveFrom || t < resetTime) return;

    if (getSettings().getBoolean(RESET_ON_SESSION, false)) {
      int d = dayOf(t);
      if (lastDay != -1 && d != lastDay) { lastDay = d; doReset(t); }
      lastDay = d;
    }

    add(tick);
    long now = System.currentTimeMillis();
    if (now - lastRedraw > 100) { lastRedraw = now; notifyRedraw(); }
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

  private static int dayOf(long t)
  {
    return (int) Math.floorDiv(t, 86_400_000L);
  }

  private void doReset(long time)
  {
    resetTime = time;
    liveFrom = time;
    levels.clear();
    totalBuys.set(0);
    totalSells.set(0);
    getSettings().setString(RESET_TIME, String.valueOf(time));
    notifyRedraw();
  }

  private void resetNow()
  {
    doReset(System.currentTimeMillis());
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
    private Rectangle area;

    @Override
    public boolean isVisible(DrawContext ctx) { return true; }

    @Override
    public boolean contains(double x, double y, DrawContext ctx)
    {
      return area != null && area.contains(x, y);
    }

    @Override
    public void draw(Graphics2D gc, DrawContext ctx)
    {
      var st = getSettings();
      Rectangle b = ctx.getBounds();
      int colW = st.getInteger(COL_WIDTH, 60);
      int margin = st.getInteger(RIGHT_MARGIN, 70);
      Color buyC = st.getColor(BUY_COLOR, new Color(60, 110, 200));
      Color sellC = st.getColor(SELL_COLOR, new Color(200, 50, 80));
      Color txtC = st.getColor(TEXT_COLOR, Color.LIGHT_GRAY);
      Color bgC = st.getColor(BG_COLOR, new Color(25, 25, 25, 200));
      FontInfo fi = st.getFont(FONT);
      Font font = fi != null && fi.getFont() != null ? fi.getFont() : ctx.getDefaults().getFont();
      boolean ladder = st.getBoolean(SHOW_LADDER, true);

      gc.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
      gc.setFont(font);
      FontMetrics fm = gc.getFontMetrics();
      int fh = fm.getHeight();

      int right = b.x + b.width - margin;
      int left = right - 2 * colW;
      int mid = left + colW;
      int footerH = fh * 3 + 12;
      int footerTop = b.y + b.height - footerH;
      area = new Rectangle(left, b.y, 2 * colW, b.height);

      // Hintergrund
      gc.setColor(bgC);
      gc.fillRect(left, b.y, 2 * colW, b.height);

      // Header
      gc.setColor(txtC);
      drawCentered(gc, fm, "Buys", left, colW, b.y + fh);
      drawCentered(gc, fm, "Sells", mid, colW, b.y + fh);

      // Ladder
      if (ladder && !levels.isEmpty()) {
        double rowH = Math.abs(ctx.translateValueD(0) - ctx.translateValueD(tickSize));
        double hiP = ctx.translate2Value(b.y), loP = ctx.translate2Value(footerTop);
        long kHi = (long) Math.ceil(hiP / tickSize) + 1, kLo = (long) Math.floor(loP / tickSize) - 1;
        Map<Long, long[]> vis = levels.subMap(Math.min(kLo, kHi), true, Math.max(kLo, kHi), true);

        long max = 1;
        for (long[] v : vis.values()) max = Math.max(max, Math.max(v[0], v[1]));

        boolean showText = rowH >= fh - 2;
        int h = (int) Math.max(1, Math.round(rowH) - 1);
        for (var e : vis.entrySet()) {
          long[] v = e.getValue();
          long buys, sells;
          synchronized (v) { buys = v[0]; sells = v[1]; }
          int y = (int) Math.round(ctx.translateValueD(e.getKey() * tickSize) - rowH / 2.0);
          if (y < b.y + fh + 4 || y + h > footerTop) continue;

          int bw = (int) Math.round((colW - 2) * (double) buys / max);
          int sw = (int) Math.round((colW - 2) * (double) sells / max);
          gc.setColor(alpha(buyC, 170));
          gc.fillRect(mid - 1 - bw, y, bw, h);     // Buys wachsen nach links
          gc.setColor(alpha(sellC, 170));
          gc.fillRect(mid + 1, y, sw, h);          // Sells wachsen nach rechts

          if (showText) {
            int ty = y + (h + fm.getAscent() - fm.getDescent()) / 2;
            gc.setColor(txtC);
            if (buys > 0) gc.drawString(String.valueOf(buys), left + 4, ty);
            if (sells > 0) {
              String sTxt = String.valueOf(sells);
              gc.drawString(sTxt, right - 4 - fm.stringWidth(sTxt), ty);
            }
          }
        }
      }

      // Footer: Totals + Delta + Reset
      long tb = totalBuys.get(), ts = totalSells.get(), delta = tb - ts;
      gc.setColor(new Color(15, 15, 15, 230));
      gc.fillRect(left, footerTop, 2 * colW, footerH);
      gc.setColor(Color.GRAY);
      gc.setStroke(new BasicStroke(1f));
      gc.drawLine(left, footerTop, right, footerTop);

      int y1 = footerTop + fh;
      gc.setColor(tb >= ts ? buyC.brighter() : txtC);
      drawCentered(gc, fm, String.valueOf(tb), left, colW, y1);
      gc.setColor(ts > tb ? sellC.brighter() : txtC);
      drawCentered(gc, fm, String.valueOf(ts), mid, colW, y1);

      // Staerke-Balken (Anteil Buys vs Sells)
      int barY = y1 + 4, barH = 5;
      long sum = tb + ts;
      int split = sum > 0 ? (int) Math.round(2.0 * colW * tb / sum) : colW;
      gc.setColor(buyC);
      gc.fillRect(left, barY, split, barH);
      gc.setColor(sellC);
      gc.fillRect(left + split, barY, 2 * colW - split, barH);

      int y2 = barY + barH + fh - 2;
      String dTxt = "Δ " + (delta > 0 ? "+" : "") + delta
          + (sum > 0 ? "  (" + Math.round(100.0 * tb / sum) + "% B)" : "");
      gc.setColor(delta > 0 ? buyC.brighter() : delta < 0 ? sellC.brighter() : txtC);
      drawCentered(gc, fm, dTxt, left, 2 * colW, y2);

      // Reset-Button
      String rTxt = "RESET";
      int rw = fm.stringWidth(rTxt) + 10, rh = fh;
      int rx = left + (2 * colW - rw) / 2, ry = y2 + 3;
      if (ry + rh > b.y + b.height) ry = b.y + b.height - rh - 1;
      resetBtn = new Rectangle(rx, ry, rw, rh);
      gc.setColor(new Color(70, 70, 70));
      gc.fillRoundRect(rx, ry, rw, rh, 6, 6);
      gc.setColor(txtC);
      gc.drawString(rTxt, rx + 5, ry + fm.getAscent());
    }
  }

  private static Color alpha(Color c, int a)
  {
    return new Color(c.getRed(), c.getGreen(), c.getBlue(), a);
  }

  private static void drawCentered(Graphics2D gc, FontMetrics fm, String s, int x, int w, int baseline)
  {
    gc.drawString(s, x + (w - fm.stringWidth(s)) / 2, baseline);
  }
}
