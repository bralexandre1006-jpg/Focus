package com.alexandre.focus;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONObject;

/** App Focus de la montre : messages relayés par RST Fitness, traités même quand Focus est fermé. */
public class WatchLink extends BroadcastReceiver {
    static final String RST = "com.alexandre.rstfitness";
    static final String APP = "com.alexandre.focus";
    static final int MAX = 60000;
    static Link open;

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("focus_watch", Context.MODE_PRIVATE); }

    static void send(Context c, String payload) {
        c.sendBroadcast(new Intent(RST + ".VERS_MONTRE").setPackage(RST).putExtra("appId", APP).putExtra("payload", payload));
    }

    static JSONArray queue(Context c) {
        try { return new JSONArray(prefs(c).getString("queue", "[]")); } catch (Exception e) { return new JSONArray(); }
    }

    @Override
    public void onReceive(Context c, Intent i) {
        if (!(RST + ".DE_MONTRE").equals(i.getAction()) || !APP.equals(i.getStringExtra("appId"))) return;
        String p = i.getStringExtra("payload");
        if (p == null || p.length() > MAX) return;
        try {
            JSONObject m = new JSONObject(p);
            String t = m.optString("t");
            if ("?".equals(t)) {
                String r = prefs(c).getString("routines", "");
                if (!r.isEmpty()) send(c, r);
            } else if ("W".equals(t)) {
                String id = m.getString("i");
                synchronized (WatchLink.class) {
                    JSONArray q = queue(c);
                    boolean known = false;
                    for (int k = 0; k < q.length(); k++) if (id.equals(q.getJSONObject(k).optString("i"))) known = true;
                    if (!known) {
                        if (q.length() >= 50) return;
                        q.put(m);
                        if (!prefs(c).edit().putString("queue", q.toString()).commit()) return;
                    }
                }
                send(c, new JSONObject().put("t", "K").put("i", id).toString());
                if (open != null) open.received();
            }
        } catch (Exception ignored) { }
    }

    @CapacitorPlugin(name = "WatchLink")
    public static class Link extends Plugin {
        @Override public void load() { open = this; }
        @Override protected void handleOnDestroy() { if (open == this) open = null; }
        void received() { notifyListeners("seance", new JSObject()); }

        @PluginMethod
        public void setRoutines(PluginCall call) {
            prefs(getContext()).edit().putString("routines", call.getString("json", "")).apply();
            call.resolve();
        }

        @PluginMethod
        public void pending(PluginCall call) {
            call.resolve(new JSObject().put("json", queue(getContext()).toString()));
        }

        @PluginMethod
        public void done(PluginCall call) {
            String id = call.getString("id", "");
            synchronized (WatchLink.class) {
                JSONArray q = queue(getContext()), n = new JSONArray();
                for (int k = 0; k < q.length(); k++) { JSONObject o = q.optJSONObject(k); if (o != null && !id.equals(o.optString("i"))) n.put(o); }
                prefs(getContext()).edit().putString("queue", n.toString()).commit();
            }
            call.resolve();
        }
    }
}
