// An MQTT broker on this machine, over WebSockets: for the tests, and for playing without the
// internet (`npm run broker`, then `VITE_BROKER_URL=ws://localhost:9001 npm run dev`).

import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { fileURLToPath } from 'node:url'
import { Aedes } from 'aedes'
import { createWebSocketStream, WebSocketServer } from 'ws'

export async function startBroker(port = 0) {
  const broker = await Aedes.createBroker()
  const server = createServer()
  const sockets = new WebSocketServer({ server })
  sockets.on('connection', (socket, request) => {
    const stream = createWebSocketStream(socket)
    // aedes reads once per 'readable' event and expects all that is buffered, which read(null)
    // gave before Node 26. It now gives one chunk, and over WebSockets a packet comes in many.
    const read = stream.read.bind(stream)
    stream.read = (size?: number) => read(size ?? (stream.readableLength || undefined))
    broker.handle(stream, request)
  })
  await new Promise<void>((resolve) => server.listen(port, resolve))
  return {
    url: `ws://localhost:${(server.address() as AddressInfo).port}`,
    close: () =>
      new Promise<void>((resolve) => {
        for (const socket of sockets.clients) socket.terminate()
        sockets.close()
        broker.close(() => server.close(() => resolve()))
      }),
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { url } = await startBroker(Number(process.env.PORT ?? 9001))
  console.log(`MQTT over WebSockets at ${url}`)
}
