package pl.pesam.plac.data.remote

import com.squareup.moshi.Moshi
import com.squareup.moshi.kotlin.reflect.KotlinJsonAdapterFactory
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.Interceptor
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import pl.pesam.plac.BuildConfig
import pl.pesam.plac.data.local.AppPreferences
import retrofit2.Retrofit
import retrofit2.converter.moshi.MoshiConverterFactory
import java.util.concurrent.TimeUnit

/**
 * Builds the Retrofit client pointing dynamically to the configured Next.js backend URL
 * and injects `Authorization: Bearer <Firebase_ID_Token>` on every call.
 * Enforces HTTPS for non-local hosts and redacts Authorization headers in debug logs.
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
            val candidate = baseUrlProvider().trim()
            val targetUrl = candidate.toHttpUrlOrNull()
            val newRequest = if (targetUrl != null && AppPreferences.isAllowedServerUrl(candidate)) {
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
            level = if (BuildConfig.DEBUG) HttpLoggingInterceptor.Level.BASIC else HttpLoggingInterceptor.Level.NONE
            redactHeader("Authorization")
            redactHeader("Cookie")
        }

        val okHttp = OkHttpClient.Builder()
            .connectTimeout(25, TimeUnit.SECONDS)
            .readTimeout(90, TimeUnit.SECONDS)
            .writeTimeout(120, TimeUnit.SECONDS)
            .addInterceptor(dynamicHostInterceptor)
            .addInterceptor(authInterceptor)
            .addInterceptor(logger)
            .build()

        return Retrofit.Builder()
            .baseUrl(AppPreferences.DEFAULT_BACKEND_URL)
            .client(okHttp)
            .addConverterFactory(MoshiConverterFactory.create(moshi))
            .build()
            .create(PesamApiService::class.java)
    }
}
