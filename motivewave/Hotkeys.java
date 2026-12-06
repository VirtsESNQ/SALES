package buyselltotals;

import java.awt.KeyboardFocusManager;
import java.util.Set;
import java.util.concurrent.CopyOnWriteArraySet;

/**
 * Globaler Hotkey fuer alle Buy/Sell-Totals-Instanzen.
 * Das MotiveWave-SDK hat keine Tastatur-Schnittstelle, daher wird ein Filter
 * direkt an alle JavaFX-Fenster (und zur Sicherheit an AWT) gehaengt.
 */
final class Hotkeys
{
  interface Target { boolean matches(String key, boolean ctrl, boolean alt, boolean shift); void hotkeyReset(); }

  private static final Set<Target> targets = new CopyOnWriteArraySet<>();
  private static volatile boolean installed = false;
  private static volatile long lastFire = 0;

  private Hotkeys() {}

  static void register(Target t)
  {
    targets.add(t);
    install();
  }

  static void unregister(Target t)
  {
    targets.remove(t);
  }

  private static synchronized void install()
  {
    if (installed) return;
    installed = true;
    try { FxHook.install(); } catch (Throwable ignore) {}   // JavaFX (MotiveWave UI)
    try { installAwt(); } catch (Throwable ignore) {}        // Fallback
  }

  /** key = Tastenname in Grossbuchstaben, z.B. "R", "F5", "SPACE". */
  static boolean fire(String key, boolean ctrl, boolean alt, boolean shift)
  {
    if (key == null) return false;
    key = key.trim().toUpperCase();
    boolean hit = false;
    for (Target t : targets) {
      if (t.matches(key, ctrl, alt, shift)) hit = true;
    }
    if (!hit) return false;
    long now = System.currentTimeMillis();
    if (now - lastFire < 250) return true;  // FX + AWT nicht doppelt
    lastFire = now;
    for (Target t : targets) {
      if (t.matches(key, ctrl, alt, shift)) {
        try { t.hotkeyReset(); } catch (Throwable ignore) {}
      }
    }
    return true;
  }

  private static void installAwt()
  {
    KeyboardFocusManager.getCurrentKeyboardFocusManager().addKeyEventDispatcher(e -> {
      if (e.getID() != java.awt.event.KeyEvent.KEY_PRESSED) return false;
      String k = java.awt.event.KeyEvent.getKeyText(e.getKeyCode());
      fire(k, e.isControlDown(), e.isAltDown(), e.isShiftDown());
      return false;
    });
  }

  /** In eigener Klasse, damit fehlendes JavaFX die Study nicht kaputt macht. */
  private static final class FxHook
  {
    static void install()
    {
      javafx.event.EventHandler<javafx.scene.input.KeyEvent> filter = e -> {
        if (e.getCode() == null) return;
        if (fire(e.getCode().getName(), e.isControlDown() || e.isShortcutDown(), e.isAltDown(), e.isShiftDown())) {
          e.consume();
        }
      };
      javafx.application.Platform.runLater(() -> {
        var windows = javafx.stage.Window.getWindows();
        for (var w : windows) hook(w, filter);
        windows.addListener((javafx.collections.ListChangeListener<javafx.stage.Window>) c -> {
          while (c.next()) for (var w : c.getAddedSubList()) hook(w, filter);
        });
      });
    }

    private static void hook(javafx.stage.Window w, javafx.event.EventHandler<javafx.scene.input.KeyEvent> filter)
    {
      w.addEventFilter(javafx.scene.input.KeyEvent.KEY_PRESSED, filter);
    }
  }
}
