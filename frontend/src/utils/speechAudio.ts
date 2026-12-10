/** 将正在播放的合成语音提供给直播混音器，音频播放仍由原播放器管理。 */
type Listener = (player: HTMLAudioElement) => () => void

const players = new Set<HTMLAudioElement>()
const listeners = new Map<Listener, Map<HTMLAudioElement, () => void>>()
const backgroundMusicPlayers = new Set<HTMLAudioElement>()
const backgroundMusicListeners = new Map<Listener, Map<HTMLAudioElement, () => void>>()

export function registerSpeechAudio(player: HTMLAudioElement) {
  players.add(player)
  for (const [listener, connections] of listeners) {
    connections.set(player, listener(player))
  }
  return () => {
    players.delete(player)
    for (const connections of listeners.values()) {
      connections.get(player)?.()
      connections.delete(player)
    }
  }
}

export function subscribeSpeechAudio(listener: Listener) {
  const connections = new Map<HTMLAudioElement, () => void>()
  listeners.set(listener, connections)
  for (const player of players) connections.set(player, listener(player))
  return () => {
    listeners.delete(listener)
    for (const disconnect of connections.values()) disconnect()
  }
}

/** 注册工作台背景音乐播放器，供直播混音器按需接入。 */
export function registerBackgroundMusicAudio(player: HTMLAudioElement) {
  backgroundMusicPlayers.add(player)
  for (const [listener, connections] of backgroundMusicListeners) {
    connections.set(player, listener(player))
  }
  return () => {
    backgroundMusicPlayers.delete(player)
    for (const connections of backgroundMusicListeners.values()) {
      connections.get(player)?.()
      connections.delete(player)
    }
  }
}

export function subscribeBackgroundMusicAudio(listener: Listener) {
  const connections = new Map<HTMLAudioElement, () => void>()
  backgroundMusicListeners.set(listener, connections)
  for (const player of backgroundMusicPlayers) connections.set(player, listener(player))
  return () => {
    backgroundMusicListeners.delete(listener)
    for (const disconnect of connections.values()) disconnect()
  }
}

/** captureStream 保留本地试听，通过独立音轨把播放器的声音接入 Web Audio。 */
export function mixSpeechAudio(context: AudioContext, destination: AudioNode) {
  return mixPlayers(context, destination, subscribeSpeechAudio)
}

/** 将已注册的背景音乐播放器接入直播混音器。 */
export function mixBackgroundMusicAudio(context: AudioContext, destination: AudioNode) {
  return mixPlayers(context, destination, subscribeBackgroundMusicAudio)
}

function mixPlayers(
  context: AudioContext,
  destination: AudioNode,
  subscribe: (listener: Listener) => () => void,
) {
  return subscribe((player) => {
    const stream = (
      player as HTMLAudioElement & { captureStream?: () => MediaStream }
    ).captureStream?.()
    if (!stream) return () => {}
    let source: MediaStreamAudioSourceNode | undefined
    const connect = () => {
      if (!stream.getAudioTracks().some((track) => track.readyState === 'live')) return
      source?.disconnect()
      source = context.createMediaStreamSource(stream)
      source.connect(destination)
    }
    stream.addEventListener('addtrack', connect)
    connect()
    return () => {
      stream.removeEventListener('addtrack', connect)
      source?.disconnect()
      stream.getTracks().forEach((track) => track.stop())
    }
  })
}
