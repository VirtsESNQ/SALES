package ema9flag;

import com.motivewave.platform.sdk.common.Defaults;
import com.motivewave.platform.sdk.common.desc.BarDescriptor;
import com.motivewave.platform.sdk.common.desc.BooleanDescriptor;
import com.motivewave.platform.sdk.common.desc.GuideDescriptor;
import com.motivewave.platform.sdk.study.StudyHeader;

/**
 * Eigenes Panel unter dem Chart (wie Volumen): ein Balken pro Kerze.
 *  - Setup-Kerze: Balkenhoehe = Score 0-100 (gruen = TAKE, grau = SKIP)
 *  - keine Setup-Kerze: kleiner Balken, Farbe = Body ueber (gruen) / unter (rot) / an (grau) der EMA9
 *  - gestrichelte Linie = TAKE-Schwelle
 */
@StudyHeader(
    namespace = "com.custom.ema9flag",
    id = "EMA9_FLAG_PANEL",
    name = "EMA9 Flag Score (Panel)",
    label = "EMA9 Flag Score",
    desc = "Ein Balken pro Kerze: Score der EMA9-Bounce-Flag (Hoehe) bzw. kleiner Balken ohne Setup.",
    menu = "Custom",
    overlay = false,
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
    g.addRow(new GuideDescriptor(GUIDE, "TAKE-Linie", 60, 0, 100, 1, true));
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
