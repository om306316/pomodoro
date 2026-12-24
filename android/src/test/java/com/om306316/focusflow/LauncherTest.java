package com.om306316.focusflow;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Application;
import android.content.ComponentName;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInfo;
import android.content.pm.Signature;
import android.content.pm.SigningInfo;
import android.net.Uri;
import android.os.Bundle;
import android.os.Looper;

import androidx.browser.customtabs.CustomTabsService;
import androidx.browser.customtabs.CustomTabsSessionToken;

import com.google.androidbrowserhelper.trusted.LauncherActivity;

import org.junit.Test;
import org.junit.runner.RunWith;
import org.junit.runners.model.InitializationError;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import org.robolectric.shadow.api.Shadow;
import org.robolectric.shadows.ShadowLog;
import org.robolectric.shadows.ShadowPackageManager;

import java.io.File;
import java.util.List;
import java.util.Properties;

@RunWith(LauncherTest.ApkRunner.class)
@Config(sdk = 35)
public class LauncherTest {
    private static final String APK = System.getenv("FOCUSFLOW_APK");
    private static final String BROWSER = "test.browser";

    public static class ApkRunner extends RobolectricTestRunner {
        public ApkRunner(Class<?> testClass) throws InitializationError {
            super(testClass);
        }

        @Override
        protected Properties getBuildSystemApiProperties() {
            Properties properties = new Properties(super.getBuildSystemApiProperties());
            // Parse the distributable's binary manifest and resources when testing a signed release.
            if (APK != null) {
                properties.setProperty("android_resource_apk", new File(APK).toURI().toString());
            }
            return properties;
        }
    }

    @Test
    public void launcherRequestsTrustedActivityAtSiteRoot() {
        Application app = RuntimeEnvironment.getApplication();
        if (APK != null) {
            assertEquals(new File(APK), new File(app.getApplicationInfo().sourceDir));
        }
        Intent launch = app.getPackageManager().getLaunchIntentForPackage("com.om306316.focusflow");
        assertNotNull(launch);
        assertEquals(LauncherActivity.class.getName(), launch.getComponent().getClassName());
        installTestBrowser(app);

        try (ActivityController<LauncherActivity> controller =
                Robolectric.buildActivity(LauncherActivity.class, launch)) {
            controller.setup();
            shadowOf(Looper.getMainLooper()).idle();
            Intent intent = shadowOf(app).getNextStartedActivity();
            assertNotNull(intent);
            assertEquals(Intent.ACTION_VIEW, intent.getAction());
            assertEquals(BROWSER, intent.getPackage());
            assertEquals("https://pomodoro-23910.web.app/", intent.getDataString());
            assertTrue(ShadowLog.getLogsForTag("TwaLauncher").toString(), intent.getBooleanExtra(
                    "android.support.customtabs.extra.LAUNCH_AS_TRUSTED_WEB_ACTIVITY", false));
        }
    }

    private static void installTestBrowser(Application app) {
        ShadowPackageManager packages = shadowOf(app.getPackageManager());
        PackageInfo provider = new PackageInfo();
        provider.packageName = BROWSER;
        provider.signingInfo = Shadow.newInstanceOf(SigningInfo.class);
        shadowOf(provider.signingInfo).setSignatures(new Signature[]{new Signature("1234")});
        packages.installPackage(provider);

        ComponentName browser = new ComponentName(BROWSER, BROWSER + ".Main");
        packages.addActivityIfNotPresent(browser).exported = true;
        IntentFilter view = new IntentFilter(Intent.ACTION_VIEW);
        view.addCategory(Intent.CATEGORY_DEFAULT);
        view.addCategory(Intent.CATEGORY_BROWSABLE);
        view.addDataScheme("http");
        view.addDataScheme("https");
        packages.addIntentFilterForActivity(browser, view);

        ComponentName service = new ComponentName(BROWSER, BROWSER + ".Tabs");
        packages.addServiceIfNotPresent(service).exported = true;
        IntentFilter tabs = new IntentFilter(CustomTabsService.ACTION_CUSTOM_TABS_CONNECTION);
        tabs.addCategory(CustomTabsService.TRUSTED_WEB_ACTIVITY_CATEGORY);
        packages.addIntentFilterForService(service, tabs);
        shadowOf(app).setComponentNameAndServiceForBindService(
                service, new Tabs().onBind(new Intent()));
    }

    private static class Tabs extends CustomTabsService {
        protected boolean warmup(long flags) { return true; }
        protected boolean newSession(CustomTabsSessionToken token) { return true; }
        protected boolean mayLaunchUrl(CustomTabsSessionToken t, Uri u, Bundle b, List<Bundle> l) { return false; }
        protected Bundle extraCommand(String command, Bundle args) { return null; }
        protected boolean updateVisuals(CustomTabsSessionToken t, Bundle b) { return false; }
        protected boolean requestPostMessageChannel(CustomTabsSessionToken t, Uri u) { return false; }
        protected int postMessage(CustomTabsSessionToken t, String message, Bundle b) { return 0; }
        protected boolean validateRelationship(CustomTabsSessionToken t, int r, Uri u, Bundle b) { return false; }
        protected boolean receiveFile(CustomTabsSessionToken t, Uri u, int p, Bundle b) { return false; }
    }
}
