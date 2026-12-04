package psychlevels;

import java.awt.Color;
import java.awt.Font;
import java.util.HashSet;
import java.util.Set;

import com.motivewave.platform.sdk.common.DataContext;
import com.motivewave.platform.sdk.common.DataSeries;
import com.motivewave.platform.sdk.common.Defaults;
import com.motivewave.platform.sdk.common.FontInfo;
import com.motivewave.platform.sdk.common.Instrument;
import com.motivewave.platform.sdk.common.PathInfo;
import com.motivewave.platform.sdk.common.desc.BooleanDescriptor;
import com.motivewave.platform.sdk.common.desc.DoubleDescriptor;
import com.motivewave.platform.sdk.common.desc.FontDescriptor;
import com.motivewave.platform.sdk.common.desc.IntegerDescriptor;
import com.motivewave.platform.sdk.common.desc.PathDescriptor;
import com.motivewave.platform.sdk.draw.Line;
import com.motivewave.platform.sdk.study.Study;
import com.motivewave.platform.sdk.study.StudyHeader;

/**
 * Psychological Levels
 *
 * Zeichnet horizontale Linien in festen Abstaenden (z.B. alle 1000, alle 100)
 * plus optionalem Offset (z.B. Intervall 100 + Offset 20 => ...20, ...120, ...220).
 * 5 frei konfigurierbare Level-Gruppen, jede mit eigener Farbe/Linienstil.
 */
@StudyHeader(
    namespace = "com.custom.psychlevels",
    id = "PSYCH_LEVELS",
    name = "Psychological Levels",
    label = "Psych Levels",
    desc = "Zeichnet psychologische Preislevels (z.B. alle 1000, 100, 50 oder die 20er/80er) als horizontale Linien.",
    menu = "Custom",
    overlay = true,
    requiresBarUpdates = false)
public class PsychLevels extends Study
{
  private static final int LEVELS = 5;

  // Defaults: {interval, offset}
  private static final double[][] DEF = {
      {1000, 0},
      { 500, 0},
      { 100, 0},
      { 100, 20},
      { 100, 80},
  };
  private static final boolean[] DEF_ON     = { true, false, true, false, false };
  private static final float[]   DEF_WIDTH  = { 2.0f, 1.5f, 1.0f, 1.0f, 1.0f };
  private static final boolean[] DEF_DASHED = { false, false, false, true, true };
  private static final Color[]   DEF_COLOR  = {
      new Color(230, 70, 70),    // 1000er  rot
      new Color(240, 150, 40),   // 500er   orange
      new Color(70, 130, 230),   // 100er   blau
      new Color(150, 150, 150),  // 20er    grau
      new Color(150, 150, 150),  // 80er    grau
  };

  private static final String MAX_LINES = "maxLines";
  private static final String SHOW_LABELS = "showLabels";
  private static final String LABEL_FONT = "labelFont";

  private double drawnLow = Double.NaN, drawnHigh = Double.NaN;

  private static String path(int i)     { return "L" + i + "_PATH"; }
  private static String interval(int i) { return "L" + i + "_INTERVAL"; }
  private static String offset(int i)   { return "L" + i + "_OFFSET"; }

  @Override
  public void initialize(Defaults defaults)
  {
    var sd = createSD();

    var tab = sd.addTab("Levels");
    for (int i = 1; i <= LEVELS; i++) {
      var grp = tab.addGroup("Level " + i);
      float[] dash = DEF_DASHED[i - 1] ? new float[] { 4f, 4f } : null;
      // (..., enabled, supportsColor2, supportsMaxPoints, supportsDisable)
      grp.addRow(new PathDescriptor(path(i), "Linie", DEF_COLOR[i - 1], DEF_WIDTH[i - 1], dash, DEF_ON[i - 1], false, false, true));
      grp.addRow(new DoubleDescriptor(interval(i), "Intervall (alle X)", DEF[i - 1][0], 0.0000001, 100000000, 0.0000001));
      grp.addRow(new DoubleDescriptor(offset(i), "Offset (+X)", DEF[i - 1][1], 0, 100000000, 0.0000001));
    }

    var gen = sd.addTab("Allgemein");
    var g = gen.addGroup("Anzeige");
    g.addRow(new IntegerDescriptor(MAX_LINES, "Max. Linien pro Level", 60, 1, 2000, 1));
    g.addRow(new BooleanDescriptor(SHOW_LABELS, "Preis-Label an Linien", true));
    g.addRow(new FontDescriptor(LABEL_FONT, "Label-Schrift", defaults.getFont()));

    sd.addQuickSettings(interval(1), offset(1), interval(3), offset(3));
  }

