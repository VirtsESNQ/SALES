package flowexport;

import java.awt.Point;
import java.io.File;
import java.io.PrintWriter;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import com.motivewave.platform.sdk.common.DataContext;
import com.motivewave.platform.sdk.common.DataSeries;
import com.motivewave.platform.sdk.common.Defaults;
import com.motivewave.platform.sdk.common.DrawContext;
import com.motivewave.platform.sdk.common.Instrument;
import com.motivewave.platform.sdk.common.desc.IntegerDescriptor;
import com.motivewave.platform.sdk.common.menu.MenuDescriptor;
import com.motivewave.platform.sdk.common.menu.MenuItem;
import com.motivewave.platform.sdk.common.menu.MenuSeparator;
import com.motivewave.platform.sdk.study.Study;
import com.motivewave.platform.sdk.study.StudyHeader;

/**
 * Exportiert pro Kerze: Zeit, OHLC, Volumen, Delta, intrabar Delta-Min/Max als CSV.
 * Rechtsklick im Chart -> "Flow-Daten als CSV exportieren".
 * Datei: <Home>/MotiveWave Extensions/export/<Symbol>_<Zeitstempel>.csv
 */
@StudyHeader(
    namespace = "com.custom.flowexport",
    id = "FLOW_EXPORT",
    name = "Flow Data Export (CSV)",
    label = "Flow Export",
    desc = "Exportiert OHLC, Volumen, Delta und intrabar Delta-Min/Max pro Kerze als CSV.",
    menu = "Custom",
    overlay = true,
    requiresVolume = true)
public class FlowExport extends Study
{
  private static final String MAX_BARS = "maxBars";

  private static final class Stats { long vol, delta, dMin, dMax; }
  private final Map<Long, Stats> stats = new ConcurrentHashMap<>();
  private volatile DataContext lastCtx;
  private volatile String status = "";

  @Override
  public void initialize(Defaults defaults)
  {
    var sd = createSD();
    var g = sd.addTab("Allgemein").addGroup("Export");
    g.addRow(new IntegerDescriptor(MAX_BARS, "Max. Kerzen (neueste)", 50000, 100, 1000000, 100));
  }

  @Override
  protected void calculateValues(DataContext ctx)
  {
    lastCtx = ctx;
  }

  @Override
  public MenuDescriptor onMenu(String plotName, Point loc, DrawContext ctx)
  {
    List<MenuItem> items = new ArrayList<>();
    items.add(new MenuSeparator());
    items.add(new MenuItem("Flow-Daten als CSV exportieren", () -> new Thread(this::export, "flow-export").start()));
    if (!status.isEmpty()) {
      MenuItem info = new MenuItem(status);
      info.setDisabled(true);
      items.add(info);
    }
    return new MenuDescriptor(items, true);
  }

  private void export()
  {
    DataContext ctx = lastCtx;
    if (ctx == null) { status = "Export: keine Daten"; return; }
    DataSeries s = ctx.getDataSeries();
    Instrument instr = ctx.getInstrument();
    if (s == null || instr == null || s.size() < 2) { status = "Export: keine Daten"; return; }
    try {
      status = "Export laeuft ...";
      int n = s.size();
      int first = Math.max(0, n - getSettings().getInteger(MAX_BARS, 50000));
      long from = s.getStartTime(first), to = s.getEndTime(n - 1);
      stats.clear();
      final int[] hint = { first };
      instr.forEachTick(from, to + 1, false, tick -> {
        long t = tick.getTime();
        int i = hint[0];
        while (i + 1 < n && s.getStartTime(i + 1) <= t) i++;
        hint[0] = i;
        if (s.getStartTime(i) > t) return;
        long v = tick.getVolume();
        if (v <= 0) return;
        Stats st = stats.computeIfAbsent(s.getStartTime(i), k -> new Stats());
        st.vol += v;
        st.delta += tick.isAskTick() ? v : -v;
        if (st.delta < st.dMin) st.dMin = st.delta;
        if (st.delta > st.dMax) st.dMax = st.delta;
      });

      File dir = new File(System.getProperty("user.home"), "MotiveWave Extensions" + File.separator + "export");
      dir.mkdirs();
      String sym = instr.getSymbol() == null ? "data" : instr.getSymbol().replaceAll("[^A-Za-z0-9._-]", "_");
      String stamp = new SimpleDateFormat("yyyyMMdd_HHmmss").format(new Date());
      File f = new File(dir, sym + "_" + stamp + ".csv");
      int rows = 0;
      try (PrintWriter w = new PrintWriter(f, StandardCharsets.UTF_8)) {
        w.println("t_start,t_end,o,h,l,c,v,d,dmin,dmax,tick_size");
        for (int i = first; i < n; i++) {
          if (!s.isComplete(i) && i == n - 1) continue;
          Stats st = stats.get(s.getStartTime(i));
          if (st == null) continue;
          w.println(s.getStartTime(i) + "," + s.getEndTime(i) + "," + s.getOpen(i) + "," + s.getHigh(i) + ","
              + s.getLow(i) + "," + s.getClose(i) + "," + st.vol + "," + st.delta + "," + st.dMin + "," + st.dMax
              + "," + instr.getTickSize());
          rows++;
        }
      }
      status = "Export OK: " + rows + " Kerzen -> " + f.getName();
    } catch (Throwable ex) {
      status = "Export Fehler: " + ex.getMessage();
    }
  }
}
