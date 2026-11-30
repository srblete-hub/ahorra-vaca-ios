import { describe, expect, it } from 'vitest'
import { accountForCard, parseWalletUrl } from '../wallet'
import type { Account } from '../../data/models'

const acc = (id: number, name: string, type: Account['type'] = 'BANK'): Account =>
  ({ id, name, type, balance: 0, note: '', interestRate: 0, autoInterest: false, interestFromMonth: 0 })

describe('parseWalletUrl', () => {
  it('lee importe con coma y símbolo, comercio y tarjeta', () => {
    expect(parseWalletUrl('ahorravaca://gasto?importe=12,40%20%E2%82%AC&comercio=Mercadona&tarjeta=Santander'))
      .toEqual({ amount: 12.4, merchant: 'Mercadona', card: 'Santander' })
  })
  it('acepta formato con punto y miles', () => {
    expect(parseWalletUrl('ahorravaca://gasto?importe=%E2%82%AC1.234,56&comercio=IKEA')?.amount).toBe(1234.56)
    expect(parseWalletUrl('ahorravaca://gasto?importe=8.5')?.amount).toBe(8.5)
  })
  it('rechaza enlaces que no son pagos o sin importe', () => {
    expect(parseWalletUrl('ahorravaca://otra?importe=3')).toBeNull()
    expect(parseWalletUrl('ahorravaca://gasto?comercio=Bar')).toBeNull()
    expect(parseWalletUrl('no es una url')).toBeNull()
  })
})

describe('accountForCard', () => {
  const accounts = [acc(1, 'Santander'), acc(2, 'Revolut'), acc(3, 'Préstamo coche', 'DEBT')]
  it('elige la cuenta que se llama como la tarjeta', () => {
    expect(accountForCard('Revolut Visa', accounts, 1)).toBe(2)
  })
  it('si no, la principal; si no, la primera del banco', () => {
    expect(accountForCard('Tarjeta', accounts, 1)).toBe(1)
    expect(accountForCard('', accounts, -1)).toBe(1)
    expect(accountForCard('', [], -1)).toBeNull()
  })
})
