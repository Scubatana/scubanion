package com.scubatana.app;

import android.content.Intent;
import android.provider.MediaStore;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "PhotoCapture")
public class PhotoCapturePlugin extends Plugin {

	@PluginMethod
	public void isAvailable(PluginCall call) {
		Intent capture = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
		JSObject result = new JSObject();
		result.put("available", capture.resolveActivity(getContext().getPackageManager()) != null);
		call.resolve(result);
	}
}
