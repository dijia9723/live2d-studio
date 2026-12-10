import assert from 'node:assert/strict'
import test from 'node:test'
import { applySurfaceOpacity } from './canvas.ts'

test('transparent surfaces include gradients, borders, shadows and backdrop blur', () => {
  const css = applySurfaceOpacity(
    '.card{background:linear-gradient(#123,#456);border:1px solid white;box-shadow:0 2px 8px #000;backdrop-filter:blur(12px);color:white}',
  )
  assert.equal((css.match(/color-mix/g) ?? []).length, 4)
  assert.match(css, /blur\(calc\(12px \* var\(--canvas-surface-opacity/)
  assert.match(css, /color:white/)
})

test('surface opacity preserves gradient text', () => {
  const css =
    '.value{background:linear-gradient(#fff,#a99fff);background-clip:text;color:transparent}'
  assert.equal(applySurfaceOpacity(css), css)
})

test('surface opacity also handles inline styles', () => {
  assert.match(
    applySurfaceOpacity('background:#123;border:1px solid white;color:white'),
    /background:color-mix/,
  )
  assert.match(applySurfaceOpacity('background:#123;color:white'), /color:white$/)
})
