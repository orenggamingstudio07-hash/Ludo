package com.craft.ludo.shared.config

import com.mongodb.ConnectionString
import org.springframework.boot.SpringApplication
import org.springframework.boot.context.config.ConfigDataEnvironmentPostProcessor
import org.springframework.boot.env.EnvironmentPostProcessor
import org.springframework.core.Ordered
import org.springframework.core.env.ConfigurableEnvironment
import org.springframework.core.env.MapPropertySource

/**
 * Resolves `spring.data.mongodb.database` after `.env` / `application.yml` load:
 * 1. Keeps an already configured `spring.data.mongodb.database` as-is.
 * 2. Applies `MONGODB_DATABASE` when explicitly non-blank.
 * 3. Otherwise lets Spring Boot use the database embedded in `MONGODB_URI`,
 *    falling back to `potludo` only if the URI itself omits a database path.
 */
class MongoDatabaseEnvironmentPostProcessor : EnvironmentPostProcessor, Ordered {
    override fun getOrder(): Int = ConfigDataEnvironmentPostProcessor.ORDER + 1

    override fun postProcessEnvironment(
        environment: ConfigurableEnvironment,
        application: SpringApplication,
    ) {
        if (!environment.getProperty("spring.data.mongodb.database").isNullOrBlank()) {
            return
        }

        val explicitEnvDatabase = environment.getProperty("MONGODB_DATABASE")?.trim()?.takeIf { it.isNotEmpty() }
        if (explicitEnvDatabase != null) {
            environment.propertySources.addLast(
                MapPropertySource(
                    PROPERTY_SOURCE_NAME,
                    mapOf("spring.data.mongodb.database" to explicitEnvDatabase),
                ),
            )
            return
        }

        val uri = environment.getProperty("spring.data.mongodb.uri")
            ?: environment.getProperty("MONGODB_URI")
        val uriDatabase = uri?.trim()?.takeIf { it.isNotEmpty() }?.let { raw ->
            runCatching { ConnectionString(raw).database }.getOrNull()
        }
        if (uriDatabase.isNullOrBlank()) {
            environment.propertySources.addLast(
                MapPropertySource(
                    PROPERTY_SOURCE_NAME,
                    mapOf("spring.data.mongodb.database" to DEFAULT_FALLBACK_DATABASE),
                ),
            )
        }
    }

    private companion object {
        const val PROPERTY_SOURCE_NAME = "mongoDatabaseFallback"
        const val DEFAULT_FALLBACK_DATABASE = "potludo"
    }
}
