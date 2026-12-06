package ema9flag;

import com.motivewave.platform.sdk.common.Defaults;
import com.motivewave.platform.sdk.common.desc.BarDescriptor;
import com.motivewave.platform.sdk.common.desc.BooleanDescriptor;
import com.motivewave.platform.sdk.common.desc.GuideDescriptor;
import com.motivewave.platform.sdk.study.StudyHeader;

/**
 * Eigenes Panel unter dem Chart (wie Volumen): ein Balken pro Kerze.
 * Ersatz fuer den Delta Flip: du erkennst die Flag, das Panel sagt pro Kerze, ob sie triggert.
 *  - jede Kerze: Score 0-100 (Pole, Pullback-Tiefe, Docht an EMA9, Platz, Absorption, EMA-Steigung)
 *  - hell = Trigger (>= 70), gedimmt = kein Trigger; gruen = Long-Seite, rot = Short-Seite, 0 = Body an der EMA9
 *  - Entry wie getestet: Stop 1 Tick ueber dem Hoch (long) / unter dem Tief (short) der Trigger-Kerze
 *  - gestrichelte Linie = TAKE-Schwelle
 */
@StudyHeader(
    namespace = "com.custom.ema9flag",
    id = "EMA9_FLAG_PANEL",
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
  private static final String BAR = "scoreBar", GUIDE = "thrGuide";

  @Override protected boolean panel() { return true; }

  @Override
  public void initialize(Defaults defaults)
  {
    super.initialize(defaults);
    var sd = getSettingsDescriptor();
    var g = sd.addTab("Panel").addGroup("Balken");
    g.addRow(new BarDescriptor(BAR, "Balken", defaults.getBarColor(), true, true));
    g.addRow(new com.motivewave.platform.sdk.common.desc.IntegerDescriptor("trigThr", "Trigger-Schwelle (statt Delta Flip)", 70, 1, 100, 1));
    g.addRow(new GuideDescriptor(GUIDE, "Trigger-Linie", 70, 0, 100, 1, true));
    g.addRow(new BooleanDescriptor("panelSigned", "Short-Setups nach unten zeichnen", false));
    var rd = getRuntimeDescriptor().getDefaultPlot();
    rd.declareBars(Values.SCORE, BAR);
    rd.declareGuide(GUIDE);
    rd.setFixedBottomValue(0);
    rd.setFixedTopValue(100);
    rd.setMinTick(1.0);
    rd.setRangeKeys(Values.SCORE);
  }

  @Override
  public void onSettingsUpdated(com.motivewave.platform.sdk.common.DataContext ctx)
  {
    var rd = getRuntimeDescriptor().getDefaultPlot();
    boolean signed = getSettings().getBoolean("panelSigned", false);
    rd.setFixedBottomValue(signed ? -100 : 0);
    super.onSettingsUpdated(ctx);
  }
}
