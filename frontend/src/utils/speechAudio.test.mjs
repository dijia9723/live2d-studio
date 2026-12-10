import assert from 'node:assert/strict'
import test from 'node:test'
import { registerSpeechAudio, subscribeSpeechAudio } from './speechAudio.ts'

test('mixer receives both current and future players and releases each connection', () => {
  const current = {}
  const later = {}
  const releaseCurrent = registerSpeechAudio(current)
  const connected = []
  const disconnected = []
  const unsubscribe = subscribeSpeechAudio((player) => {
    connected.push(player)
    return () => disconnected.push(player)
  })
  const releaseLater = registerSpeechAudio(later)
  assert.deepEqual(connected, [current, later])
  releaseCurrent()
  unsubscribe()
  releaseLater()
  assert.deepEqual(disconnected, [current, later])
})
