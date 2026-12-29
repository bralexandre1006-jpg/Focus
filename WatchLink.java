package com.alexandre.focus;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** App Focus de la montre : répond avec les infos du jour (messages relayés par RST Fitness), même quand Focus est fermé. */
public class WatchLink extends BroadcastReceiver {
    static final String RST = "com.alexandre.rstfitness";
    static final String APP = "com.alexandre.focus";

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("focus_watch", Context.MODE_PRIVATE); }

    @Override
    public void onReceive(Context c, Intent i) {
        if (!(RST + ".DE_MONTRE").equals(i.getAction()) || !APP.equals(i.getStringExtra("appId"))) return;
        String p = i.getStringExtra("payload");
        if (p == null || p.length() > 2000) return;
        try {
            if (!"?".equals(new JSONObject(p).optString("t"))) return;
            String day = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
            SharedPreferences f = c.getSharedPreferences(FocusWidget.PREFS, Context.MODE_PRIVATE);
            int[] r = FocusWidget.data(c);
            JSONObject o = new JSONObject().put("t", "D").put("d", day).put("s", r[0]).put("g", r[1]).put("k", r[2]).put("kg", r[3])
                .put("p", day.equals(f.getString("ga_date", "")) ? f.getInt("ga_prot", 0) : 0).put("x", r[60]).put("w", prefs(c).getString("w", ""));
            c.sendBroadcast(new Intent(RST + ".VERS_MONTRE").setPackage(RST).putExtra("appId", APP).putExtra("payload", o.toString()));
        } catch (Exception ignored) { }
    }

    @CapacitorPlugin(name = "WatchLink")
    public static class Link extends Plugin {
        @PluginMethod
        public void setWeight(PluginCall call) {
            prefs(getContext()).edit().clear().putString("w", call.getString("w", "")).apply();
            call.resolve();
        }
    }
}
