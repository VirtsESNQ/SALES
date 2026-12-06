package ema9flag;

import com.motivewave.platform.sdk.common.DataContext;
import com.motivewave.platform.sdk.common.Defaults;
import com.motivewave.platform.sdk.common.LineInfo;
import com.motivewave.platform.sdk.common.desc.BarDescriptor;
import com.motivewave.platform.sdk.common.desc.BooleanDescriptor;
import com.motivewave.platform.sdk.common.desc.IntegerDescriptor;
import com.motivewave.platform.sdk.study.StudyHeader;

/**
 * Ersatz fuer den Delta Flip: du erkennst die Flag, das Panel sagt pro Kerze, ob sie triggert.
 *  - jede Kerze: Score 0-100 (Pole, Pullback-Tiefe, Docht an EMA9, Platz, Absorption, EMA-Steigung)
 *  - hell = Trigger (>= 70), gedimmt = kein Trigger; gruen = Long-Seite, rot = Short-Seite, 0 = Body an der EMA9
 *  - Entry wie getestet: Stop 1 Tick ueber dem Hoch (long) / unter dem Tief (short) der Trigger-Kerze
 */
@StudyHeader(
    namespace = "com.custom.ema9flag",
    id = "EMA9_CANDLE_SCORE",
    name = "EMA9 Candle Score (Panel)",
    label = "EMA9 Candle Score",
    desc = "Trigger pro Kerze statt Delta Flip: Score 0-100, ab 70 = Trigger fuer deinen EMA9-Bounce-Flag-Entry.",
    menu = "Custom",
    overlay = false,
    signals = true,
    requiresVolume = true,
    requiresBarUpdates = true)
public class Ema9FlagPanel extends Ema9FlagQuality
{
  private static final String BAR = "scoreBar";

  @Override protected boolean panel() { return true; }

  @Override
  public void initialize(Defaults defaults)
  {
    super.initialize(defaults);
    var g = getSettingsDescriptor().addTab("Panel").addGroup("Trigger");
    g.addRow(new IntegerDescriptor("trigThr", "Trigger-Schwelle (statt Delta Flip)", 70, 1, 100, 1));
    g.addRow(new BarDescriptor(BAR, "Balken", defaults.getBarColor(), true, true));
    g.addRow(new BooleanDescriptor("panelSigned", "Short-Kerzen nach unten zeichnen", false));
    var rd = getRuntimeDescriptor();
    rd.declareBars(Values.SCORE, BAR);
    rd.setRangeKeys(Values.SCORE);
    rd.setFixedTopValue(100);
    rd.setFixedBottomValue(0);
    rd.setMinTick(1.0);
    rd.addHorizontalLine(new LineInfo(70, null, 1.0f, new float[] { 3, 3 }));
  }

  @Override
  public void onSettingsUpdated(DataContext ctx)
  {
    var rd = getRuntimeDescriptor();
    var set = getSettings();
    rd.setFixedBottomValue(set.getBoolean("panelSigned", false) ? -100 : 0);
    rd.clearHorizontalLines();
    int t = set.getInteger("trigThr", 70);
    rd.addHorizontalLine(new LineInfo(t, null, 1.0f, new float[] { 3, 3 }));
    if (set.getBoolean("panelSigned", false)) rd.addHorizontalLine(new LineInfo(-t, null, 1.0f, new float[] { 3, 3 }));
    super.onSettingsUpdated(ctx);
  }
}
