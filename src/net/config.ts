import type { BrokerConfig } from './link'

/**
 * The MQTT broker every game connects to: the EMQX deployment Saltenskies uses, over secure
 * WebSockets, because a browser cannot open the raw TLS port.
 *
 * The login is the web game's own. The broker lets it publish and subscribe only under
 * `slaythed/` (an authorization rule set through the deployment's API; see README.md). A static
 * site cannot keep a secret, so this password is public on purpose.
 */
const EMQX: BrokerConfig = {
  url: 'wss://q661122a.ala.eu-central-1.emqxsl.com:8084/mqtt',
  username: 'slaythed',
  password: 'N7JsBD7HPi9PWx4xRMkb1HaD',
}

/** A broker on this machine instead, for playing without the internet: see README.md. */
const LOCAL = import.meta.env?.VITE_BROKER_URL as string | undefined

export const BROKER: BrokerConfig = LOCAL ? { url: LOCAL } : EMQX
