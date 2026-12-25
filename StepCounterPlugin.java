package com.alexandre.focus;

import android.Manifest;
import android.content.Context;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.SystemClock;

import com.google.android.gms.common.ConnectionResult;
import com.google.android.gms.common.GoogleApiAvailability;
import com.google.android.gms.fitness.FitnessLocal;
import com.google.android.gms.fitness.LocalRecordingClient;
import com.google.android.gms.fitness.data.LocalBucket;
import com.google.android.gms.fitness.data.LocalDataPoint;
import com.google.android.gms.fitness.data.LocalDataSet;
import com.google.android.gms.fitness.data.LocalDataType;
import com.google.android.gms.fitness.data.LocalField;
import com.google.android.gms.fitness.request.LocalDataReadRequest;

import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;
import java.util.concurrent.TimeUnit;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * Lit le compteur de pas materiel (TYPE_STEP_COUNTER).
 * Ce compteur tourne en permanence dans le telephone, meme app fermee,
 * et donne le total de pas depuis le dernier redemarrage.
 */
@CapacitorPlugin(
    name = "StepCounter",
    permissions = { @Permission(strings = { Manifest.permission.ACTIVITY_RECOGNITION }, alias = "activity") }
)
public class StepCounterPlugin extends Plugin implements SensorEventListener {

    private SensorManager sensorManager;
    private Sensor stepSensor;
    private boolean listening = false;
    private long lastTotal = -1;

    @Override
    public void load() {
        sensorManager = (SensorManager) getContext().getSystemService(Context.SENSOR_SERVICE);
        if (sensorManager != null) {
            stepSensor = sensorManager.getDefaultSensor(Sensor.TYPE_STEP_COUNTER);
        }
        try { WidgetTicker.schedule(getContext()); } catch (Throwable t) {}
        try { WatchSync.schedule(getContext()); } catch (Throwable t) {}
    }

    @PluginMethod
    public void restStart(PluginCall call) {
        RestTimer.start(getContext(), call.getData().optLong("end", System.currentTimeMillis()), call.getString("label", ""), call.getString("sound", "bip"));
        call.resolve();
    }

    @PluginMethod
    public void restStop(PluginCall call) {
        RestTimer.stop(getContext());
        call.resolve();
    }

