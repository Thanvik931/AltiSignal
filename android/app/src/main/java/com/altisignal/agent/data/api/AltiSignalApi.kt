package com.altisignal.agent.data.api

import com.altisignal.agent.data.model.BatchUploadRequest
import com.altisignal.agent.data.model.BatchUploadResponse
import com.altisignal.agent.data.model.ConsentRequest
import com.altisignal.agent.data.model.ContributorProfile
import com.altisignal.agent.data.model.LoginRequest
import com.altisignal.agent.data.model.RefreshTokenRequest
import com.altisignal.agent.data.model.TokenResponse
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST

interface AltiSignalApi {

    @POST("api/v1/auth/token/")
    suspend fun login(@Body request: LoginRequest): Response<TokenResponse>

    @POST("api/v1/auth/token/refresh/")
    suspend fun refreshToken(@Body request: RefreshTokenRequest): Response<TokenResponse>

    @GET("api/v1/contributors/me/")
    suspend fun getProfile(): Response<ContributorProfile>

    @POST("api/v1/contributors/me/consent/")
    suspend fun acceptConsent(@Body request: ConsentRequest): Response<ContributorProfile>

    @POST("api/v1/measurements/")
    suspend fun uploadBatch(@Body request: BatchUploadRequest): Response<BatchUploadResponse>
}
