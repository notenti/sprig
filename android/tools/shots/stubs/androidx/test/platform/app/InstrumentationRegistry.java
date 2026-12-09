package androidx.test.platform.app;
public final class InstrumentationRegistry {
  private static android.app.Instrumentation i;
  public static void registerInstance(android.app.Instrumentation inst, android.os.Bundle args) { i = inst; }
  public static android.app.Instrumentation getInstrumentation() { return i; }
}
