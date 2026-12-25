package com.craft.ludo.tournament

import com.craft.ludo.shared.api.DomainException
import com.craft.ludo.shared.config.MongoDatabaseEnvironmentPostProcessor
import org.assertj.core.api.Assertions.assertThat
import org.bson.Document
import org.bson.types.ObjectId
import org.junit.jupiter.api.Test
import org.mockito.Mockito
import org.mockito.Mockito.mock
import org.mockito.Mockito.`when`
import org.springframework.boot.SpringApplication
import org.springframework.boot.autoconfigure.mongo.MongoProperties
import org.springframework.core.env.MapPropertySource
import org.springframework.data.mongodb.core.ReactiveMongoTemplate
import org.springframework.data.mongodb.core.query.Query
import org.springframework.http.HttpStatus
import org.springframework.mock.env.MockEnvironment
import reactor.core.publisher.Mono
import reactor.test.StepVerifier

class TournamentAdminAuthTests {
    private fun anyQuery(): Query {
        Mockito.any(Query::class.java)
        return Query()
    }

    @Test
    fun `mongo environment post processor is registered in spring factories and honors MONGODB_URI`() {
        val entries = javaClass.classLoader.getResources("META-INF/spring.factories").toList()
            .map { url -> url.openStream().bufferedReader().use { it.readText() } }
        assertThat(entries).anySatisfy { text ->
            assertThat(text).contains(MongoDatabaseEnvironmentPostProcessor::class.java.name)
        }

        val processor = MongoDatabaseEnvironmentPostProcessor()
        val env = MockEnvironment().apply {
            propertySources.addFirst(
                MapPropertySource(
                    "testEnv",
                    mapOf("MONGODB_URI" to "mongodb+srv://user:pass@cluster.mongodb.net/Ludo_Production?retryWrites=true"),
                ),
            )
        }
        processor.postProcessEnvironment(env, SpringApplication())

        assertThat(env.getProperty("spring.data.mongodb.database")).isNull()
        val props = MongoProperties().apply {
            uri = env.getProperty("MONGODB_URI")
            database = env.getProperty("spring.data.mongodb.database")
        }
        assertThat(props.mongoClientDatabase).isEqualTo("Ludo_Production")
    }

    @Test
    fun `mongo environment post processor applies explicit MONGODB_DATABASE or falls back to potludo`() {
        val processor = MongoDatabaseEnvironmentPostProcessor()

        val withExplicit = MockEnvironment().apply {
            propertySources.addFirst(
                MapPropertySource(
                    "explicitEnv",
                    mapOf(
                        "MONGODB_URI" to "mongodb+srv://user:pass@cluster.mongodb.net/",
                        "MONGODB_DATABASE" to "Ludo_Production",
                    ),
                ),
            )
        }
        processor.postProcessEnvironment(withExplicit, SpringApplication())
        assertThat(withExplicit.getProperty("spring.data.mongodb.database")).isEqualTo("Ludo_Production")

        val withoutAnyDb = MockEnvironment().apply {
            propertySources.addFirst(
                MapPropertySource("emptyDbEnv", mapOf("MONGODB_URI" to "mongodb://localhost:27017")),
            )
        }
        processor.postProcessEnvironment(withoutAnyDb, SpringApplication())
        assertThat(withoutAnyDb.getProperty("spring.data.mongodb.database")).isEqualTo("potludo")
    }

    @Test
    fun `requireAdmin accepts valid bearer session matching ObjectId or string adminId`() {
        val mongo = mock(ReactiveMongoTemplate::class.java)
        val adminOid = ObjectId()
        val sessionDoc = Document("token", "valid-tok-123")
            .append("adminId", adminOid)
            .append("email", "admin@gmail.com")
        val accountDoc = Document("_id", adminOid)
            .append("email", "admin@gmail.com")

        `when`(mongo.findOne(anyQuery(), Mockito.eq(Document::class.java), Mockito.eq("admin_sessions")))
            .thenReturn(Mono.just(sessionDoc))
        `when`(mongo.findOne(anyQuery(), Mockito.eq(Document::class.java), Mockito.eq("admin_accounts")))
            .thenReturn(Mono.just(accountDoc))

        val auth = TournamentAdminAuth(mongo)

        StepVerifier.create(auth.requireAdmin("Bearer valid-tok-123"))
            .assertNext { id -> assertThat(id).isEqualTo(adminOid.toHexString()) }
            .verifyComplete()
    }

    @Test
    fun `requireAdmin rejects missing, literal null, and unknown session tokens`() {
        val mongo = mock(ReactiveMongoTemplate::class.java)
        `when`(mongo.findOne(anyQuery(), Mockito.eq(Document::class.java), Mockito.eq("admin_sessions")))
            .thenReturn(Mono.empty())

        val auth = TournamentAdminAuth(mongo)

        for (header in listOf("", "Bearer ", "Bearer null", "Bearer undefined")) {
            StepVerifier.create(auth.requireAdmin(header))
                .expectErrorSatisfies { err ->
                    assertThat(err).isInstanceOf(DomainException::class.java)
                    assertThat((err as DomainException).status).isEqualTo(HttpStatus.UNAUTHORIZED)
                    assertThat(err.message).isEqualTo("Admin login required.")
                }
                .verify()
        }

        StepVerifier.create(auth.requireAdmin("Bearer unknown-token"))
            .expectErrorSatisfies { err ->
                assertThat(err).isInstanceOf(DomainException::class.java)
                assertThat((err as DomainException).status).isEqualTo(HttpStatus.UNAUTHORIZED)
                assertThat(err.message).isEqualTo("Valid administrator session required.")
            }
            .verify()
    }
}
