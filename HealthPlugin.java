package com.alexandre.focus;

import android.content.Context;
import android.content.Intent;
import android.os.Build;

import androidx.activity.result.ActivityResult;
import androidx.activity.result.contract.ActivityResultContract;
import androidx.health.connect.client.HealthConnectClient;
import androidx.health.connect.client.HealthConnectFeatures;
import androidx.health.connect.client.PermissionController;
import androidx.health.connect.client.records.StepsRecord;
import androidx.health.connect.client.records.WeightRecord;
import androidx.health.connect.client.request.ReadRecordsRequest;
import androidx.health.connect.client.response.ReadRecordsResponse;
import androidx.health.connect.client.time.TimeRangeFilter;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import kotlin.coroutines.Continuation;
import kotlin.coroutines.CoroutineContext;
import kotlin.coroutines.EmptyCoroutineContext;
import kotlin.coroutines.intrinsics.IntrinsicsKt;
import kotlin.jvm.JvmClassMappingKt;

/** Poids (balance) et pas (montre) lus dans Health Connect, en lecture seule. */
@CapacitorPlugin(name = "Health")
public class HealthPlugin extends Plugin {
    static final String READ_WEIGHT = "android.permission.health.READ_WEIGHT";
    static final String READ_STEPS = "android.permission.health.READ_STEPS";
    static final String READ_BG = "android.permission.health.READ_HEALTH_DATA_IN_BACKGROUND";
    static final String PROVIDER = "com.google.android.apps.healthdata";

    interface Done { void ok(Object r); }
    interface Fail { void ko(String m); }
    interface Steps { void ok(JSArray srcs, Set<String> seen); }

    /** Appelle une fonction « suspend » Kotlin depuis Java. */
    static Continuation<Object> cont(PluginCall call, Done d) { return cont(d, call::reject); }
    static Continuation<Object> cont(Done d, Fail f) {
        return new Continuation<Object>() {
            @Override public CoroutineContext getContext() { return EmptyCoroutineContext.INSTANCE; }
            @Override public void resumeWith(Object r) {
                if (r instanceof kotlin.Result.Failure) { Throwable t = ((kotlin.Result.Failure) r).exception; f.ko(t != null ? String.valueOf(t.getMessage()) : "erreur"); }
                else { try { d.ok(r); } catch (Throwable t) { f.ko(String.valueOf(t.getMessage())); } }
            }
        };
    }
    static void run(Object ret, Continuation<Object> c) { if (ret != IntrinsicsKt.getCOROUTINE_SUSPENDED()) c.resumeWith(ret); }

    boolean available() { return available(getContext()); }
    static boolean available(Context c) {
        return Build.VERSION.SDK_INT >= 26 && HealthConnectClient.getSdkStatus(c, PROVIDER) == HealthConnectClient.SDK_AVAILABLE;
    }
    static boolean bgOk(Context c) {
        try { return HealthConnectClient.getOrCreate(c).getFeatures().getFeatureStatus(HealthConnectFeatures.FEATURE_READ_HEALTH_DATA_IN_BACKGROUND) == HealthConnectFeatures.FEATURE_STATUS_AVAILABLE; }
        catch (Throwable t) { return false; }
    }

    @PluginMethod
    public void status(PluginCall call) {
        JSObject o = new JSObject();
        if (!available()) { o.put("available", false); o.put("granted", false); o.put("steps", false); call.resolve(o); return; }
        try {
            HealthConnectClient hc = HealthConnectClient.getOrCreate(getContext());
            Continuation<Object> c = cont(call, r -> { o.put("available", true); o.put("granted", ((Set<?>) r).contains(READ_WEIGHT)); o.put("steps", ((Set<?>) r).contains(READ_STEPS)); o.put("bg", ((Set<?>) r).contains(READ_BG)); o.put("bgOk", bgOk(getContext())); call.resolve(o); });
            run(hc.getPermissionController().getGrantedPermissions(c), c);
        } catch (Throwable t) { call.reject(String.valueOf(t.getMessage())); }
    }

