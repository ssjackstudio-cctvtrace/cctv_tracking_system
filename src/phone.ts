// Malaysian mobile numbers, formatted while typing:
//   011-XXXX XXXX   (011 numbers have 8 digits after the prefix)
//   01X-XXX XXXX    (010, 012 – 019: 7 digits after the prefix)
// Anything else (e.g. a landline 03…) keeps its digits, unformatted.
export function formatPhone(input: string): string {
  const digits = input.replace(/\D/g, '')
  if (!digits.startsWith('01') || digits.length < 3) return digits.slice(0, 12)
  const is011 = digits.startsWith('011')
  const d = digits.slice(0, is011 ? 11 : 10)
  const prefix = d.slice(0, 3)
  const rest = d.slice(3)
  if (!rest) return prefix
  const split = is011 ? 4 : 3
  return rest.length <= split
    ? `${prefix}-${rest}`
    : `${prefix}-${rest.slice(0, split)} ${rest.slice(split)}`
}

// True for a complete 011-XXXX XXXX or 01X-XXX XXXX number
export function isFullMobile(phone: string): boolean {
  return /^011-\d{4} \d{4}$/.test(phone) || /^01[02-9]-\d{3} \d{4}$/.test(phone)
}
