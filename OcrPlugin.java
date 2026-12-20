package com.alexandre.focus;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Rect;
import android.util.Base64;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;

@CapacitorPlugin(name = "Ocr")
public class OcrPlugin extends Plugin {
    @PluginMethod
    public void recognize(PluginCall call) {
        String b64 = call.getString("base64");
        if (b64 == null) { call.reject("no image"); return; }
        try {
            if (b64.startsWith("data:")) b64 = b64.substring(b64.indexOf(',') + 1);
            byte[] bytes = Base64.decode(b64, Base64.DEFAULT);
            Bitmap bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
            if (bmp == null) { call.reject("bad image"); return; }
            final TextRecognizer rec = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
            rec.process(InputImage.fromBitmap(bmp, 0))
                .addOnSuccessListener(t -> {
                    JSObject r = new JSObject();
                    r.put("text", t.getText());
                    JSArray lines = new JSArray();
                    for (Text.TextBlock b : t.getTextBlocks()) {
                        for (Text.Line l : b.getLines()) {
                            JSObject o = new JSObject();
                            o.put("t", l.getText());
                            Rect bx = l.getBoundingBox();
                            if (bx != null) { o.put("x", bx.left); o.put("y", bx.top); o.put("r", bx.right); o.put("b", bx.bottom); }
                            lines.put(o);
                        }
                    }
                    r.put("lines", lines);
                    call.resolve(r);
                    rec.close();
                })
                .addOnFailureListener(e -> { call.reject(String.valueOf(e.getMessage())); rec.close(); });
        } catch (Exception e) {
            call.reject(String.valueOf(e.getMessage()));
        }
    }
}
