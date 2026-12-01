# ============================================================================
# AltiSignal — ProGuard / R8 Rules
# ============================================================================

# ---- Retrofit & OkHttp ----
# Keep Retrofit interface methods (they are invoked reflectively)
-keepattributes Signature
-keepattributes *Annotation*
-keep,allowobfuscation interface retrofit2.Call
-keep,allowobfuscation interface retrofit2.Callback
-dontwarn retrofit2.**
-keep class retrofit2.** { *; }
-keepclasseswithmembers class * {
    @retrofit2.http.* <methods>;
}

# OkHttp platform-specific classes
-dontwarn okhttp3.internal.platform.**
-dontwarn org.conscrypt.**
-dontwarn org.bouncycastle.**
-dontwarn org.openjsse.**

# ---- Gson ----
# Keep model classes that Gson serialises/deserialises via reflection
-keep class com.altisignal.agent.data.model.** { *; }
-keepclassmembers class * {
    @com.google.gson.annotations.SerializedName <fields>;
}
-keep class com.google.gson.** { *; }

# ---- Room ----
-keep class * extends androidx.room.RoomDatabase { *; }
-keepclassmembers class * {
    @androidx.room.* <methods>;
}
-dontwarn androidx.room.paging.**

# ---- Coroutines ----
-keepnames class kotlinx.coroutines.internal.MainDispatcherFactory {}
-keepnames class kotlinx.coroutines.CoroutineExceptionHandler {}
-keepclassmembers class kotlinx.coroutines.** {
    volatile <fields>;
}

# ---- Kotlin serialization (future-proofing) ----
-keepattributes RuntimeVisibleAnnotations

# ---- Application entry points ----
-keep class com.altisignal.agent.AltiSignalApp { *; }
-keep class com.altisignal.agent.service.RecordingService { *; }
-keep class com.altisignal.agent.worker.UploadWorker { *; }

# ---- WorkManager ----
-keep class * extends androidx.work.Worker { *; }
-keep class * extends androidx.work.CoroutineWorker { *; }
-keep class * extends androidx.work.ListenableWorker { *; }

# ---- EncryptedSharedPreferences / Tink ----
-keep class com.google.crypto.tink.** { *; }
-dontwarn com.google.crypto.tink.**

# ---- Strip verbose logging from release builds ----
-assumenosideeffects class android.util.Log {
    public static int v(...);
    public static int d(...);
}
