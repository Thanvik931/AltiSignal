package com.altisignal.agent.data.api

import com.altisignal.agent.BuildConfig
import com.altisignal.agent.data.auth.SessionManager
import com.altisignal.agent.data.model.RefreshTokenRequest
import kotlinx.coroutines.runBlocking
import okhttp3.Interceptor
import okhttp3.OkHttpClient
import okhttp3.Response
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import java.util.concurrent.TimeUnit

/**
 * Builds and caches the Retrofit API client with JWT auth handling.
 *
 * Security measures (OWASP M3, M9):
 *  - Tokens are injected via interceptor, never hardcoded.
 *  - 401 responses trigger a single silent token refresh attempt.
 *  - HTTP body logging is restricted to debug builds to avoid leaking
 *    credentials or PII to logcat in production.
 *  - Timeouts are capped to prevent resource exhaustion.
 */
class NetworkClient(private val sessionManager: SessionManager) {

    /** Cache the last-built API so we don't re-create OkHttp per call. */
    @Volatile
    private var cachedApi: AltiSignalApi? = null
    @Volatile
    private var cachedBaseUrl: String = ""

    private val authInterceptor = Interceptor { chain ->
        val original = chain.request()
        val token = sessionManager.accessToken

        val requestBuilder = original.newBuilder()
        if (!token.isNullOrBlank()) {
            requestBuilder.header("Authorization", "Bearer $token")
        val request = if (!token.isNullOrBlank()) {
            original.newBuilder()
                .header("Authorization", "Bearer $token")
                .build()
        } else {
            original
        }

        var response = chain.proceed(requestBuilder.build())
        var response = chain.proceed(request)

        // Handle token expiration (401)
        // Transparent token refresh on 401 (single attempt)
        if (response.code == 401 && !sessionManager.refreshToken.isNullOrBlank()) {
            response.close()
            val refreshed = refreshAccessToken()
            if (refreshed) {
                val newRequest = original.newBuilder()
            if (refreshAccessToken()) {
                val retryRequest = original.newBuilder()
                    .header("Authorization", "Bearer ${sessionManager.accessToken}")
                    .build()
                response = chain.proceed(newRequest)
                response = chain.proceed(retryRequest)
            }
        }

        response
    }

    private fun refreshAccessToken(): Boolean {
        val refresh = sessionManager.refreshToken ?: return false
        return try {
            val unauthenticatedClient = OkHttpClient.Builder()
            val plainClient = OkHttpClient.Builder()
                .connectTimeout(10, TimeUnit.SECONDS)
                .readTimeout(10, TimeUnit.SECONDS)
                .build()

            val tempRetrofit = Retrofit.Builder()
                .baseUrl(sessionManager.serverUrl)
                .client(unauthenticatedClient)
            val tempApi = Retrofit.Builder()
                .baseUrl(normaliseUrl(sessionManager.serverUrl))
                .client(plainClient)
                .addConverterFactory(GsonConverterFactory.create())
                .build()
                .create(AltiSignalApi::class.java)

            val tempApi = tempRetrofit.create(AltiSignalApi::class.java)
            val tokenResponse = runBlocking {
            val result = runBlocking {
                tempApi.refreshToken(RefreshTokenRequest(refresh))
            }

            if (tokenResponse.isSuccessful && tokenResponse.body() != null) {
                sessionManager.accessToken = tokenResponse.body()!!.access
            if (result.isSuccessful && result.body() != null) {
                sessionManager.accessToken = result.body()!!.access
                true
            } else {
                sessionManager.clear()
                false
            }
        } catch (e: Exception) {
        } catch (_: Exception) {
            false
        }
    }

    /**
     * Returns a cached [AltiSignalApi] instance. A new one is built only
     * when the configured server URL changes (e.g. user switches backend).
     */
    fun createApi(): AltiSignalApi {
        val logging = HttpLoggingInterceptor().apply {
            level = HttpLoggingInterceptor.Level.BODY
        val baseUrl = normaliseUrl(sessionManager.serverUrl)
        cachedApi?.let { api ->
            if (cachedBaseUrl == baseUrl) return api
        }

        val okHttpClient = OkHttpClient.Builder()
            .addInterceptor(authInterceptor)
            .addInterceptor(logging)
            .connectTimeout(15, TimeUnit.SECONDS)
            .readTimeout(20, TimeUnit.SECONDS)
            .writeTimeout(20, TimeUnit.SECONDS)
            .build()
        synchronized(this) {
            // Double-check inside the lock
            cachedApi?.let { api ->
                if (cachedBaseUrl == baseUrl) return api
            }

        val baseUrl = if (sessionManager.serverUrl.endsWith("/")) {
            sessionManager.serverUrl
        } else {
            "${sessionManager.serverUrl}/"
            val logging = HttpLoggingInterceptor().apply {
                level = if (BuildConfig.DEBUG) {
                    HttpLoggingInterceptor.Level.BODY
                } else {
                    HttpLoggingInterceptor.Level.NONE
                }
            }

            val okHttp = OkHttpClient.Builder()
                .addInterceptor(authInterceptor)
                .addInterceptor(logging)
                .connectTimeout(15, TimeUnit.SECONDS)
                .readTimeout(20, TimeUnit.SECONDS)
                .writeTimeout(20, TimeUnit.SECONDS)
                .build()

            val api = Retrofit.Builder()
                .baseUrl(baseUrl)
                .client(okHttp)
                .addConverterFactory(GsonConverterFactory.create())
                .build()
                .create(AltiSignalApi::class.java)

            cachedApi = api
            cachedBaseUrl = baseUrl
            return api
        }
    }

        return Retrofit.Builder()
            .baseUrl(baseUrl)
            .client(okHttpClient)
            .addConverterFactory(GsonConverterFactory.create())
            .build()
            .create(AltiSignalApi::class.java)
    private fun normaliseUrl(url: String): String {
        return if (url.endsWith("/")) url else "$url/"
    }
}