    @PluginMethod
    public void request(PluginCall call) {
        if (!available()) { call.reject("indisponible"); return; }
        try {
            ActivityResultContract<Set<String>, Set<String>> ct = PermissionController.createRequestPermissionResultContract(PROVIDER);
            Intent i = ct.createIntent(getContext(), wantedSet(call));
            startActivityForResult(call, i, "permDone");
        } catch (Throwable t) { call.reject(String.valueOf(t.getMessage())); }
    }

    @ActivityCallback
    private void permDone(PluginCall call, ActivityResult res) {
        if (call == null) return;
        Set<String> got = PermissionController.createRequestPermissionResultContract(PROVIDER).parseResult(res.getResultCode(), res.getData());
        JSObject o = new JSObject(); o.put("granted", got != null && got.contains(wanted(call))); o.put("bg", got != null && got.contains(READ_BG)); call.resolve(o);
    }

    static String wanted(PluginCall call) { return "steps".equals(call.getString("type", "")) ? READ_STEPS : READ_WEIGHT; }
    private Set<String> wantedSet(PluginCall call) {
        Set<String> s = new HashSet<>(Collections.singleton(wanted(call)));
        if (s.contains(READ_STEPS) && bgOk(getContext())) s.add(READ_BG);
        return s;
    }

    /** Ouvre l'écran Health Connect du téléphone (données et autorisations). */
    @PluginMethod
    public void openSettings(PluginCall call) {
        String[] acts = { "android.health.connect.action.HEALTH_HOME_SETTINGS", "androidx.health.ACTION_HEALTH_CONNECT_SETTINGS", "android.health.connect.action.MANAGE_HEALTH_DATA" };
        for (String a : acts) {
            try { Intent i = new Intent(a).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); getActivity().startActivity(i); call.resolve(); return; } catch (Throwable ignored) {}
        }
        call.reject("introuvable");
    }

    /** Pesées depuis « since » (ms), de la plus récente à la plus ancienne. */
    @PluginMethod
    public void readWeights(PluginCall call) {
        if (!available()) { call.reject("indisponible"); return; }
        try {
            long since = (long) call.getDouble("since", 0.0).doubleValue();
            if (since <= 0) since = System.currentTimeMillis() - 60L * 86400000L;
            HealthConnectClient hc = HealthConnectClient.getOrCreate(getContext());
            ReadRecordsRequest<WeightRecord> req = new ReadRecordsRequest<>(JvmClassMappingKt.getKotlinClass(WeightRecord.class),
                TimeRangeFilter.after(Instant.ofEpochMilli(since)), Collections.emptySet(), false, 500, null);
            Continuation<Object> c = cont(call, r -> {
                JSArray a = new JSArray();
                for (Object x : ((ReadRecordsResponse<?>) r).getRecords()) {
                    WeightRecord w = (WeightRecord) x; JSObject o = new JSObject();
                    o.put("t", w.getTime().toEpochMilli()); if (w.getZoneOffset() != null) o.put("off", w.getZoneOffset().getTotalSeconds());
                    try { o.put("src", w.getMetadata().getDataOrigin().getPackageName()); } catch (Throwable ignored) {} o.put("kg", w.getWeight().getKilograms()); a.put(o);
                }
                JSObject out = new JSObject(); out.put("items", a); call.resolve(out);
            });
            run(hc.readRecords(req, c), c);
        } catch (Throwable t) { call.reject(String.valueOf(t.getMessage())); }
    }

    /** Compteurs du téléphone lui-même : Focus les a déjà par son propre capteur. */
    static boolean isPhone(String pkg) {
        return pkg.equals("android") || pkg.startsWith("com.android.healthconnect") || pkg.equals("com.google.android.apps.fitness") || pkg.equals("com.alexandre.focus");
    }

    /** Pas des autres appareils (montre), par source : heure par heure, et à part les relevés trop longs pour être découpés. */
    @PluginMethod
    public void readSteps(PluginCall call) {
        watchSteps(getContext(), call.getInt("days", 3), (a, seen) -> {
            JSObject out = new JSObject(); out.put("srcs", a); JSArray p = new JSArray(); for (String k : seen) p.put(k); out.put("seen", p); call.resolve(out);
        }, call::reject);
    }

    static void watchSteps(Context ctx, int days, Steps ok, Fail ko) {
        if (!available(ctx)) { ko.ko("indisponible"); return; }
        try {
            Calendar c = Calendar.getInstance();
            c.set(Calendar.HOUR_OF_DAY, 0); c.set(Calendar.MINUTE, 0); c.set(Calendar.SECOND, 0); c.set(Calendar.MILLISECOND, 0);
            c.add(Calendar.DAY_OF_YEAR, -(Math.max(1, Math.min(9, days)) - 1));
            stepsPage(ok, ko, HealthConnectClient.getOrCreate(ctx), Instant.ofEpochMilli(c.getTimeInMillis()), null, new HashMap<>(), new HashSet<>());
        } catch (Throwable t) { ko.ko(String.valueOf(t.getMessage())); }
    }

    private static void stepsPage(Steps ok, Fail ko, HealthConnectClient hc, Instant from, String token, Map<String, List<long[]>> by, Set<String> seen) {
        ReadRecordsRequest<StepsRecord> req = new ReadRecordsRequest<>(JvmClassMappingKt.getKotlinClass(StepsRecord.class),
            TimeRangeFilter.after(from), Collections.emptySet(), true, 2000, token);
        Continuation<Object> c = cont(r -> {
            ReadRecordsResponse<?> res = (ReadRecordsResponse<?>) r;
            for (Object x : res.getRecords()) {
                StepsRecord s = (StepsRecord) x; String pkg = s.getMetadata().getDataOrigin().getPackageName();
                seen.add(pkg); if (isPhone(pkg)) continue;
                by.computeIfAbsent(pkg, k -> new ArrayList<>()).add(new long[] { s.getStartTime().toEpochMilli(), s.getEndTime().toEpochMilli(), s.getCount() });
            }
            String next = res.getPageToken();
            if (next != null && !next.isEmpty()) { stepsPage(ok, ko, hc, from, next, by, seen); return; }
            JSArray a = new JSArray();
            for (Map.Entry<String, List<long[]>> e : by.entrySet()) a.put(StepHours.split(e.getKey(), e.getValue()));
            ok.ok(a, seen);
        }, ko);
        run(hc.readRecords(req, c), c);
    }

    static class StepHours {
        static final long H = 3600000L;

        static JSObject split(String pkg, List<long[]> l) {
            // même début : le relevé le plus long d'abord, les morceaux déjà couverts ne sont pas recomptés
            l.sort((p, q) -> p[0] != q[0] ? Long.compare(p[0], q[0]) : Long.compare(q[1], p[1]));
            java.text.SimpleDateFormat fh = new java.text.SimpleDateFormat("yyyy-MM-dd-HH", java.util.Locale.US), fd = new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US);
            Map<String, Double> hours = new HashMap<>(), lng = new HashMap<>(); long cur = 0, last = 0;
            for (long[] r : l) {
                long s = Math.max(r[0], cur), e = r[1]; if (e <= s) continue;
                double per = r[2] / (double) (r[1] - r[0]); cur = e; last = e;
                if (r[1] - r[0] > 2 * H) { lng.merge(fd.format(new java.util.Date(r[0])), per * (e - s), Double::sum); continue; }
                while (s < e) { long n = Math.min(e, (s / H + 1) * H); hours.merge(fh.format(new java.util.Date(s)), per * (n - s), Double::sum); s = n; }
            }
            JSObject o = new JSObject(), h = new JSObject(), d = new JSObject();
            for (Map.Entry<String, Double> e : hours.entrySet()) h.put(e.getKey(), (int) Math.round(e.getValue()));
            for (Map.Entry<String, Double> e : lng.entrySet()) d.put(e.getKey(), (int) Math.round(e.getValue()));
            o.put("pkg", pkg); o.put("last", last); o.put("hours", h); o.put("long", d); return o;
        }
    }
}
