package com.alexandre.focus;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;

import org.json.JSONObject;

import java.util.Date;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;

/** App fermée : ajoute toutes les 15 min environ les pas de la montre (Health Connect) au total du widget et des alertes. */
public class WatchSync extends BroadcastReceiver {
    static final long EVERY = 15 * 60 * 1000L;

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences(FocusWidget.PREFS, Context.MODE_PRIVATE); }

    static void schedule(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent pi = PendingIntent.getBroadcast(c, 4545, new Intent(c, WatchSync.class), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        if (!prefs(c).getBoolean("wt_on", false)) { am.cancel(pi); return; }
        am.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, SystemClock.elapsedRealtime() + EVERY, pi);
    }

    /** Même calcul que fuseSteps dans index.html : par heure, le plus haut du téléphone et de la montre. */
    static int fuse(String day, JSONObject phone, JSArray srcs) {
        Map<String, Integer> h = new HashMap<>(); int ph = 0, w = 0, t = 0;
        if (phone != null) for (Iterator<String> it = phone.keys(); it.hasNext(); ) { String k = it.next(); if (k.startsWith(day)) { h.put(k, phone.optInt(k)); ph += phone.optInt(k); } }
        for (int i = 0; i < srcs.length(); i++) {
            JSONObject s = srcs.optJSONObject(i); if (s == null) continue;
            JSONObject o = s.optJSONObject("hours"), l = s.optJSONObject("long"); int n = l != null ? l.optInt(day) : 0;
            if (o != null) for (Iterator<String> it = o.keys(); it.hasNext(); ) { String k = it.next(); if (k.startsWith(day)) { n += o.optInt(k); h.merge(k, o.optInt(k), Math::max); } }
            w = Math.max(w, n);
        }
        if (w == 0) return 0;
        for (int v : h.values()) t += v;
        return Math.max(t, Math.max(ph, w));
    }

    /** À appeler juste après la lecture du capteur. Ne baisse jamais le total ; « fin » est toujours appelé, une seule fois. */
    static void merge(Context c, Runnable fin) {
        final Handler h = new Handler(Looper.getMainLooper());
        final boolean[] done = { false };
        final Runnable end = () -> h.post(() -> { if (done[0]) return; done[0] = true; fin.run(); });
        final String day = MidnightReceiver.dayKey(new Date());
        SharedPreferences p = prefs(c);
        if (!p.getBoolean("wt_on", false) || day.equals(p.getString("wt_skip", ""))) { fin.run(); return; }
        h.postDelayed(end, 4000);
        try {
            HealthPlugin.watchSteps(c, 1, (srcs, seen) -> StepCounterPlugin.hourly(c, 1, (JSObject phone) -> h.post(() -> {
                try { if (!done[0]) store(c, day, fuse(day, phone, srcs)); } catch (Throwable ignored) {}
                end.run();
            })), m -> end.run());
        } catch (Throwable t) { end.run(); }
    }

    static void store(Context c, String day, int total) {
        SharedPreferences p = prefs(c);
        if (!p.getBoolean("wt_on", false) || day.equals(p.getString("wt_skip", "")) || !day.equals(p.getString("date", "")) || total <= p.getInt("steps", 0)) return;
        p.edit().putInt("steps", total).apply();
        FocusWidget.push(c); WidgetTicker.pcSync(c);
    }

    @Override
    public void onReceive(Context ctx, Intent i) {
        final Context app = ctx.getApplicationContext();
        schedule(app);
        if (!prefs(app).getBoolean("wt_on", false)) return;
        final PendingResult pending = goAsync();
        final Runnable fin = () -> { if (pending != null) pending.finish(); };
        final SensorManager sm = (SensorManager) app.getSystemService(Context.SENSOR_SERVICE);
        final Sensor sensor = sm != null ? sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) : null;
        if (sensor == null) { merge(app, fin); return; }
        final Handler h = new Handler(Looper.getMainLooper());
        final boolean[] done = { false };
        final SensorEventListener l = new SensorEventListener() {
            @Override public void onSensorChanged(SensorEvent ev) {
                if (done[0]) return; done[0] = true; sm.unregisterListener(this);
                try { WidgetTicker.apply(app, (long) ev.values[0]); } catch (Throwable ignored) {}
                merge(app, fin);
            }
            @Override public void onAccuracyChanged(Sensor s, int a) {}
        };
        try { sm.registerListener(l, sensor, SensorManager.SENSOR_DELAY_NORMAL, h); }
        catch (Exception ex) { merge(app, fin); return; }
        h.postDelayed(() -> { if (done[0]) return; done[0] = true; sm.unregisterListener(l); WidgetTicker.fromRecording(app, () -> merge(app, fin)); }, 4000);
    }
}
