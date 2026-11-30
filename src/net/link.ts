import mqtt, { type MqttClient } from 'mqtt'

export interface BrokerConfig {
  /** MQTT over WebSockets, such as wss://host:8084/mqtt. */
  url: string
  username?: string
  password?: string
}

export interface LinkOptions {
  /** The MQTT client id: unique to this connection. */
  id: string
  /** What the broker publishes for this connection if it is lost without a goodbye. */
  will: { topic: string; message: unknown }
  topics: string[]
  /** Connected and subscribed: on the first connection and on every reconnection. */
  onReady(): void
  /** The connection was lost or refused. It reconnects by itself, except after the broker refused the login. */
  onLost(error: string | null): void
  onMessage(topic: string, message: unknown): void
}

/** One connection to the broker, sending and receiving JSON at QoS 1, with a clean session. */
export class Link {
  private client: MqttClient

  constructor(config: BrokerConfig, options: LinkOptions) {
    this.client = mqtt.connect(config.url, {
      clientId: options.id,
      username: config.username,
      password: config.password,
      protocolVersion: 4,
      clean: true,
      keepalive: 20,
      reconnectPeriod: 2000,
      connectTimeout: 15_000,
      resubscribe: false,
      will: { topic: options.will.topic, payload: JSON.stringify(options.will.message), qos: 1, retain: false },
    })
    this.client.on('connect', () => {
      // Subscribed on every connection (the session is clean), and only then ready, so that
      // nothing said in answer to what this game says next can arrive before it listens.
      this.client.subscribe(options.topics, { qos: 1 }, (error) => {
        if (error) options.onLost(error.message)
        else options.onReady()
      })
    })
    this.client.on('close', () => options.onLost(null))
    this.client.on('error', (error) => options.onLost(error.message))
    this.client.on('message', (topic, payload) => {
      let message: unknown
      try {
        message = JSON.parse(payload.toString())
      } catch {
        return
      }
      if (typeof message === 'object' && message !== null) options.onMessage(topic, message)
    })
  }

  send(topic: string, message: unknown) {
    this.client.publish(topic, JSON.stringify(message), { qos: 1 })
  }

  /** Closes after sending what is still on its way. The broker does not publish the will. */
  close() {
    this.client.end()
  }
}
