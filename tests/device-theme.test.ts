import assert from 'node:assert/strict'
import test from 'node:test'
import { guestTheme, memberTheme, readTheme, type DeviceTheme } from '../src/fireside/device-theme'

test('adopts the account felt until this device has a choice, then keeps the shared choice across modes', () => {
  const initial = readTheme(null, 'green')
  const fromAccount = memberTheme(initial, 'red', 'free', 'eva')
  assert.deepEqual(fromAccount, { felt: 'red', chosen: false, tier: 'free', memberId: 'eva' })
  assert.equal(memberTheme(fromAccount, 'blue', 'free', 'eva').felt, 'blue')
  const offlineChoice = { ...fromAccount, felt: 'blue', chosen: true } as const
  assert.deepEqual(memberTheme(readTheme(JSON.stringify(offlineChoice), 'green'), 'red', 'free', 'eva'), offlineChoice)
  assert.equal(memberTheme({ ...offlineChoice, felt: 'green' }, 'red', 'free', 'eva').felt, 'green')
  assert.equal(memberTheme(offlineChoice, 'blue', 'free', 'eva').chosen, false)
})

test('a non-default legacy practice felt migrates and a newer shared choice takes precedence', () => {
  assert.deepEqual(readTheme(null, 'blue'), { felt: 'blue', chosen: true, tier: 'free', memberId: null })
  const later = { felt: 'red', chosen: true, clubStyles: false }
  assert.deepEqual(readTheme(JSON.stringify(later), 'blue'), { felt: 'red', chosen: true, tier: 'free', memberId: null })
  for (const invalid of ['{', '{"felt":"plum","chosen":true,"clubStyles":false}', '{"felt":"blue","chosen":1}']) {
    assert.equal(readTheme(invalid, 'red').felt, 'red')
  }
})

test('a Club style travels offline and a free or downgraded account resumes its eligible felt', () => {
  const paid: DeviceTheme = { felt: 'plum', chosen: true, tier: 'plus', memberId: 'eva' }
  assert.deepEqual(readTheme(JSON.stringify(paid), 'red'), paid)
  assert.deepEqual(memberTheme(paid, 'green', 'plus', 'eva'), paid)
  const downgraded = memberTheme(paid, 'blue', 'free', 'eva')
  assert.deepEqual(downgraded, { felt: 'blue', chosen: false, tier: 'free', memberId: 'eva' })
  assert.deepEqual(memberTheme(downgraded, 'spruce', 'club', 'eva'), { felt: 'spruce', chosen: false, tier: 'club', memberId: 'eva' })
})

test('the verified Pro member retains rooms offline, while a sign-out, account switch or downgrade drops them', () => {
  const paid = memberTheme(readTheme(null, 'green'), 'midnight', 'pro', 'eva')
  assert.deepEqual(readTheme(JSON.stringify(paid), 'green'), paid)
  const pending = { ...paid, felt: 'celadon', chosen: true } as const
  assert.equal(memberTheme(pending, 'midnight', 'pro', 'eva').felt, 'celadon')
  assert.equal(memberTheme(pending, 'midnight', 'plus', 'eva').felt, 'green')
  assert.equal(memberTheme(pending, 'prairie', 'pro', 'finn').felt, 'prairie')
  assert.deepEqual(guestTheme(pending), { felt: 'green', chosen: false, memberId: null, tier: 'free' })
  for (const invalid of [{ ...paid, memberId: null }, { ...paid, tier: 'club' }, { ...paid, memberId: '', clubStyles: true }]) {
    assert.equal(readTheme(JSON.stringify(invalid), 'red').felt, 'red')
  }
  const oldClub = readTheme(JSON.stringify({ felt: 'plum', chosen: true, clubStyles: true }), 'red')
  assert.equal(oldClub.felt, 'plum')
  assert.equal(oldClub.tier, 'club')
  assert.deepEqual(readTheme(JSON.stringify(oldClub), 'green'), oldClub)
})
