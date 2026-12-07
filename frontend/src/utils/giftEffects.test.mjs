/** 礼物名称匹配与直播事件增量触发测试。 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { matchGiftEffect, newGiftTriggers, normalizeGiftName } from './giftEffects.ts'

test('matches common Douyin gift names with whitespace and combo suffixes', () => {
  assert.equal(matchGiftEffect('抖音一号'), 'gift-rocket')
  assert.equal(matchGiftEffect(' 抖音 1号 '), 'gift-rocket')
  assert.equal(matchGiftEffect('嘉年华'), 'gift-carnival')
  assert.equal(matchGiftEffect('浪漫烟花连击'), 'gift-fireworks')
  assert.equal(matchGiftEffect('玫瑰'), 'gift-heart')
  assert.equal(matchGiftEffect('未知礼物'), null)
  assert.equal(normalizeGiftName('嘉年华 ×2'), '嘉年华')
})

test('first snapshot establishes a baseline without replaying history', () => {
  const events = [
    { id: 1, text: '抖音一号', count: 1, at: '' },
    { id: 2, text: '嘉年华', count: 1, at: '' },
  ]
  const first = newGiftTriggers(events, { maxID: 0 }, 'session-a')
  assert.equal(first.triggers.length, 0)
  assert.equal(first.cursor.maxID, 2)
  const duplicate = newGiftTriggers(events, first.cursor, 'session-a')
  assert.equal(duplicate.triggers.length, 0)
})

test('only newer matching gifts trigger; a new session does not replay old events', () => {
  const initial = newGiftTriggers([{ id: 8, text: '嘉年华', count: 1, at: '' }], { maxID: 0 }, 'a')
  const next = newGiftTriggers(
    [
      { id: 8, text: '嘉年华', count: 1, at: '' },
      { id: 9, text: '小心心', count: 3, at: '' },
      { id: 10, text: '抖音一号', count: 1, at: '' },
    ],
    initial.cursor,
    'a',
  )
  assert.deepEqual(
    next.triggers.map((event) => event.id),
    [9, 10],
  )
  const newSession = newGiftTriggers(
    [{ id: 1, text: '抖音一号', count: 1, at: '' }],
    next.cursor,
    'b',
  )
  assert.equal(newSession.triggers.length, 0)
  const live = newGiftTriggers(
    [
      { id: 1, text: '抖音一号', count: 1, at: '' },
      { id: 2, text: '嘉年华', count: 1, at: '' },
    ],
    newSession.cursor,
    'b',
  )
  assert.deepEqual(
    live.triggers.map((event) => event.id),
    [2],
  )
})