  @Override
  protected void calculateValues(DataContext ctx)
  {
    draw(ctx);
  }

  @Override
  public void onBarClose(DataContext ctx)
  {
    // Neu zeichnen, wenn der Preis den bisher abgedeckten Bereich verlaesst
    DataSeries s = ctx.getDataSeries();
    if (s == null || s.size() == 0) return;
    int last = s.size() - 1;
    if (Double.isNaN(drawnLow) || s.getLow(last) < drawnLow || s.getHigh(last) > drawnHigh) {
      draw(ctx);
    }
  }

  private void draw(DataContext ctx)
  {
    clearFigures();
    DataSeries s = ctx.getDataSeries();
    if (s == null || s.size() == 0) return;
    Instrument instr = ctx.getInstrument();

    int n = s.size();
    double lo = Double.MAX_VALUE, hi = -Double.MAX_VALUE;
    for (int i = 0; i < n; i++) {
      float l = s.getLow(i), h = s.getHigh(i);
      if (l > 0 && l < lo) lo = l;
      if (h > hi) hi = h;
    }
    if (lo == Double.MAX_VALUE || hi <= 0) return;
    drawnLow = lo;
    drawnHigh = hi;

    double close = s.getClose(n - 1);
    long t0 = s.getStartTime(0);
    long t1 = s.getEndTime(n - 1);

    var st = getSettings();
    int maxLines = st.getInteger(MAX_LINES, 60);
    boolean showLabels = st.getBoolean(SHOW_LABELS, true);
    FontInfo fi = st.getFont(LABEL_FONT);
    Font font = (fi != null && fi.isEnabled()) ? fi.getFont() : null;

    Set<Long> used = new HashSet<>(); // keine doppelten Linien (Level 1 hat Vorrang)
    double tick = instr != null && instr.getTickSize() > 0 ? instr.getTickSize() : 0.0000001;

    for (int i = 1; i <= LEVELS; i++) {
      PathInfo p = st.getPath(path(i));
      if (p == null || !p.isEnabled()) continue;
      double iv = st.getDouble(interval(i), 0);
      double off = st.getDouble(offset(i), 0);
      if (iv <= 0) continue;

      // Bereich: geladene Bars + 1 Intervall Puffer
      long kLo = (long) Math.floor((lo - off) / iv) - 1;
      long kHi = (long) Math.ceil((hi - off) / iv) + 1;
      if (kHi - kLo + 1 > maxLines) { // zu viele -> um aktuellen Kurs zentrieren
        long kc = Math.round((close - off) / iv);
        kLo = kc - maxLines / 2;
        kHi = kLo + maxLines - 1;
      }

      for (long k = kLo; k <= kHi; k++) {
        double price = k * iv + off;
        if (price <= 0) continue;
        if (instr != null) price = instr.round(price);
        long key = Math.round(price / tick);
        if (!used.add(key)) continue;

        Line line = new Line(t0, price, t1, price, p);
        line.setExtendLeftBounds(true);
        line.setExtendRightBounds(true);
        if (showLabels && font != null) {
          line.setText(instr != null ? instr.format(price) : String.valueOf(price), font);
        }
        addFigure(line);
      }
    }
  }
}
