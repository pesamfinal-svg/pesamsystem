package com.example.data.remote

import com.squareup.moshi.Moshi
import com.squareup.moshi.kotlin.reflect.KotlinJsonAdapterFactory
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.Interceptor
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.moshi.MoshiConverterFactory
import java.util.concurrent.TimeUnit

/**
 * Dynamically rewrites the request host/scheme to the currently configured Next.js backend URL
 * and attaches Authorization: Bearer <Firebase_ID_Token> on every request.
 */
object ApiClientFactory {

    val moshi: Moshi = Moshi.Builder()
        .addLast(KotlinJsonAdapterFactory())
        .build()

    fun createService(
        baseUrlProvider: () -> String,
        idTokenProvider: () -> String?
    ): PesamApiService {
        val dynamicHostInterceptor = Interceptor { chain ->
            val original = chain.request()
            val targetUrl = baseUrlProvider().toHttpUrlOrNull()
            val newRequest = if (targetUrl != null) {
                val rebuiltUrl = original.url.newBuilder()
                    .scheme(targetUrl.scheme)
                    .host(targetUrl.host)
                    .port(targetUrl.port)
                    .build()
                original.newBuilder().url(rebuiltUrl).build()
            } else {
                original
            }
            chain.proceed(newRequest)
        }

        val authInterceptor = Interceptor { chain ->
            val builder = chain.request().newBuilder()
                .header("Accept", "application/json")
            val token = idTokenProvider()
            if (!token.isNullOrBlank()) {
                builder.header("Authorization", "Bearer $token")
            }
            chain.proceed(builder.build())
        }

        val logger = HttpLoggingInterceptor().apply {
            level = HttpLoggingInterceptor.Level.BASIC
        }

        val okHttp = OkHttpClient.Builder()
            .connectTimeout(25, TimeUnit.SECONDS)
            .readTimeout(60, TimeUnit.SECONDS)
            .writeTimeout(120, TimeUnit.SECONDS)
            .addInterceptor(dynamicHostInterceptor)
            .addInterceptor(authInterceptor)
            .addInterceptor(logger)
            .build()

        return Retrofit.Builder()
            .baseUrl("https://pesam-magazyn--pesam-system-81165.europe-west4.hosted.app/")
            .client(okHttp)
            .addConverterFactory(MoshiConverterFactory.create(moshi))
            .build()
            .create(PesamApiService::class.java)
    }
}
