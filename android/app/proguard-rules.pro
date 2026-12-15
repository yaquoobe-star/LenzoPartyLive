# Production R8 / ProGuard Rules for Lenzo Party Live
# Optimized for Google Play DEX Obfuscation (>25% threshold) while preserving all
# Capacitor plugins, WebView JS bridges, Firebase, Google Sign-In, Play Core Updates, and Agora RTC.

-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod,SourceFile,LineNumberTable,JavascriptInterface

# Preserve Capacitor annotated plugins & reflective callback methods (without disabling library obfuscation)
-keep @com.getcapacitor.annotation.CapacitorPlugin public class * extends com.getcapacitor.Plugin {
    public <init>(...);
    @com.getcapacitor.PluginMethod <methods>;
    @com.getcapacitor.annotation.ActivityCallback <methods>;
    @com.getcapacitor.annotation.PermissionCallback <methods>;
}
-keep class * extends com.getcapacitor.BridgeActivity { *; }
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
    @com.getcapacitor.PluginMethod <methods>;
    @com.getcapacitor.annotation.ActivityCallback <methods>;
    @com.getcapacitor.annotation.PermissionCallback <methods>;
}

# Preserve Lenzo Party native Activity and custom Capacitor plugins
-keep public class com.lenzoparty.app.MainActivity { *; }
-keep public class com.lenzoparty.app.NativeGoogleAuthPlugin { *; }
-keep public class com.lenzoparty.app.MediaPermissionsPlugin { *; }
-keep public class com.lenzoparty.app.PlayUpdatePlugin { *; }

# Keep AndroidX FileProvider & Startup/Core reflective classes
-keep public class androidx.core.content.FileProvider { *; }

# Keep Agora RTC JNI native methods if bundled
-keep class io.agora.** { *; }
-dontwarn io.agora.**

# Firebase, Google Play Services, and Play Core ship their own exact consumer ProGuard rules
# inside their AARs; avoid blanket -keep wildcards so R8 can shrink and obfuscate unused/internal DEX code.
-dontwarn com.google.firebase.**
-dontwarn com.google.android.gms.**
-dontwarn com.google.android.play.core.**
-dontwarn com.getcapacitor.**
-dontwarn org.apache.cordova.**
