package org.warmlink.relief;

import android.app.*;
import android.content.*;
import android.graphics.Color;
import android.os.Build;
import androidx.work.*;
import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.TimeUnit;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;

public final class Alerts extends Worker {
    static final String ORIGIN = "https://k3f3jrld6aa26qflqc67ciwsva0hgxkx.lambda-url.ap-southeast-2.on.aws";
    static final String CHANNEL = "field";
    static final String REGULAR = "team-inbox";
    static final String SAMPLE = "closed-test";
    static final String IMMEDIATE = "check-now";
    static final String INITIAL = "first-check";

    public Alerts(Context ctx, WorkerParameters params) { super(ctx, params); }

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("mobile", Context.MODE_PRIVATE); }
    static boolean enabled(Context c) {
        NotificationManager n = c.getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26) {
            n.createNotificationChannel(new NotificationChannel(CHANNEL, "WarmLink alerts", NotificationManager.IMPORTANCE_HIGH));
            if (n.getNotificationChannel(CHANNEL).getImportance() == NotificationManager.IMPORTANCE_NONE) return false;
        }
        return n.areNotificationsEnabled();
    }
    static Constraints network() {
        return new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
    }
    static void schedule(Context c) {
        WorkManager.getInstance(c).enqueueUniquePeriodicWork(REGULAR, ExistingPeriodicWorkPolicy.KEEP,
            new PeriodicWorkRequest.Builder(Alerts.class,15,TimeUnit.MINUTES)
                .setInitialDelay(15,TimeUnit.MINUTES).setConstraints(network()).build());
    }
    static void once(Context c, String name, int seconds) {
        WorkManager.getInstance(c).enqueueUniqueWork(name,ExistingWorkPolicy.REPLACE,
            new OneTimeWorkRequest.Builder(Alerts.class).setConstraints(network())
                .setInputData(new Data.Builder().putBoolean("sample", SAMPLE.equals(name)).build())
                .setInitialDelay(seconds,TimeUnit.SECONDS).build());
    }
    static String clear(Context c) {
        SharedPreferences p = prefs(c);
        String old = p.getString("device","");
        p.edit().clear().apply();
        for (String name : new String[]{REGULAR,INITIAL,IMMEDIATE,SAMPLE})
            WorkManager.getInstance(c).cancelUniqueWork(name);
        c.getSystemService(NotificationManager.class).cancelAll();
        return old;
    }

    static JSONObject request(JSONObject body, String cookie) throws Exception {
        HttpsURLConnection con = (HttpsURLConnection)new URL(ORIGIN + (cookie == null ? "/android" : "/control")).openConnection();
        try {
            con.setInstanceFollowRedirects(false);
            con.setRequestMethod("POST");
            con.setConnectTimeout(10000);
            con.setReadTimeout(14000);
            con.setRequestProperty("Content-Type","application/json");
            con.setRequestProperty("Origin",ORIGIN);
            if (cookie != null) con.setRequestProperty("Cookie",cookie);
            con.setDoOutput(true);
            try(OutputStream out = con.getOutputStream()) {
                out.write(body.toString().getBytes(StandardCharsets.UTF_8));
            }
            int code = con.getResponseCode();
            if (code == 401 || code == 403) throw new SecurityException();
            if (code != 200) throw new IOException("Server returned " + code);
            try(BufferedReader reader = new BufferedReader(new InputStreamReader(con.getInputStream(),StandardCharsets.UTF_8))) {
                StringBuilder data = new StringBuilder();
                String line;
                while ((line = reader.readLine()) != null) {
                    data.append(line);
                    if (data.length() > 65536) throw new IOException();
                }
                return new JSONObject(data.toString());
            }
        } finally { con.disconnect(); }
    }
    static void revoke(String old) {
        if (old.isEmpty()) return;
        try { request(new JSONObject().put("type","disable").put("device",old),null); }
        catch(Exception ignored) { /* The phone has already deleted its local credential. */ }
    }

    @Override public Result doWork() {
        Context c = getApplicationContext();
        boolean sample = getInputData().getBoolean("sample",false);
        SharedPreferences p = prefs(c);
        String device = p.getString("device","");
        if ((!sample && device.isEmpty()) || !enabled(c)) return Result.success();
        try {
            JSONObject body = new JSONObject().put("type",sample ? "sample" : "poll");
            if (!sample) body.put("device",device).put("cursor",p.getString("cursor",""));
            JSONObject response = request(body,null);
            JSONArray events = response.getJSONArray("events");
            for (int i=0;i<events.length();i++) {
                if (isStopped() || (!sample && !device.equals(p.getString("device","")))) return Result.success();
                JSONObject event = events.getJSONObject(i);
                String kind = event.getString("kind");
                String id = event.getString("id");
                if (sample && !kind.equals("test")) return Result.failure();
                post(c,kind,id);
                if (!sample && kind.equals("adminTest")) {
                    request(new JSONObject().put("device",device).put("type","ackTest").put("id",id),null);
                }
            }
            if (!sample && device.equals(p.getString("device",""))) {
                String cursor = response.getString("cursor");
                SharedPreferences.Editor edit = p.edit().putLong("checked",System.currentTimeMillis());
                if (cursor.compareTo(p.getString("cursor","")) > 0) edit.putString("cursor",cursor);
                edit.apply();
            }
            return Result.success();
        } catch(SecurityException expired) {
            if (!sample && enabled(c) && device.equals(p.getString("device",""))) p.edit().clear().apply();
            return Result.failure();
        } catch(Exception offline) {
            return getRunAttemptCount() < 4 ? Result.retry() : Result.failure();
        }
    }

    static void post(Context c,String kind,String id) {
        String title, message, path="/#network";
        switch(kind) {
            case "test": title="Closed-app test"; message="WarmLink reached AWS and posted this sample on Android."; path="/"; break;
            case "adminTest": title="Main admin test"; message="Your WarmLink account is connected to Android alerts."; path="/#admin"; break;
            case "review": title="Access request"; message="Review a new request in Admin centre."; path="/#admin"; break;
            case "route": case "shiftRoute":
                title="Route change waiting"; message="Stop safely before reviewing your route.";
                if(kind.equals("shiftRoute")) path="/"; break;
            case "reviewRoute": title="Guide found an overlap"; message="Review the proposed change in Dispatch."; break;
            case "arrival": title="Delivery arrived"; message="Check the supplies and confirm receipt."; break;
            case "receipt": title="Receipt recorded"; message="Check the remaining load."; break;
            case "assignment": title="Assignment changed"; message="Open Dispatch for details."; break;
            case "pickup": title="New pickup"; message="Check the requested capacity."; break;
            case "dispatch": title="Dispatch updated"; message="Review the latest change."; break;
            default: title="Shift updated"; message="Open WarmLink for details."; path="/";
        }
        Intent tap = new Intent(c,MainActivity.class).putExtra("screen",path)
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent open = PendingIntent.getActivity(c,path.hashCode(),tap,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c,CHANNEL) : new Notification.Builder(c);
        c.getSystemService(NotificationManager.class).notify(kind, id.hashCode(), b.setSmallIcon(R.drawable.ic_alert)
            .setContentTitle(title).setContentText(message).setContentIntent(open).setAutoCancel(true)
            .setOnlyAlertOnce(true).setVisibility(Notification.VISIBILITY_PRIVATE)
            .setColor(Color.rgb(0,102,220)).build());
    }
}
