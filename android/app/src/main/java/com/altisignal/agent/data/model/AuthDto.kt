package com.altisignal.agent.data.model

import com.google.gson.annotations.SerializedName

data class LoginRequest(
    val username: String,
    val password: String
)

data class TokenResponse(
    val access: String,
    val refresh: String
)

data class RefreshTokenRequest(
    val refresh: String
)

data class ContributorProfile(
    val id: Long,
    val username: String,
    val email: String,
    val role: String,
    @SerializedName("reputation_weight")
    val reputationWeight: Double,
    @SerializedName("total_measurements")
    val totalMeasurements: Int
)
