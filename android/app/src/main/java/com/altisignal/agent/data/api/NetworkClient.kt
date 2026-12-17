package com.altisignal.agent.data.api

import com.altisignal.agent.BuildConfig
import com.altisignal.agent.data.auth.SessionManager
import com.altisignal.agent.data.model.RefreshTokenRequest
import kotlinx.coroutines.runBlocking
import okhttp3.Interceptor
import okhttp3.OkHttpClient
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

    @Volatile
    private var cachedApi: AltiSignalApi? = null

    @Volatile
    private var cachedBaseUrl: String = ""

    private val refreshLock = Any()

    private val authInterceptor = Interceptor { chain ->
        val original = chain.request()
        val token = sessionManager.accessToken

        val request = if (!token.isNullOrBlank()) {
            original.newBuilder()
                .header("Authorization", "Bearer $token")
                .build()
        } else {
            original
        }

        var response = chain.proceed(request)

        // Transparent token refresh on 401 (synchronized single attempt)
        if (response.code == 401 && !sessionManager.refreshToken.isNullOrBlank()) {
            if (refreshAccessToken(token)) {
                response.close()
                val retryRequest = original.newBuilder()
                    .header("Authorization", "Bearer ${sessionManager.accessToken}")
                    .build()
                response = chain.proceed(retryRequest)
            }
        }

        response
    }

    private fun refreshAccessToken(failedAccessToken: String?): Boolean = synchronized(refreshLock) {
        // Another concurrent request may have already rotated the token
        val currentAccess = sessionManager.accessToken
        if (!currentAccess.isNullOrBlank() && currentAccess != failedAccessToken) {
            return true
        }
        val refresh = sessionManager.refreshToken ?: return false
        return try {
            val plainClient = OkHttpClient.Builder()
                .connectTimeout(10, TimeUnit.SECONDS)
                .readTimeout(10, TimeUnit.SECONDS)
                .build()

            val tempApi = Retrofit.Builder()
                .baseUrl(normaliseUrl(sessionManager.serverUrl))
                .client(plainClient)
                .addConverterFactory(GsonConverterFactory.create())
                .build()
                .create(AltiSignalApi::class.java)

            val result = runBlocking {
                tempApi.refreshToken(RefreshTokenRequest(refresh))
            }

            if (result.isSuccessful && result.body() != null) {
                val body = result.body()!!
                sessionManager.saveTokens(body.access, body.refresh.ifBlank { refresh })
                true
            } else if (result.code() == 401 || result.code() == 403) {
                sessionManager.clear()
                false
            } else {
                false
            }
        } catch (_: Exception) {
            false
        }
    }

    /**
     * Returns a cached [AltiSignalApi] instance. A new one is built only
     * when the configured server URL changes (e.g. user switches backend).
     */
    fun createApi(): AltiSignalApi {
        val baseUrl = normaliseUrl(sessionManager.serverUrl)
        cachedApi?.let { api ->
            if (cachedBaseUrl == baseUrl) return api
        }

        synchronized(this) {
            cachedApi?.let { api ->
                if (cachedBaseUrl == baseUrl) return api
            }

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

    private fun normaliseUrl(url: String): String {
        return if (url.endsWith("/")) url else "$url/"
    }
}