    @PluginMethod
    public void restPreview(PluginCall call) {
        RestTimer.preview(getContext(), call.getString("sound", "bip"));
        call.resolve();
    }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("available", stepSensor != null);
        call.resolve(ret);
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (stepSensor == null) {
            call.reject("Capteur de pas absent");
            return;
        }
        if (getPermissionState("activity") != PermissionState.GRANTED) {
            requestPermissionForAlias("activity", call, "activityPermsCallback");
            return;
        }
        listen();
        call.resolve();
    }

    @PermissionCallback
    private void activityPermsCallback(PluginCall call) {
        if (getPermissionState("activity") == PermissionState.GRANTED) {
            listen();
            call.resolve();
        } else {
            call.reject("Permission activite physique refusee");
        }
    }

    private void listen() {
        if (sensorManager == null || stepSensor == null) return;
        sensorManager.unregisterListener(this);
        sensorManager.registerListener(this, stepSensor, SensorManager.SENSOR_DELAY_NORMAL);
        listening = true;
        MidnightReceiver.schedule(getContext());
        subscribeRecording();
    }

    // Enregistreur de pas Google Play : compte en arrière-plan même quand Focus est fermé
    private boolean recordingAvailable() {
        try {
            return GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(getContext(),
                LocalRecordingClient.LOCAL_RECORDING_CLIENT_MIN_VERSION_CODE) == ConnectionResult.SUCCESS;
        } catch (Throwable t) { return false; }
    }

    private void subscribeRecording() {
        if (!recordingAvailable()) return;
        try { FitnessLocal.getLocalRecordingClient(getContext()).subscribe(LocalDataType.TYPE_STEP_COUNT_DELTA); } catch (Throwable t) {}
    }

    @PluginMethod
    public void getDailySteps(PluginCall call) {
        final JSObject ret = new JSObject();
        final JSObject days = new JSObject();
        if (!recordingAvailable() || getPermissionState("activity") != PermissionState.GRANTED) {
            ret.put("available", false); ret.put("days", days); call.resolve(ret); return;
        }
        try {
            subscribeRecording();
            int n = Math.max(1, Math.min(9, call.getInt("days", 3)));
            Calendar c = Calendar.getInstance();
            long end = c.getTimeInMillis() / 1000;
            c.set(Calendar.HOUR_OF_DAY, 0); c.set(Calendar.MINUTE, 0); c.set(Calendar.SECOND, 0); c.set(Calendar.MILLISECOND, 0);
            c.add(Calendar.DAY_OF_YEAR, -(n - 1));
            long start = c.getTimeInMillis() / 1000;
            LocalDataReadRequest req = new LocalDataReadRequest.Builder()
                .aggregate(LocalDataType.TYPE_STEP_COUNT_DELTA)
                .bucketByTime(1, TimeUnit.DAYS)
                .setTimeRange(start, end, TimeUnit.SECONDS)
                .build();
            final SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
            FitnessLocal.getLocalRecordingClient(getContext()).readData(req)
                .addOnSuccessListener(resp -> {
                    for (LocalBucket b : resp.getBuckets()) {
                        for (LocalDataSet ds : b.getDataSets()) {
                            for (LocalDataPoint dp : ds.getDataPoints()) {
                                String k = f.format(new Date(dp.getStartTime(TimeUnit.MILLISECONDS)));
                                int v = 0;
                                for (LocalField fl : dp.getDataType().getFields()) v += dp.getValue(fl).asInt();
                                int prev = days.has(k) ? days.optInt(k) : 0;
                                days.put(k, prev + v);
                            }
                        }
                    }
                    ret.put("available", true); ret.put("days", days); call.resolve(ret);
                })
                .addOnFailureListener(e -> { ret.put("available", false); ret.put("days", days); call.resolve(ret); });
        } catch (Throwable t) {
            ret.put("available", false); ret.put("days", days); call.resolve(ret);
        }
    }

    /** Pas du telephone heure par heure (cle yyyy-MM-dd-HH), pour les croiser avec ceux de la montre. */
    @PluginMethod
    public void getHourlySteps(PluginCall call) {
        hourly(getContext(), call.getInt("days", 3), hours -> {
            JSObject ret = new JSObject();
            ret.put("available", hours != null); ret.put("hours", hours != null ? hours : new JSObject()); call.resolve(ret);
        });
    }

    interface Hours { void ok(JSObject hours); }

    /** Rend null si l'enregistreur n'est pas lisible. */
    static void hourly(Context ctx, int days, Hours cb) {
        try {
            if (GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(ctx, LocalRecordingClient.LOCAL_RECORDING_CLIENT_MIN_VERSION_CODE) != ConnectionResult.SUCCESS) { cb.ok(null); return; }
            Calendar c = Calendar.getInstance();
            long end = c.getTimeInMillis() / 1000;
            c.set(Calendar.HOUR_OF_DAY, 0); c.set(Calendar.MINUTE, 0); c.set(Calendar.SECOND, 0); c.set(Calendar.MILLISECOND, 0);
            c.add(Calendar.DAY_OF_YEAR, -(Math.max(1, Math.min(9, days)) - 1));
            LocalDataReadRequest req = new LocalDataReadRequest.Builder()
                .aggregate(LocalDataType.TYPE_STEP_COUNT_DELTA)
                .bucketByTime(1, TimeUnit.HOURS)
                .setTimeRange(c.getTimeInMillis() / 1000, end, TimeUnit.SECONDS)
                .build();
            final SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd-HH", Locale.US);
            FitnessLocal.getLocalRecordingClient(ctx).readData(req)
                .addOnSuccessListener(resp -> {
                    JSObject hours = new JSObject();
                    for (LocalBucket b : resp.getBuckets()) {
                        String k = f.format(new Date(b.getStartTime(TimeUnit.MILLISECONDS)));
                        int v = 0;
                        for (LocalDataSet ds : b.getDataSets())
                            for (LocalDataPoint dp : ds.getDataPoints())
                                for (LocalField fl : dp.getDataType().getFields()) v += dp.getValue(fl).asInt();
                        if (v > 0) hours.put(k, hours.optInt(k) + v);
                    }
                    cb.ok(hours);
                })
                .addOnFailureListener(e -> cb.ok(null));
        } catch (Throwable t) { cb.ok(null); }
    }

    @PluginMethod
    public void setWidget(PluginCall call) {
        android.content.SharedPreferences.Editor e = getContext().getSharedPreferences(FocusWidget.PREFS, Context.MODE_PRIVATE).edit();
        e.putInt("steps", call.getInt("steps", 0));
        e.putInt("stepGoal", call.getInt("stepGoal", 8000));
        e.putInt("kcal", call.getInt("kcal", 0));
        e.putInt("kcalGoal", call.getInt("kcalGoal", 2000));
        e.putString("date", call.getString("date", ""));
        e.putString("s7", call.getString("s7", ""));
        e.putString("k7", call.getString("k7", ""));
        e.putString("w7d", call.getString("w7d", ""));
        e.putString("mo", call.getString("mo", ""));
        e.putString("moKey", call.getString("moKey", ""));
        e.putInt("wk", call.getInt("wk", 0));
        e.putBoolean("tdTom", call.getBoolean("tdTom", true));
        e.putLong("refTotal", lastTotal);
        e.putFloat("kpp", (float) call.getData().optDouble("kpp", 0.04));
        e.putString("ga_date", call.getString("date", ""));
        e.putInt("ga_prot", call.getInt("prot", 0));
        e.putInt("ga_protGoal", call.getInt("protGoal", 0));
        e.putBoolean("ga_weighed", call.getBoolean("weighed", false));
        e.putBoolean("ga_on", call.getBoolean("alerts", true));
        e.putBoolean("wt_on", call.getBoolean("watch", false));
        e.putString("wt_skip", call.getBoolean("manual", false) ? call.getString("date", "") : "");
        e.apply();
        try { FocusWidget.push(getContext()); WidgetTicker.schedule(getContext()); } catch (Throwable t) {}
        try { GoalAlert.schedule(getContext()); } catch (Throwable t) {}
        try { WatchSync.schedule(getContext()); } catch (Throwable t) {}
        call.resolve();
    }

    /** Code et adresse de la synchro PC, pour l'envoi des pas en arriere-plan. */
    @PluginMethod
    public void batteryStatus(PluginCall call) {
        JSObject r = new JSObject();
        boolean ok = true;
        if (android.os.Build.VERSION.SDK_INT >= 23) {
            android.os.PowerManager pm = (android.os.PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
            ok = pm == null || pm.isIgnoringBatteryOptimizations(getContext().getPackageName());
        }
        r.put("ignored", ok); call.resolve(r);
    }

    @PluginMethod
    public void askBattery(PluginCall call) {
        Context c = getContext();
        try {
            android.content.Intent i = new android.content.Intent(android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, android.net.Uri.parse("package:" + c.getPackageName()));
            i.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK); c.startActivity(i);
        } catch (Throwable t) {
            try { android.content.Intent i = new android.content.Intent(android.provider.Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS); i.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK); c.startActivity(i); } catch (Throwable ignored) {}
        }
        call.resolve();
    }

    @PluginMethod
    public void setSync(PluginCall call) {
        getContext().getSharedPreferences(FocusWidget.PREFS, Context.MODE_PRIVATE).edit()
            .putString("syncCode", call.getString("code", "")).putString("syncUrl", call.getString("url", "")).apply();
        try { WidgetTicker.schedule(getContext()); } catch (Throwable t) {}
        call.resolve();
    }

    /** Valeurs du compteur relevees chaque nuit a 00:00, par jour (yyyy-MM-dd). */
    @PluginMethod
    public void getSnapshots(PluginCall call) {
        JSObject snaps = new JSObject();
        android.content.SharedPreferences p = getContext().getSharedPreferences(MidnightReceiver.PREFS, Context.MODE_PRIVATE);
        for (java.util.Map.Entry<String, ?> e : p.getAll().entrySet()) {
            if (e.getKey().startsWith("mid_") && e.getValue() instanceof Long) {
                snaps.put(e.getKey().substring(4), (long) (Long) e.getValue());
            }
        }
        JSObject ret = new JSObject();
        ret.put("snapshots", snaps);
        call.resolve(ret);
    }

    @Override
    public void onSensorChanged(SensorEvent event) {
        if (event.sensor.getType() != Sensor.TYPE_STEP_COUNTER) return;
        lastTotal = (long) event.values[0];
        JSObject ret = new JSObject();
        ret.put("total", (long) event.values[0]);
        // Heure du dernier demarrage du telephone (le compteur repart de 0 a ce moment-la)
        ret.put("bootTime", System.currentTimeMillis() - SystemClock.elapsedRealtime());
        notifyListeners("steps", ret);
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {}

    @Override
    protected void handleOnResume() {
        // Re-enregistrer force une lecture immediate du total au retour dans l'app
        if (listening) listen();
    }

    @Override
    protected void handleOnDestroy() {
        if (sensorManager != null) sensorManager.unregisterListener(this);
    }
}
