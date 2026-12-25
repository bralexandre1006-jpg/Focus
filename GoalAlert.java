package com.alexandre.focus;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/** Deux alertes par jour au plus (13 h et 20 h) : protéines, pas et pesée qui manquent encore. Rien si tout est fait. */
public class GoalAlert extends BroadcastReceiver {
    static final int[] HOURS = { 13, 20 };
    static final int NOTIF_ID = 9601;
    static final String CH = "goal_alerts";

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences(FocusWidget.PREFS, Context.MODE_PRIVATE); }

    static PendingIntent intent(Context c, int slot) {
        return PendingIntent.getBroadcast(c, 9610 + slot, new Intent(c, GoalAlert.class).putExtra("slot", slot), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    static void schedule(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        SharedPreferences p = prefs(c);
        for (int s = 0; s < HOURS.length; s++) {
            PendingIntent pi = intent(c, s);
            if (!p.contains("ga_date") || !p.getBoolean("ga_on", true)) { am.cancel(pi); continue; }
            Calendar cal = Calendar.getInstance();
            cal.set(Calendar.HOUR_OF_DAY, HOURS[s]); cal.set(Calendar.MINUTE, 0); cal.set(Calendar.SECOND, 0); cal.set(Calendar.MILLISECOND, 0);
            if (cal.getTimeInMillis() <= System.currentTimeMillis()) cal.add(Calendar.DAY_OF_YEAR, 1);
            long t = cal.getTimeInMillis();
            try {
                if (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, pi);
                else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, pi);
            } catch (SecurityException e) { am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, pi); }
        }
    }

    static String nb(int v) { return String.format(Locale.FRANCE, "%,d", v).replace('\u202f', ' ').replace('\u00a0', ' '); }

    static List<String> missing(Context c) {
        SharedPreferences p = prefs(c);
        String today = MidnightReceiver.dayKey(new Date());
        boolean noted = today.equals(p.getString("ga_date", ""));
        int prot = noted ? p.getInt("ga_prot", 0) : 0, protGoal = p.getInt("ga_protGoal", 0);
        int steps = today.equals(p.getString("date", "")) ? p.getInt("steps", 0) : 0, stepGoal = p.getInt("stepGoal", 0);
        List<String> l = new ArrayList<>();
        if (protGoal > prot) l.add("Protéines : encore " + (protGoal - prot) + " g");
        if (stepGoal > steps) l.add("Pas : encore " + nb(stepGoal - steps));
        if (!noted || !p.getBoolean("ga_weighed", false)) l.add("Poids : pas encore noté");
        return l;
    }

    static void send(Context c, int slot) {
        SharedPreferences p = prefs(c);
        String today = MidnightReceiver.dayKey(new Date());
        if (today.equals(p.getString("ga_sent" + slot, ""))) return;
        List<String> l = missing(c);
        if (l.isEmpty()) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CH) == null)
            nm.createNotificationChannel(new NotificationChannel(CH, "Alertes objectifs", NotificationManager.IMPORTANCE_DEFAULT));
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CH) : new Notification.Builder(c);
        b.setSmallIcon(RestTimer.icon(c)).setContentTitle(slot == 0 ? "Il te reste à faire aujourd'hui" : "Avant la fin de la journée")
            .setContentText(String.join(" · ", l)).setStyle(new Notification.BigTextStyle().bigText(String.join("\n", l)))
            .setAutoCancel(true).setContentIntent(RestTimer.openApp(c)).setColor(0xFFD7FF3A).setCategory(Notification.CATEGORY_REMINDER);
        try { nm.notify(NOTIF_ID, b.build()); p.edit().putString("ga_sent" + slot, today).apply(); } catch (SecurityException ignored) {}
    }

    @Override
    public void onReceive(Context ctx, Intent i) {
        final Context app = ctx.getApplicationContext();
        final int slot = i.getIntExtra("slot", 0);
        schedule(app);
        int h = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
        if (!prefs(app).getBoolean("ga_on", true) || h < HOURS[slot] || (slot == 0 && h >= 17)) return;
        final PendingResult pending = goAsync();
        final Runnable last = () -> { try { send(app, slot); } catch (Throwable ignored) {} if (pending != null) pending.finish(); };
        final Runnable end = () -> WatchSync.merge(app, last);
        final SensorManager sm = (SensorManager) app.getSystemService(Context.SENSOR_SERVICE);
        final Sensor sensor = sm != null ? sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) : null;
        if (sensor == null) { end.run(); return; }
        final Handler hd = new Handler(Looper.getMainLooper());
        final boolean[] done = { false };
        final SensorEventListener l = new SensorEventListener() {
            @Override public void onSensorChanged(SensorEvent ev) {
                if (done[0]) return; done[0] = true; sm.unregisterListener(this);
                try { WidgetTicker.apply(app, (long) ev.values[0]); } catch (Throwable ignored) {}
                end.run();
            }
            @Override public void onAccuracyChanged(Sensor s, int a) {}
        };
        try { sm.registerListener(l, sensor, SensorManager.SENSOR_DELAY_NORMAL, hd); }
        catch (Exception ex) { end.run(); return; }
        hd.postDelayed(() -> { if (done[0]) return; done[0] = true; sm.unregisterListener(l); WidgetTicker.fromRecording(app, end); }, 4000);
    }
}
