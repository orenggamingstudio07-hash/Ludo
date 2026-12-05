package com.craft.ludo.gameplay

import com.craft.ludo.shared.config.AppProperties
import com.fasterxml.jackson.module.kotlin.jacksonObjectMapper
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.mockito.Mockito.doAnswer
import org.mockito.Mockito.mock
import org.springframework.context.annotation.AnnotationConfigApplicationContext
import org.springframework.context.annotation.CommonAnnotationBeanPostProcessor
import org.springframework.data.redis.RedisConnectionFailureException
import org.springframework.data.redis.connection.ReactiveSubscription.ChannelMessage
import org.springframework.data.redis.core.ReactiveStringRedisTemplate
import org.springframework.data.redis.listener.ChannelTopic
import reactor.core.publisher.Flux
import reactor.test.StepVerifier
import java.time.Duration
import java.util.concurrent.atomic.AtomicInteger

class MatchRealtimeServiceTests {
    private val objectMapper = jacksonObjectMapper()

    @Test
    fun `spring context initializes MatchRealtimeService even when redis connection fails on startup`() {
        val redisTemplate = mock(ReactiveStringRedisTemplate::class.java)
        doAnswer {
            throw RedisConnectionFailureException("Unable to connect to localhost:6379")
        }.`when`(redisTemplate).listenTo(ChannelTopic.of("potludo:realtime"))

        val context = AnnotationConfigApplicationContext()
        try {
            context.register(CommonAnnotationBeanPostProcessor::class.java)
            context.register(MatchRealtimeService::class.java)
            context.beanFactory.registerSingleton("appProperties", AppProperties())
            context.beanFactory.registerSingleton("objectMapper", objectMapper)
            context.beanFactory.registerSingleton("reactiveStringRedisTemplate", redisTemplate)
            context.refresh()

            val service = context.getBean(MatchRealtimeService::class.java)
            assertThat(service).isNotNull
        } finally {
            context.close()
        }
    }

    @Test
    fun `startRedisSubscription recovers and delivers remote messages after synchronous listenTo failure`() {
        val redisTemplate = mock(ReactiveStringRedisTemplate::class.java)
        val attempts = AtomicInteger(0)
        val remotePayload = "{\"type\":\"match_snapshot\"}"
        val encodedRedisMessage = objectMapper.writeValueAsString(
            MatchRealtimeRedisMessage(
                matchId = "match_1",
                payload = remotePayload,
                originId = "remote-instance",
            ),
        )

        doAnswer {
            val attempt = attempts.incrementAndGet()
            if (attempt == 1) {
                throw RedisConnectionFailureException("Unable to connect to Redis during startup")
            }
            Flux.just(ChannelMessage("potludo:realtime", encodedRedisMessage))
                .concatWith(Flux.never())
        }.`when`(redisTemplate).listenTo(ChannelTopic.of("potludo:realtime"))

        val service = MatchRealtimeService(objectMapper, redisTemplate, AppProperties())
        try {
            val verifier = StepVerifier.create(service.stream("match_1").take(1))
                .then {
                    service.startRedisSubscription(Duration.ofMillis(20))
                }
                .expectNext(remotePayload)
                .expectComplete()

            verifier.verify(Duration.ofSeconds(5))
            assertThat(attempts.get()).isGreaterThanOrEqualTo(2)
        } finally {
            service.stopRedisSubscription()
        }
    }
}
