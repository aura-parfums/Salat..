# Salat Android: Adhan and Prayer Lock Tests

These checks use a temporary `test-preview` prayer and do not wait for real prayer times or alter the daily prayer schedule.

## One-tap full test

1. Install the Debug APK from the **Android Validation** workflow.
2. In Salat settings, choose **App blocker** or **Strict lock**.
3. For App blocker mode, enable Salat's Accessibility service. Usage access is an optional fallback, not a replacement for Accessibility.
4. Open Settings → Device / diagnostics and tap **اختبار شامل: الأذان + التذكير + القفل (5 ث)**.
5. Turn the screen off. The test alarm should fire after five seconds and play the selected Adhan.
6. After the Adhan ends:
   - **App blocker:** open any ordinary app (for example WhatsApp). Salat should return Home and show the same full-screen prayer reminder used by the prayer lock. Confirming prayer ends the test.
   - **Strict lock:** the full-screen reminder should remain visible without opening another app. Confirming prayer ends the test.
7. The temporary test lock expires automatically after ten minutes if left unconfirmed.

## Doze test (no overnight wait)

With the phone connected to ADB and USB debugging enabled:

```sh
adb shell dumpsys deviceidle force-idle
```

While the device is idle, schedule the five-second test from Salat. After observing the alarm and reminder, exit forced idle:

```sh
adb shell dumpsys deviceidle unforce
```

Some manufacturers add battery-management rules beyond Android's standard Doze behavior. Also test with Salat allowed to run in the background / unrestricted battery mode.

## Reboot test

1. Start a test lock.
2. Reboot the phone without confirming the test.
3. Unlock the phone and verify the blocker foreground service is restored. Open an ordinary app to verify the reminder screen appears.
4. Confirm the test prayer to clear the temporary lock.

## Important

- A successful APK build proves compilation only. Do the screen-off, Doze, reboot and app-open checks on a physical device.
- Android does not allow an app to override the user's force-stop action or all manufacturer-specific battery restrictions.
