package com.lenzoparty.app;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.play.core.appupdate.AppUpdateInfo;
import com.google.android.play.core.appupdate.AppUpdateManager;
import com.google.android.play.core.appupdate.AppUpdateManagerFactory;
import com.google.android.play.core.install.model.AppUpdateType;
import com.google.android.play.core.install.model.UpdateAvailability;

/**
 * Native Google Play Store Live Update Detector & Play Store Deep-Link Launcher.
 *
 * Uses Google Play Core In-App Updates API (`AppUpdateManager`) to detect the exact
 * moment a newer production release goes live on Google Play Store for `com.lenzoparty.app`,
 * and opens the native Google Play Store listing directly when the user taps "Update App".
 */
@CapacitorPlugin(name = "PlayUpdate")
public class PlayUpdatePlugin extends Plugin {

    private long resolveInstalledVersionCode(Context context) {
        try {
            PackageManager pm = context.getPackageManager();
            PackageInfo info = pm.getPackageInfo(context.getPackageName(), 0);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                return info.getLongVersionCode();
            }
            return info.versionCode;
        } catch (Exception ignored) {
            return 0L;
        }
    }

    private String resolveInstalledVersionName(Context context) {
        try {
            PackageManager pm = context.getPackageManager();
            PackageInfo info = pm.getPackageInfo(context.getPackageName(), 0);
            return info.versionName != null ? info.versionName : "";
        } catch (Exception ignored) {
            return "";
        }
    }

    @PluginMethod
    public void checkPlayStoreUpdate(PluginCall call) {
        Context context = getContext();
        if (context == null) {
            JSObject fallback = new JSObject();
            fallback.put("updateAvailable", false);
            fallback.put("checkedViaPlayCore", false);
            call.resolve(fallback);
            return;
        }

        final String packageName = context.getPackageName();
        final long currentVersionCode = resolveInstalledVersionCode(context);
        final String currentVersionName = resolveInstalledVersionName(context);
        final String playStoreUrl = "https://play.google.com/store/apps/details?id=" + packageName;

        try {
            AppUpdateManager appUpdateManager = AppUpdateManagerFactory.create(context);
            appUpdateManager
                .getAppUpdateInfo()
                .addOnSuccessListener((AppUpdateInfo info) -> {
                    int availability = info.updateAvailability();
                    int availableVersionCode = info.availableVersionCode();
                    boolean playSaysUpdate =
                        (availability == UpdateAvailability.UPDATE_AVAILABLE ||
                            availability == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS) &&
                        availableVersionCode > currentVersionCode;

                    JSObject result = new JSObject();
                    result.put("updateAvailable", playSaysUpdate);
                    result.put("checkedViaPlayCore", true);
                    result.put("updateAvailability", availability);
                    result.put("availableVersionCode", availableVersionCode);
                    result.put("currentVersionCode", currentVersionCode);
                    result.put("currentVersionName", currentVersionName);
                    result.put("immediateAllowed", info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE));
                    result.put("playStoreUrl", playStoreUrl);
                    call.resolve(result);
                })
                .addOnFailureListener((Exception err) -> {
                    // Sideloaded APK, Play Services unavailable, or offline: never crash or false-trigger
                    JSObject result = new JSObject();
                    result.put("updateAvailable", false);
                    result.put("checkedViaPlayCore", false);
                    result.put("currentVersionCode", currentVersionCode);
                    result.put("currentVersionName", currentVersionName);
                    result.put("playStoreUrl", playStoreUrl);
                    result.put("error", err != null ? err.getMessage() : "Play update check unavailable");
                    call.resolve(result);
                });
        } catch (Exception err) {
            JSObject result = new JSObject();
            result.put("updateAvailable", false);
            result.put("checkedViaPlayCore", false);
            result.put("currentVersionCode", currentVersionCode);
            result.put("currentVersionName", currentVersionName);
            result.put("playStoreUrl", playStoreUrl);
            result.put("error", err.getMessage());
            call.resolve(result);
        }
    }

    @PluginMethod
    public void openPlayStore(PluginCall call) {
        Activity activity = getActivity();
        Context context = activity != null ? activity : getContext();
        if (context == null) {
            call.reject("Android context unavailable");
            return;
        }

        String packageName = context.getPackageName();
        String fallbackUrl = call.getString(
            "fallbackUrl",
            "https://play.google.com/store/apps/details?id=" + packageName
        );
        if (fallbackUrl == null || (!fallbackUrl.startsWith("https://") && !fallbackUrl.startsWith("market://"))) {
            fallbackUrl = "https://play.google.com/store/apps/details?id=" + packageName;
        }

        final String safeFallbackUrl = fallbackUrl;
        Runnable launcher = () -> {
            try {
                // Open Google Play Store app directly on Lenzo Party's Update page
                Intent marketIntent = new Intent(
                    Intent.ACTION_VIEW,
                    Uri.parse("market://details?id=" + packageName)
                );
                marketIntent.setPackage("com.android.vending");
                marketIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(marketIntent);

                JSObject res = new JSObject();
                res.put("opened", true);
                res.put("target", "play_store_app");
                call.resolve(res);
            } catch (Exception marketErr) {
                try {
                    Intent webIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(safeFallbackUrl));
                    webIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    context.startActivity(webIntent);

                    JSObject res = new JSObject();
                    res.put("opened", true);
                    res.put("target", "browser_play_store");
                    call.resolve(res);
                } catch (Exception webErr) {
                    call.reject("Unable to open Google Play Store: " + webErr.getMessage());
                }
            }
        };

        if (activity != null) {
            activity.runOnUiThread(launcher);
        } else {
            launcher.run();
        }
    }
}
